/* Patch Pusher — git format-patch 파싱 & 적용 엔진 (의존성 없음) */
(function (root) {
  'use strict';

  const utf8 = new TextDecoder('utf-8');
  const enc = new TextEncoder();

  class PatchError extends Error {
    constructor(msg) { super(msg); this.name = 'PatchError'; }
  }

  // ---------- 바이트/인코딩 유틸 ----------
  function b64ToBytes(b64) {
    const bin = atob(String(b64).replace(/\s+/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function concatBytes(chunks) {
    let len = 0;
    for (const c of chunks) len += c.length;
    const out = new Uint8Array(len);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  function qDecode(txt) {
    const arr = [];
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (c === '_') arr.push(0x20);
      else if (c === '=' && /^[0-9A-Fa-f]{2}$/.test(txt.substr(i + 1, 2))) {
        arr.push(parseInt(txt.substr(i + 1, 2), 16));
        i += 2;
      } else {
        for (const b of enc.encode(c)) arr.push(b);
      }
    }
    return new Uint8Array(arr);
  }

  function decodeBytes(bytes, charset) {
    try { return new TextDecoder(charset || 'utf-8').decode(bytes); }
    catch (e) { return utf8.decode(bytes); }
  }

  // RFC 2047 (=?UTF-8?q?...?=) — 이어진 encoded-word는 바이트를 합쳐서 디코딩
  function decodeMimeWords(s) {
    const re = /=\?([^?\s]+)\?([QqBb])\?([^?\s]*)\?=/g;
    let out = '', last = 0, m, pending = null;
    const flush = () => {
      if (pending) { out += decodeBytes(concatBytes(pending.bytes), pending.charset); pending = null; }
    };
    while ((m = re.exec(s))) {
      const between = s.slice(last, m.index);
      const charset = m[1].split('*')[0].toLowerCase();
      const bytes = m[2].toUpperCase() === 'B' ? b64ToBytes(m[3]) : qDecode(m[3]);
      if (pending && /^\s*$/.test(between)) {
        if (pending.charset === charset) pending.bytes.push(bytes);
        else { flush(); pending = { charset, bytes: [bytes] }; }
      } else {
        flush();
        out += between;
        pending = { charset, bytes: [bytes] };
      }
      last = re.lastIndex;
    }
    flush();
    return out + s.slice(last);
  }

  // git의 "따옴표+8진수" 경로 (한글 파일명 등) 복원
  function unquotePath(p) {
    if (!(p.length >= 2 && p[0] === '"' && p[p.length - 1] === '"')) return p;
    const s = p.slice(1, -1);
    const map = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '"': 34, '\\': 92 };
    const bytes = [];
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\' && i + 1 < s.length) {
        const n = s[i + 1];
        if (/[0-7]/.test(n)) {
          const oct = s.substr(i + 1, 3).match(/^[0-7]{1,3}/)[0];
          bytes.push(parseInt(oct, 8));
          i += oct.length;
        } else if (n in map) { bytes.push(map[n]); i++; }
        else { for (const b of enc.encode(n)) bytes.push(b); i++; }
      } else {
        for (const b of enc.encode(c)) bytes.push(b);
      }
    }
    return utf8.decode(new Uint8Array(bytes));
  }

  function readPathToken(s) {
    if (s[0] === '"') {
      let i = 1;
      while (i < s.length) {
        if (s[i] === '\\') i += 2;
        else if (s[i] === '"') break;
        else i++;
      }
      return [unquotePath(s.slice(0, i + 1)), s.slice(i + 1)];
    }
    return [s, ''];
  }

  const strip = (p, prefix) => (p != null && p.startsWith(prefix) ? p.slice(prefix.length) : p);

  function parseGitLine(rest) {
    if (rest[0] === '"') {
      const [a, r] = readPathToken(rest);
      const r2 = r.replace(/^ +/, '');
      const b = r2[0] === '"' ? readPathToken(r2)[0] : r2;
      return [strip(a, 'a/'), strip(b, 'b/')];
    }
    const qi = rest.indexOf(' "');
    if (qi >= 0 && rest.endsWith('"')) {
      return [strip(rest.slice(0, qi), 'a/'), strip(unquotePath(rest.slice(qi + 1)), 'b/')];
    }
    if ((rest.length - 1) % 2 === 0) {
      const half = (rest.length - 1) / 2;
      const a = rest.slice(0, half), b = rest.slice(half + 1);
      if (rest[half] === ' ' && a.slice(2) === b.slice(2)) return [strip(a, 'a/'), strip(b, 'b/')];
    }
    const i = rest.indexOf(' b/');
    if (i >= 0) return [strip(rest.slice(0, i), 'a/'), strip(rest.slice(i + 1), 'b/')];
    return [null, null];
  }

  function parseHeaderPath(s, prefix) {
    let p;
    if (s[0] === '"') p = readPathToken(s)[0];
    else p = s.replace(/\t.*$/, '');
    if (p === '/dev/null') return null;
    return strip(p, prefix);
  }

  // ---------- diff 파싱 ----------
  function parseDiff(lines) {
    const files = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.startsWith('diff --git ')) { i++; continue; }
      const [ga, gb] = parseGitLine(line.slice(11));
      const f = {
        oldPath: ga, newPath: gb, type: 'modify',
        oldMode: null, newMode: null, hunks: [], binary: false,
        adds: 0, dels: 0,
      };
      let minus, plus, from = null, to = null, sawMinus = false, sawPlus = false;
      i++;
      for (; i < lines.length; i++) {
        const l = lines[i];
        if (l.startsWith('diff --git ') || l.startsWith('@@ ')) break;
        if (l.startsWith('old mode ')) f.oldMode = l.slice(9).trim();
        else if (l.startsWith('new mode ')) f.newMode = l.slice(9).trim();
        else if (l.startsWith('deleted file mode ')) { f.type = 'delete'; f.oldMode = l.slice(18).trim(); }
        else if (l.startsWith('new file mode ')) { f.type = 'add'; f.newMode = l.slice(14).trim(); }
        else if (l.startsWith('rename from ')) { f.type = 'rename'; from = unquotePath(l.slice(12)); }
        else if (l.startsWith('rename to ')) { f.type = 'rename'; to = unquotePath(l.slice(10)); }
        else if (l.startsWith('copy from ')) { f.type = 'copy'; from = unquotePath(l.slice(10)); }
        else if (l.startsWith('copy to ')) { f.type = 'copy'; to = unquotePath(l.slice(8)); }
        else if (l.startsWith('--- ')) { minus = parseHeaderPath(l.slice(4), 'a/'); sawMinus = true; }
        else if (l.startsWith('+++ ')) { plus = parseHeaderPath(l.slice(4), 'b/'); sawPlus = true; }
        else if (l.startsWith('GIT binary patch') || (l.startsWith('Binary files ') && l.endsWith(' differ'))) f.binary = true;
      }
      if (from != null) f.oldPath = from; else if (sawMinus && minus != null) f.oldPath = minus;
      if (to != null) f.newPath = to; else if (sawPlus && plus != null) f.newPath = plus;
      if (sawMinus && minus === null) f.type = 'add';
      if (sawPlus && plus === null) f.type = 'delete';
      if (f.type === 'add') f.oldPath = null;
      if (f.type === 'delete') f.newPath = null;

      while (i < lines.length && lines[i].startsWith('@@ ')) {
        const m = lines[i].match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
        if (!m) throw new PatchError(`잘못된 hunk 헤더: ${lines[i]}`);
        const h = {
          header: lines[i],
          oldStart: +m[1], oldCount: m[2] === undefined ? 1 : +m[2],
          newStart: +m[3], newCount: m[4] === undefined ? 1 : +m[4],
          lines: [], oldNoEOL: false, newNoEOL: false,
        };
        const mark = (t) => {
          if (t === '-') h.oldNoEOL = true;
          else if (t === '+') h.newNoEOL = true;
          else if (t === ' ') { h.oldNoEOL = true; h.newNoEOL = true; }
        };
        i++;
        let o = h.oldCount, n = h.newCount, lastT = null;
        while (o > 0 || n > 0) {
          if (i >= lines.length) throw new PatchError(`패치가 중간에 끊겼어요 (${f.newPath || f.oldPath})`);
          const l = lines[i];
          if (l.startsWith('\\')) { mark(lastT); i++; continue; }
          const c = l === '' ? ' ' : l[0];
          const s = l.slice(1);
          if (c === ' ') {
            if (o <= 0 || n <= 0) throw new PatchError(`hunk 줄 수가 안 맞아요 (${f.newPath || f.oldPath})`);
            h.lines.push({ t: ' ', s }); o--; n--;
          } else if (c === '-') {
            if (o <= 0) throw new PatchError(`hunk 줄 수가 안 맞아요 (${f.newPath || f.oldPath})`);
            h.lines.push({ t: '-', s }); o--; f.dels++;
          } else if (c === '+') {
            if (n <= 0) throw new PatchError(`hunk 줄 수가 안 맞아요 (${f.newPath || f.oldPath})`);
            h.lines.push({ t: '+', s }); n--; f.adds++;
          } else {
            throw new PatchError(`hunk 안에 알 수 없는 줄: ${l.slice(0, 60)}`);
          }
          lastT = c;
          i++;
        }
        while (i < lines.length && lines[i].startsWith('\\')) { mark(lastT); i++; }
        f.hunks.push(h);
      }
      files.push(f);
    }
    return files;
  }

  // ---------- 메일(format-patch) 파싱 ----------
  function parseMail(lines) {
    const headers = {};
    let i = 0, cur = null;
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (l === '') { i++; break; }
      if (/^[ \t]/.test(l) && cur) headers[cur] += l;
      else {
        const m = l.match(/^([A-Za-z0-9-]+):\s?(.*)$/);
        if (m) { cur = m[1].toLowerCase(); headers[cur] = m[2]; }
      }
    }
    let j = i;
    while (j < lines.length && lines[j] !== '---' && !lines[j].startsWith('diff --git ')) j++;
    const bodyLines = lines.slice(i, j).map((l) => l.replace(/\s+$/, ''));
    while (bodyLines.length && bodyLines[0] === '') bodyLines.shift();
    while (bodyLines.length && bodyLines[bodyLines.length - 1] === '') bodyLines.pop();
    const body = bodyLines.join('\n');

    const subject = decodeMimeWords(headers.subject || '')
      .replace(/\s+/g, ' ').trim()
      .replace(/^(\[[^\]]*\]\s*)+/, '').trim();

    let author = null;
    const from = decodeMimeWords(headers.from || '').trim();
    const fm = from.match(/^"?(.*?)"?\s*<([^>]+)>$/);
    if (fm && fm[2]) {
      author = { name: fm[1].trim() || fm[2], email: fm[2].trim() };
      const d = new Date(headers.date || '');
      if (!isNaN(d)) author.date = d.toISOString();
    }
    const message = (subject || '(제목 없음)') + (body ? '\n\n' + body : '') + '\n';
    return { subject: subject || '(제목 없음)', message, author, files: parseDiff(lines.slice(j)), plain: false };
  }

  function parsePatchText(text) {
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    let lines = text.split('\n');
    const nonEmpty = lines.filter((l) => l.length);
    // 패치 파일 전체가 CRLF로 바뀐 경우(윈도우 편집기 저장 등)만 되돌림
    if (nonEmpty.length && nonEmpty.every((l) => l.endsWith('\r'))) {
      lines = lines.map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
    }
    const starts = [];
    lines.forEach((l, idx) => { if (/^From [0-9a-f]{40} /.test(l)) starts.push(idx); });

    let patches = [];
    if (starts.length) {
      for (let k = 0; k < starts.length; k++) {
        patches.push(parseMail(lines.slice(starts[k] + 1, k + 1 < starts.length ? starts[k + 1] : lines.length)));
      }
    } else {
      const first = lines.findIndex((l) => l.trim() !== '');
      if (first >= 0 && /^(From|Subject|Date): /.test(lines[first])) patches.push(parseMail(lines.slice(first)));
      else patches.push({ subject: null, message: null, author: null, files: parseDiff(lines), plain: true });
    }
    if (!patches.some((p) => p.files.length)) throw new PatchError('패치에서 변경 내용을 찾지 못했어요. git format-patch / git diff 결과가 맞나요?');
    return patches;
  }

  // ---------- hunk 적용 ----------
  function findMatch(lines, old, expected, minPos) {
    const maxPos = lines.length - old.length;
    if (maxPos < minPos) return -1;
    const eq = (p) => {
      for (let k = 0; k < old.length; k++) if (lines[p + k] !== old[k]) return false;
      return true;
    };
    const start = Math.min(Math.max(expected, minPos), maxPos);
    for (let d = 0; ; d++) {
      const up = start + d, down = start - d;
      const inUp = up <= maxPos, inDown = d > 0 && down >= minPos;
      if (!inUp && !inDown) return -1;
      if (inUp && eq(up)) return up;
      if (inDown && eq(down)) return down;
    }
  }

  function applyHunks(text, hunks, label) {
    let lines, eol;
    if (text === '') { lines = []; eol = true; }
    else {
      lines = text.split('\n');
      if (lines[lines.length - 1] === '') { lines.pop(); eol = true; } else eol = false;
    }
    let delta = 0, minPos = 0;
    for (const h of hunks) {
      const old = h.lines.filter((l) => l.t !== '+').map((l) => l.s);
      const nw = h.lines.filter((l) => l.t !== '-').map((l) => l.s);
      const base = h.oldCount === 0 ? h.oldStart : h.oldStart - 1;
      let pos;
      if (old.length === 0) pos = Math.min(Math.max(base + delta, minPos), lines.length);
      else pos = findMatch(lines, old, base + delta, minPos);
      if (pos < 0) {
        throw new PatchError(`${label || '파일'}: 이 부분이 현재 내용과 안 맞아요 → ${h.header}\n(브랜치가 패치 만들 때와 달라졌을 수 있어요)`);
      }
      lines.splice(pos, old.length, ...nw);
      delta = (pos - base) + nw.length - old.length;
      minPos = pos + nw.length;
      if (h.newNoEOL) eol = false;
      else if (h.oldNoEOL) eol = true;
    }
    return lines.join('\n') + (eol && lines.length ? '\n' : '');
  }

  // ---------- 시리즈 적용 (repo 인터페이스: getEntry(path)→{mode,sha}|null, getText(sha)→string) ----------
  async function buildSeries(patches, repo, opts = {}) {
    const overlay = new Map();
    const cur = async (path) => {
      if (overlay.has(path)) return overlay.get(path);
      const e = await repo.getEntry(path);
      return e ? { mode: e.mode, sha: e.sha } : null;
    };
    const textOf = async (e, path) => {
      if (e.text !== undefined) return e.text;
      if (e.mode === '160000') throw new PatchError(`서브모듈은 지원하지 않아요: ${path}`);
      return repo.getText(e.sha, path);
    };

    const results = [];
    for (const p of patches) {
      const changes = new Map();
      const set = (path, v) => { overlay.set(path, v); changes.set(path, v); };
      for (const f of p.files) {
        const name = f.newPath || f.oldPath;
        if (f.binary) throw new PatchError(`바이너리 변경은 지원하지 않아요: ${name}`);
        if (f.type === 'add') {
          if (await cur(f.newPath)) throw new PatchError(`이미 있는 파일을 새로 추가하려고 해요: ${f.newPath}`);
          set(f.newPath, { mode: f.newMode || '100644', text: applyHunks('', f.hunks, f.newPath) });
        } else if (f.type === 'delete') {
          const e = await cur(f.oldPath);
          if (!e) throw new PatchError(`지울 파일이 없어요: ${f.oldPath}`);
          if (f.hunks.length) {
            const left = applyHunks(await textOf(e, f.oldPath), f.hunks, f.oldPath);
            if (left !== '') throw new PatchError(`지울 파일 내용이 패치와 달라요: ${f.oldPath}`);
          }
          set(f.oldPath, null);
        } else {
          const e = await cur(f.oldPath);
          if (!e) throw new PatchError(`파일을 찾을 수 없어요: ${f.oldPath}`);
          if ((f.type === 'rename' || f.type === 'copy') && f.newPath !== f.oldPath && (await cur(f.newPath))) {
            throw new PatchError(`대상 파일이 이미 있어요: ${f.newPath}`);
          }
          const mode = f.newMode || e.mode;
          let entry;
          if (f.hunks.length) entry = { mode, text: applyHunks(await textOf(e, f.oldPath), f.hunks, f.oldPath) };
          else entry = e.text !== undefined ? { mode, text: e.text } : { mode, sha: e.sha };
          if (f.type === 'rename' && f.newPath !== f.oldPath) set(f.oldPath, null);
          set(f.newPath, entry);
        }
      }
      results.push({
        message: p.plain ? (opts.message || '패치 적용') + '\n' : p.message,
        subject: p.plain ? (opts.message || '패치 적용').split('\n')[0] : p.subject,
        author: p.author,
        changes,
      });
    }
    return results;
  }

  const api = { parsePatchText, applyHunks, buildSeries, decodeMimeWords, unquotePath, b64ToBytes, PatchError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PatchLib = api;
})(typeof self !== 'undefined' ? self : this);
