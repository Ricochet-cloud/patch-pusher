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

  // 패치는 내부적으로 "바이트 문자열"(문자 1개 = 바이트 1개)로 다룸 → UTF-8이 아닌 파일도 바이트 그대로 보존
  function toLatin1(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return out;
  }
  function fromLatin1(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255;
    return out;
  }
  // 바이트 문자열 → 사람이 읽는 UTF-8 문자열 (경로·메시지·미리보기용)
  function u8(s) {
    if (s == null) return s;
    for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 255) return s;
    return utf8.decode(fromLatin1(s));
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
  // git의 "따옴표+8진수" 경로 → 바이트 문자열 (나중에 u8로 UTF-8 변환)
  function unquotePath(p) {
    if (!(p.length >= 2 && p[0] === '"' && p[p.length - 1] === '"')) return p;
    const s = p.slice(1, -1);
    const map = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '"': 34, '\\': 92 };
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\' && i + 1 < s.length) {
        const n = s[i + 1];
        if (/[0-7]/.test(n)) {
          const oct = s.substr(i + 1, 3).match(/^[0-7]{1,3}/)[0];
          out += String.fromCharCode(parseInt(oct, 8) & 255);
          i += oct.length;
        } else if (n in map) { out += String.fromCharCode(map[n]); i++; }
        else { out += n; i++; }
      } else out += c;
    }
    return out;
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

  // ---------- 바이너리 (git base85 + zlib + delta) ----------
  const B85 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~';
  const B85_DEC = new Int16Array(128).fill(-1);
  for (let k = 0; k < B85.length; k++) B85_DEC[B85.charCodeAt(k)] = k;

  function decodeB85Line(line) {
    const c = line.charCodeAt(0);
    let len;
    if (c >= 65 && c <= 90) len = c - 64;
    else if (c >= 97 && c <= 122) len = c - 96 + 26;
    else throw new PatchError('바이너리 패치 데이터가 깨졌어요');
    const data = line.slice(1);
    if (data.length !== Math.ceil(len / 4) * 5) throw new PatchError('바이너리 패치 데이터 길이가 안 맞아요');
    const out = new Uint8Array(Math.ceil(len / 4) * 4);
    for (let g = 0, o = 0; g < data.length; g += 5, o += 4) {
      let acc = 0;
      for (let k = 0; k < 5; k++) {
        const v = B85_DEC[data.charCodeAt(g + k)];
        if (v === undefined || v < 0) throw new PatchError('바이너리 패치에 잘못된 문자가 있어요');
        acc = acc * 85 + v;
      }
      out[o] = (acc >>> 24) & 255; out[o + 1] = (acc >>> 16) & 255; out[o + 2] = (acc >>> 8) & 255; out[o + 3] = acc & 255;
    }
    return out.subarray(0, len);
  }

  // lines[i]가 "literal N" / "delta N" 인 블록 하나 읽기
  function readBinaryBlock(lines, i) {
    const m = (lines[i] || '').match(/^(literal|delta) (\d+)$/);
    if (!m) return null;
    const chunks = [];
    i++;
    while (i < lines.length && lines[i] !== '') { chunks.push(decodeB85Line(lines[i])); i++; }
    return { block: { type: m[1], size: +m[2], data: concatBytes(chunks) }, next: i + 1 };
  }

  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function applyDelta(src, delta) {
    let i = 0;
    const readVar = () => {
      let v = 0, mul = 1, b;
      do { b = delta[i++]; v += (b & 0x7f) * mul; mul *= 128; } while (b & 0x80);
      return v;
    };
    const srcSize = readVar();
    if (srcSize !== src.length) throw new PatchError('바이너리 원본 크기가 패치와 달라요 (브랜치가 달라졌을 수 있어요)');
    const out = new Uint8Array(readVar());
    let o = 0;
    while (i < delta.length) {
      const cmd = delta[i++];
      if (cmd & 0x80) {
        let off = 0, size = 0;
        if (cmd & 0x01) off += delta[i++];
        if (cmd & 0x02) off += delta[i++] * 0x100;
        if (cmd & 0x04) off += delta[i++] * 0x10000;
        if (cmd & 0x08) off += delta[i++] * 0x1000000;
        if (cmd & 0x10) size += delta[i++];
        if (cmd & 0x20) size += delta[i++] * 0x100;
        if (cmd & 0x40) size += delta[i++] * 0x10000;
        if (size === 0) size = 0x10000;
        if (off + size > src.length || o + size > out.length) throw new PatchError('바이너리 delta가 잘못됐어요');
        out.set(src.subarray(off, off + size), o); o += size;
      } else if (cmd) {
        if (o + cmd > out.length) throw new PatchError('바이너리 delta가 잘못됐어요');
        out.set(delta.subarray(i, i + cmd), o); o += cmd; i += cmd;
      } else throw new PatchError('바이너리 delta가 잘못됐어요');
    }
    if (o !== out.length) throw new PatchError('바이너리 delta 결과 크기가 안 맞아요');
    return out;
  }

  async function applyBinary(block, src) {
    const raw = await inflate(block.data);
    if (raw.length !== block.size) throw new PatchError('바이너리 패치 압축 해제 크기가 안 맞아요');
    return block.type === 'literal' ? raw : applyDelta(src, raw);
  }

  async function gitBlobSha(bytes) {
    const head = enc.encode(`blob ${bytes.length}\0`);
    const buf = concatBytes([head, bytes]);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-1', buf));
    return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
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
        oldMode: null, newMode: null, hunks: [], binary: false, binaryPatch: null,
        oldHash: null, newHash: null, adds: 0, dels: 0,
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
        else if (l.startsWith('index ')) {
          const im = l.match(/^index ([0-9a-f]+)\.\.([0-9a-f]+)/);
          if (im) { f.oldHash = im[1]; f.newHash = im[2]; }
        } else if (l === 'GIT binary patch') {
          const fwd = readBinaryBlock(lines, i + 1);
          if (!fwd) throw new PatchError(`바이너리 패치 형식이 이상해요: ${f.newPath || f.oldPath}`);
          const rev = readBinaryBlock(lines, fwd.next);
          f.binaryPatch = { forward: fwd.block, reverse: rev ? rev.block : null };
          i = (rev ? rev.next : fwd.next) - 1;
        } else if (l.startsWith('Binary files ') && l.endsWith(' differ')) f.binary = true;
      }
      if (from != null) f.oldPath = from; else if (sawMinus && minus != null) f.oldPath = minus;
      if (to != null) f.newPath = to; else if (sawPlus && plus != null) f.newPath = plus;
      if (sawMinus && minus === null) f.type = 'add';
      if (sawPlus && plus === null) f.type = 'delete';
      if (f.type === 'add') f.oldPath = null;
      if (f.type === 'delete') f.newPath = null;
      f.oldPath = u8(f.oldPath);
      f.newPath = u8(f.newPath);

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
    const body = u8(bodyLines.join('\n'));

    const subject = decodeMimeWords(u8(headers.subject || ''))
      .replace(/\s+/g, ' ').trim()
      .replace(/^(\[[^\]]*\]\s*)+/, '').trim();

    let author = null;
    const from = decodeMimeWords(u8(headers.from || '')).trim();
    const fm = from.match(/^"?(.*?)"?\s*<([^>]+)>$/);
    if (fm && fm[2]) {
      author = { name: fm[1].trim() || fm[2], email: fm[2].trim() };
      const d = new Date(headers.date || '');
      if (!isNaN(d)) author.date = d.toISOString();
    }
    const message = (subject || '(제목 없음)') + (body ? '\n\n' + body : '') + '\n';
    return { subject: subject || '(제목 없음)', message, author, files: parseDiff(lines.slice(j)), plain: false };
  }

  function parsePatchText(input) {
    const bytes = typeof input === 'string' ? enc.encode(input) : input;
    let text = toLatin1(bytes);
    if (text.startsWith('\xef\xbb\xbf')) text = text.slice(3);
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

  // 안 맞는 hunk와 가장 비슷한 위치 찾기 (충돌 도움말용)
  function closestRegion(lines, old, expected) {
    const n = lines.length, m = old.length;
    if (!m || !n) return { pos: Math.min(Math.max(expected, 0), n), score: 0 };
    const maxPos = Math.max(0, n - m);
    let lo = 0, hi = maxPos;
    if ((maxPos + 1) * m > 4e6) { lo = Math.max(0, expected - 800); hi = Math.min(maxPos, expected + 800); }
    let best = Math.min(Math.max(expected, lo), hi), bestScore = -1;
    for (let p = lo; p <= hi; p++) {
      let sc = 0;
      for (let k = 0; k < m && p + k < n; k++) if (lines[p + k] === old[k]) sc++;
      if (sc > bestScore || (sc === bestScore && Math.abs(p - expected) < Math.abs(best - expected))) { best = p; bestScore = sc; }
    }
    return { pos: best, score: Math.max(0, bestScore) };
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
        const err = new PatchError(`${label || '파일'}: 이 부분이 현재 내용과 안 맞아요 → ${u8(h.header)}\n(브랜치가 패치 만들 때와 달라졌을 수 있어요)`);
        const near = closestRegion(lines, old, base + delta);
        const ctx = 2;
        const from = Math.max(0, near.pos - ctx);
        const to = Math.min(lines.length, near.pos + old.length + ctx);
        err.conflict = {
          file: label || '',
          header: u8(h.header),
          expectedStart: base + 1,
          expected: old.map(u8),
          incoming: nw.map(u8),
          hunk: h.lines.map((l) => ({ t: l.t, s: u8(l.s) })),
          actualStart: near.pos + 1,
          actual: lines.slice(near.pos, near.pos + old.length).map(u8),
          before: lines.slice(from, near.pos).map(u8),
          after: lines.slice(near.pos + old.length, to).map(u8),
          similarity: old.length ? near.score / old.length : 0,
        };
        throw err;
      }
      lines.splice(pos, old.length, ...nw);
      delta = (pos - base) + nw.length - old.length;
      minPos = pos + nw.length;
      if (h.newNoEOL) eol = false;
      else if (h.oldNoEOL) eol = true;
    }
    return lines.join('\n') + (eol && lines.length ? '\n' : '');
  }

  // ---------- 시리즈 적용 ----------
  // repo 인터페이스: getEntry(path) → {mode, sha} | null,  getBytes(sha, path) → Uint8Array
  // 결과 changes: path → {mode, bytes} | {mode, sha} | null(삭제)
  async function buildSeries(patches, repo, opts = {}) {
    const overlay = new Map();
    const cur = async (path) => {
      if (overlay.has(path)) return overlay.get(path);
      const e = await repo.getEntry(path);
      return e ? { mode: e.mode, sha: e.sha } : null;
    };
    const bytesOf = async (e, path) => {
      if (e.bytes !== undefined) return e.bytes;
      if (e.mode === '160000') throw new PatchError(`서브모듈은 지원하지 않아요: ${path}`);
      return repo.getBytes(e.sha, path);
    };
    const textOf = async (e, path) => toLatin1(await bytesOf(e, path));
    const binaryResult = async (f, src) => {
      const name = f.newPath || f.oldPath;
      const out = await applyBinary(f.binaryPatch.forward, src);
      if (f.newHash && !/^0+$/.test(f.newHash)) {
        const sha = await gitBlobSha(out);
        if (!sha.startsWith(f.newHash)) throw new PatchError(`바이너리 결과가 패치와 달라요: ${name} (원본 파일이 다를 수 있어요)`);
      }
      return out;
    };

    const results = [];
    for (const p of patches) {
      const changes = new Map();
      const set = (path, v) => { overlay.set(path, v); changes.set(path, v); };
      for (const f of p.files) {
        const name = f.newPath || f.oldPath;
        if (f.binary) throw new PatchError(`바이너리 내용이 빠진 패치예요: ${name}\n(git diff --binary 또는 git format-patch로 다시 만들어 주세요)`);
        if (f.type === 'add') {
          if (await cur(f.newPath)) throw new PatchError(`이미 있는 파일을 새로 추가하려고 해요: ${f.newPath}`);
          if (f.binaryPatch) set(f.newPath, { mode: f.newMode || '100644', bytes: await binaryResult(f, new Uint8Array(0)) });
          else set(f.newPath, { mode: f.newMode || '100644', bytes: fromLatin1(applyHunks('', f.hunks, f.newPath)) });
        } else if (f.type === 'delete') {
          const e = await cur(f.oldPath);
          if (!e) throw new PatchError(`지울 파일이 없어요: ${f.oldPath}`);
          if (f.binaryPatch) {
            if (f.oldHash && e.sha && !e.sha.startsWith(f.oldHash)) throw new PatchError(`지울 파일 내용이 패치와 달라요: ${f.oldPath}`);
          } else if (f.hunks.length) {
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
          if (f.binaryPatch) entry = { mode, bytes: await binaryResult(f, await bytesOf(e, f.oldPath)) };
          else if (f.hunks.length) entry = { mode, bytes: fromLatin1(applyHunks(await textOf(e, f.oldPath), f.hunks, f.oldPath)) };
          else if (e.bytes !== undefined) entry = { mode, bytes: e.bytes };
          else entry = { mode, sha: e.sha };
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

  const api = { parsePatchText, applyHunks, buildSeries, decodeMimeWords, unquotePath, b64ToBytes, gitBlobSha, u8, PatchError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PatchLib = api;
})(typeof self !== 'undefined' ? self : this);
