/* Patch Pusher — Firebase 보안 규칙 화면
   구글 로그인(OAuth, 페이지 이동 방식) → 규칙 불러오기 · 수정 · 검사 · 배포 · 되돌리기
   액세스 토큰은 sessionStorage에만 두고(약 1시간), 외부 스크립트는 쓰지 않아요. */
(function (root) {
  'use strict';

  // ══════════ 1. 규칙 텍스트 분석 (화면과 무관) ══════════

  // 주석·문자열을 같은 길이의 공백으로 가려서 위치를 유지
  function mask(src) {
    return src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, (m) => m.replace(/[^\n]/g, ' '));
  }
  const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;

  function parse(src) {
    const m = mask(src);
    const blocks = [];
    const re = /\bmatch\s+(\/(?:[^\s{}]|\{\w+(?:=\*\*)?\})*)\s*\{/g;
    let r;
    while ((r = re.exec(m))) {
      const open = r.index + r[0].length - 1;
      let depth = 0, end = -1;
      for (let i = open; i < m.length; i++) {
        if (m[i] === '{') depth++;
        else if (m[i] === '}' && --depth === 0) { end = i; break; }
      }
      blocks.push({ path: r[1], start: r.index, open, end: end < 0 ? m.length : end, closed: end >= 0, line: lineOf(src, r.index), allows: [] });
    }
    for (const b of blocks) {
      const parents = blocks.filter((p) => p !== b && p.open < b.start && p.end >= b.end);
      b.full = parents.map((p) => p.path).join('') + b.path;
      b.short = b.full.replace(/^\/databases\/\{\w+\}\/documents/, '').replace(/^\/b\/\{\w+\}\/o/, '') || '/';
      b.isRoot = b.short === '/';
    }
    const ar = /\ballow\s+([a-z]+(?:\s*,\s*[a-z]+)*)\s*(?::\s*if\b([^;]*))?;/g;
    while ((r = ar.exec(m))) {
      let owner = null;
      for (const b of blocks) if (b.open < r.index && b.end > r.index && (!owner || b.open > owner.open)) owner = b;
      if (!owner) continue;
      // 조건은 가리지 않은 원문에서 가져옴
      const condEnd = r.index + r[0].length - 1;
      const cond = r[2] == null ? null : src.slice(condEnd - r[2].length, condEnd).replace(/\s+/g, ' ').trim();
      owner.allows.push({ ops: r[1].split(/\s*,\s*/), cond, line: lineOf(src, r.index) });
    }
    return blocks;
  }

  const WRITES = ['write', 'create', 'update', 'delete'];
  const isOpen = (a) => a.cond === null || /^\(?\s*true\s*\)?$/.test(a.cond);
  const isShut = (a) => a.cond !== null && /^\(?\s*false\s*\)?$/.test(a.cond);

  function lint(src, now = new Date()) {
    const out = [];
    const blocks = parse(src);
    for (const b of blocks) {
      for (const a of b.allows) {
        if (isOpen(a)) {
          if (a.ops.some((o) => WRITES.includes(o))) out.push({ level: 'danger', line: a.line, text: `${b.short} — 로그인 안 한 사람도 누구나 쓰거나 지울 수 있어요` });
          else out.push({ level: 'warn', line: a.line, text: `${b.short} — 누구나 읽을 수 있어요` });
        }
        const t = a.cond && a.cond.match(/request\.time\s*<=?\s*timestamp\.date\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
        if (t) {
          const d = new Date(Date.UTC(+t[1], +t[2] - 1, +t[3]));
          out.push(d <= now
            ? { level: 'warn', line: a.line, text: `${b.short} — 테스트 기간(${t[1]}-${t[2]}-${t[3]})이 지나서 이 조건은 이제 막혀 있어요` }
            : { level: 'danger', line: a.line, text: `${b.short} — ${t[1]}-${t[2]}-${t[3]}까지 열려 있는 테스트용 규칙이에요` });
        }
      }
      if (/^\/\{\w+=\*\*\}$/.test(b.short) && b.allows.some((a) => !isShut(a)) && blocks.some((x) => x !== b && !x.isRoot && x.allows.length)) {
        out.push({ level: 'warn', line: b.line, text: '전체(/{…=**})에 허용 규칙이 있어요. 여기서 허용되면 아래 컬렉션별 규칙이 막아도 허용돼요' });
      }
    }
    return out;
  }

  function lineDiff(aText, bText) {
    const a = aText.split('\n'), b = bText.split('\n');
    let s = 0;
    while (s < a.length && s < b.length && a[s] === b[s]) s++;
    let ea = a.length, eb = b.length;
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    const A = a.slice(s, ea), B = b.slice(s, eb);
    const mid = [];
    if (A.length * B.length > 4e6) {
      A.forEach((x) => mid.push(['del', x])); B.forEach((x) => mid.push(['add', x]));
    } else {
      const w = B.length + 1;
      const T = new Uint32Array((A.length + 1) * w);
      for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) {
        T[i * w + j] = A[i] === B[j] ? T[(i + 1) * w + j + 1] + 1 : Math.max(T[(i + 1) * w + j], T[i * w + j + 1]);
      }
      let i = 0, j = 0;
      while (i < A.length || j < B.length) {
        if (i < A.length && j < B.length && A[i] === B[j]) { mid.push(['ctx', A[i]]); i++; j++; }
        else if (i < A.length && (j >= B.length || T[(i + 1) * w + j] >= T[i * w + j + 1])) mid.push(['del', A[i++]]);
        else mid.push(['add', B[j++]]);
      }
    }
    return [...a.slice(0, s).map((x) => ['ctx', x]), ...mid, ...a.slice(ea).map((x) => ['ctx', x])];
  }

  const PRESETS = {
    firestore: [
      { id: 'auth', name: '로그인한 사람만 읽기·쓰기', path: '/{docId}', body: ['allow read, write: if request.auth != null;'] },
      { id: 'owner-doc', name: '본인 문서만 (문서 이름 = 내 uid)', path: '/{userId}', body: ['allow read, write: if request.auth != null && request.auth.uid == userId;'] },
      { id: 'owner-field', name: '작성자만 (문서 안 uid 필드)', path: '/{docId}', body: [
        'allow read, delete: if request.auth != null && resource.data.uid == request.auth.uid;',
        'allow create: if request.auth != null && request.resource.data.uid == request.auth.uid;',
        'allow update: if request.auth != null && resource.data.uid == request.auth.uid',
        '  && request.resource.data.uid == request.auth.uid;'] },
      { id: 'auth-read-owner', name: '로그인하면 읽기, 쓰기는 본인 문서만', path: '/{userId}', body: [
        'allow read: if request.auth != null;', 'allow write: if request.auth != null && request.auth.uid == userId;'] },
      { id: 'public-read', name: '읽기는 누구나, 쓰기는 로그인', path: '/{docId}', body: ['allow read: if true;', 'allow write: if request.auth != null;'] },
      { id: 'deny', name: '모두 막기', path: '/{docId}', body: ['allow read, write: if false;'] },
    ],
    storage: [
      { id: 'auth', name: '로그인한 사람만 읽기·쓰기', path: '/{allPaths=**}', body: ['allow read, write: if request.auth != null;'] },
      { id: 'owner-doc', name: '본인 폴더만 (폴더 이름 = 내 uid)', path: '/{userId}/{allPaths=**}', body: ['allow read, write: if request.auth != null && request.auth.uid == userId;'] },
      { id: 'public-read', name: '읽기는 누구나, 쓰기는 로그인', path: '/{allPaths=**}', body: ['allow read: if true;', 'allow write: if request.auth != null;'] },
      { id: 'deny', name: '모두 막기', path: '/{allPaths=**}', body: ['allow read, write: if false;'] },
    ],
  };

  // 새 match 블록을 최상위(documents 또는 /b/{bucket}/o) 블록 끝에 넣음
  function insertBlock(src, name, preset) {
    const base = parse(src).find((b) => b.isRoot && b.closed);
    if (!base) return null;
    const lineStart = src.lastIndexOf('\n', base.start) + 1;
    const lead = src.slice(lineStart, base.start);
    const pad = (/^\s*$/.test(lead) ? lead : '') + '  ';
    const block = [`${pad}match /${name}${preset.path} {`, ...preset.body.map((l) => `${pad}  ${l}`), `${pad}}`].join('\n');
    const before = src.slice(0, base.end).replace(/[ \t]*$/, '');
    const head = before.endsWith('\n') ? before : before + '\n';
    const gap = /\{\s*$/.test(head) ? '' : '\n';
    const text = head + gap + block + '\n' + pad.slice(2) + src.slice(base.end);
    return { text, at: head.length + gap.length };
  }

  // ---------- 붙여넣은 조각 합치기 ----------
  const norm = (path) => path.replace(/\{\w+(=\*\*)?\}/g, '{$1}'); // 변수 이름만 다른 경로는 같은 곳
  const serviceOf = (src) => { const m = mask(src).match(/\bservice\s+([\w.]+)\s*\{/); return m ? m[1] : null; };

  function balanced(src) {
    const pair = { '}': '{', ')': '(', ']': '[' };
    const st = [];
    for (const c of mask(src)) {
      if ('{(['.includes(c)) st.push(c);
      else if (pair[c] && st.pop() !== pair[c]) return false;
    }
    return !st.length;
  }

  // 바로 위에 붙은 // 주석 줄까지 포함한 시작 위치
  function commentStart(src, start) {
    let at = src.lastIndexOf('\n', start - 1) + 1;
    if (src.slice(at, start).trim()) return start;
    let first = start;
    while (at > 0) {
      const prev = src.lastIndexOf('\n', at - 2) + 1;
      const line = src.slice(prev, at - 1);
      if (!/^\s*\/\//.test(line)) break;
      first = prev + line.search(/\S/);
      at = prev;
    }
    return first;
  }

  // 들여쓰기를 없앰 (복사할 때 첫 줄 앞 공백은 자주 잘려서, 닫는 괄호 줄을 기준으로 함)
  function dedent(code) {
    const lines = code.replace(/\r/g, '').split('\n');
    const base = lines[lines.length - 1].match(/^[ \t]*/)[0].length;
    return lines.map((l, i) => (i ? l.replace(new RegExp(`^[ \\t]{0,${base}}`), '') : l.trimStart())).join('\n');
  }
  const indent = (code, pad) => code.split('\n').map((l, i) => (i && l ? pad + l : l)).join('\n');
  function padAt(src, at) {
    const lead = src.slice(src.lastIndexOf('\n', at - 1) + 1, at);
    return /^[ \t]*$/.test(lead) ? lead : '';
  }

  // 최상위 match 블록과 (match 안이 아닌) 함수 목록
  function items(src) {
    const m = mask(src);
    const blocks = parse(src);
    const inner = blocks.filter((b) => !b.isRoot);
    const out = inner.filter((b) => !inner.some((p) => p !== b && p.open < b.start && p.end >= b.end))
      .map((b) => ({ kind: 'match', key: norm(b.short), label: b.short, start: b.start, end: b.end + 1 }));
    const re = /\bfunction\s+(\w+)\s*\([^)]*\)\s*\{/g;
    let r;
    while ((r = re.exec(m))) {
      if (inner.some((b) => b.open < r.index && b.end > r.index)) continue;
      let depth = 0, end = -1;
      for (let i = r.index + r[0].length - 1; i < m.length; i++) {
        if (m[i] === '{') depth++;
        else if (m[i] === '}' && --depth === 0) { end = i + 1; break; }
      }
      if (end > 0) out.push({ kind: 'function', key: `${r[1]}()`, label: `${r[1]}()`, start: r.index, end });
    }
    return out.sort((a, b) => a.start - b.start);
  }

  function lostPaths(before, after) {
    const have = new Set(parse(after).map((b) => norm(b.short)));
    return [...new Set(parse(before).filter((b) => !b.isRoot && !have.has(norm(b.short))).map((b) => b.short))];
  }

  // 같은 경로·함수는 교체, 없으면 추가. 나머지는 그대로 둠
  function merge(src, piece) {
    const groups = new Map();
    for (const it of items(piece)) {
      const from = commentStart(piece, it.start);
      const g = groups.get(it.key) || { kind: it.kind, label: it.label, codes: [], commented: false };
      g.codes.push(dedent(piece.slice(from, it.end)));
      if (from !== it.start) g.commented = true;
      groups.set(it.key, g);
    }
    let text = src;
    const replaced = [], added = [], same = [];
    for (const [key, g] of groups) {
      const old = items(text).filter((x) => x.key === key);
      const code = g.codes.join('\n\n');
      const before = text;
      if (old.length) {
        // 뒤에서부터 고쳐야 앞쪽 위치가 안 밀림. 중복 블록은 하나만 남김
        for (let i = old.length - 1; i >= 0; i--) {
          if (i) { text = removeRange(text, commentStart(text, old[i].start), old[i].end); continue; }
          const from = g.commented ? commentStart(text, old[0].start) : old[0].start;
          text = text.slice(0, from) + indent(code, padAt(text, from)) + text.slice(old[0].end);
        }
        (text === before ? same : replaced).push(g.label);
        continue;
      }
      const base = parse(text).find((b) => b.isRoot && b.closed);
      if (!base) return null;
      const outer = padAt(text, base.start);
      const pad = outer + '  ';
      if (g.kind === 'function') {
        text = `${text.slice(0, base.open + 1)}\n${pad}${indent(code, pad)}\n${text.slice(base.open + 1).replace(/^[ \t]*(?=\S)/, pad)}`;
      } else {
        const head = text.slice(0, base.end).trimEnd();
        text = `${head}\n${head.endsWith('{') ? '' : '\n'}${pad}${indent(code, pad)}\n${outer}${text.slice(base.end)}`;
      }
      added.push(g.label);
    }
    return { text, replaced, added, same, lost: lostPaths(src, text) };
  }

  function removeRange(src, start, end) {
    const from = src.lastIndexOf('\n', start - 1) + 1;
    if (src.slice(from, start).trim()) return src.slice(0, start) + src.slice(end);
    let to = end;
    const rest = src.slice(end).match(/^[ \t]*\n/);
    if (rest) to += rest[0].length;
    // 앞뒤로 빈 줄이 겹치면 하나만 남김
    const head = src.slice(0, from), tail = src.slice(to);
    return /(\n[ \t]*\n|\{[ \t]*\n)$/.test(head) || /^[ \t]*\}/.test(tail) ? head.replace(/\n[ \t]*\n$/, '\n') + tail : head + tail;
  }

  // 채팅에서 복사한 글: 코드 표시와 둥근 따옴표를 정리하고 종류를 판단
  function readPaste(raw) {
    let t = raw.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
    const fence = [...t.matchAll(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/gm)];
    t = (fence.length ? fence.map((f) => f[1]).join('\n') : t.replace(/^[ \t]*```.*$/gm, '')).trim();
    if (!t) return { error: '붙여넣을 내용이 비어 있어요' };
    if (!balanced(t)) return { error: '괄호가 맞지 않아요. 규칙이 중간에 잘리지 않았는지 확인해 주세요' };
    const svc = serviceOf(t);
    const list = items(t);
    if (!list.length && !svc) return { error: /\ballow\b/.test(t) ? 'allow 줄만 있어서 어느 컬렉션인지 알 수 없어요. match로 시작하는 줄부터 복사해 주세요' : '규칙을 찾지 못했어요. match로 시작하는 부분을 복사했는지 확인해 주세요' };
    return { text: t, full: !!svc, service: svc };
  }

  const Lib = { parse, lint, lineDiff, insertBlock, PRESETS, merge, readPaste, lostPaths, removeRange, balanced, items };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Lib; return; }

  // ══════════ 2. 화면 ══════════
  const { $, el, icon, link, placeholder, toast, sheetConfirm, kv, ls } = root.PP;
  const K = { client: 'pp.rules.client', state: 'pp.rules.state', project: 'pp.rules.project', target: 'pp.rules.target:', draft: 'pp.rules.draft:', token: 'pp.rules.token' };
  const SCOPE = 'https://www.googleapis.com/auth/firebase';
  const RULES = 'https://firebaserules.googleapis.com/v1/';
  const redirectUri = location.origin + location.pathname.replace(/index\.html$/, '');
  const ss = {
    get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } },
    del: (k) => { try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  let cur = null;       // { release, rulesetName, source, text } — 서버에 적용된 상태
  let releases = [];
  let busy = false;
  let gen = 0;          // 프로젝트를 빠르게 바꿀 때 늦게 온 응답을 버림
  let editSetup = false;
  let undo = [];        // 붙여넣기·추가·삭제 직전 내용
  let openCol = null;   // 컬렉션별 탭에서 펼친 항목 { short, nth }

  function getToken() {
    try {
      const t = JSON.parse(ss.get(K.token) || 'null');
      if (t && t.exp > Date.now() + 30000) return t.value;
    } catch (e) { /* ignore */ }
    return '';
  }

  // ---------- 로그인 ----------
  function login() {
    const client = ls.get(K.client);
    if (!client) { editSetup = true; render(); return; }
    const state = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    ls.set(K.state, JSON.stringify({ v: state, at: Date.now() }));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: client, redirect_uri: redirectUri, response_type: 'token', scope: SCOPE, state, include_granted_scopes: 'false',
    }));
  }

  // 구글에서 돌아왔을 때 (#access_token=… 또는 #error=…)
  function receiveLogin() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has('state') || !(p.has('access_token') || p.has('error'))) return false;
    history.replaceState(null, '', location.pathname + location.search);
    let saved = null;
    try { saved = JSON.parse(ls.get(K.state) || 'null'); } catch (e) { /* ignore */ }
    ls.del(K.state);
    if (!saved || saved.v !== p.get('state') || Date.now() - saved.at > 15 * 60000) {
      toast('로그인 확인에 실패했어요. 다시 로그인해 주세요', 'err', 5000);
    } else if (p.has('error')) {
      toast(p.get('error') === 'access_denied' ? '구글 로그인을 취소했거나 테스트 사용자로 등록되지 않은 계정이에요' : `구글 로그인 오류: ${p.get('error')}`, 'err', 6000);
    } else if (!(p.get('scope') || '').split(' ').includes(SCOPE)) {
      toast('Firebase 권한이 체크되지 않았어요. 다시 로그인할 때 체크해 주세요', 'err', 6000);
    } else {
      ss.set(K.token, JSON.stringify({ value: p.get('access_token'), exp: Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 }));
    }
    return true;
  }

  // ---------- API ----------
  async function api(url, { method = 'GET', body } = {}) {
    const token = getToken();
    if (!token) { sessionOver(); throw silent('로그인이 필요해요'); }
    let res;
    try {
      res = await fetch(url, {
        method, cache: 'no-store',
        headers: Object.assign({ Authorization: 'Bearer ' + token }, body ? { 'Content-Type': 'application/json' } : {}),
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) { throw new Error('구글 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요'); }
    if (res.ok) return res.json();
    let err = {};
    try { err = (await res.json()).error || {}; } catch (e) { /* ignore */ }
    if (res.status === 401) { ss.del(K.token); sessionOver(); throw silent('로그인이 만료됐어요'); }
    const info = (err.details || []).find((d) => d.reason === 'SERVICE_DISABLED');
    if (info) {
      const e = new Error('구글 클라우드에서 API가 아직 꺼져 있어요. 켜고 1~2분 뒤에 새로고침해 주세요.');
      const u = info.metadata && info.metadata.activationUrl;
      if (u && u.startsWith('https://console.')) e.url = u;
      throw e;
    }
    if (res.status === 403) throw new Error(`이 프로젝트의 규칙을 다룰 권한이 없어요 (403) ${err.message || ''}`);
    if (res.status === 429) throw new Error('요청이 너무 많아요 (429). 잠시 뒤에 다시 해 주세요');
    throw new Error(`Firebase 오류 ${res.status} ${err.message || ''}`);
  }
  const silent = (m) => { const e = new Error(m); e.silent = true; return e; };
  function sessionOver() { render(); toast('구글 로그인이 만료됐어요. 수정하던 내용은 저장돼 있어요', 'info', 5000); }
  function fail(e) {
    if (e.silent) return;
    const box = $('rulesError');
    box.replaceChildren(icon('alert'), el('span', null, e.message));
    if (e.url) box.append(link('', 'API 켜기', e.url));
    box.classList.remove('hidden');
    box.scrollIntoView({ block: 'nearest' });
  }
  const clearFail = () => $('rulesError').classList.add('hidden');

  async function pages(url, key, max = 5) {
    let all = [], token = '';
    for (let i = 0; i < max; i++) {
      const r = await api(`${url}?pageSize=100${token ? '&pageToken=' + encodeURIComponent(token) : ''}`);
      all = all.concat(r[key] || []);
      token = r.nextPageToken;
      if (!token) break;
    }
    return all;
  }

  const shortRelease = (name) => name.replace(/^projects\/[^/]+\/releases\//, '');
  const service = (name) => (shortRelease(name).startsWith('firebase.storage') ? 'storage' : 'firestore');
  function releaseLabel(name) {
    const s = shortRelease(name);
    const rest = s.split('/').slice(1).join('/');
    if (s.startsWith('firebase.storage')) return `Storage · ${rest}`;
    return rest && rest !== '(default)' ? `Firestore · ${rest}` : 'Firestore';
  }

  // ---------- 불러오기 ----------
  async function loadProjects() {
    const my = ++gen;
    clearFail();
    showEditor(false);
    const sel = $('rulesProject');
    sel.replaceChildren(placeholder('불러오는 중…'));
    try {
      const list = await pages('https://firebase.googleapis.com/v1beta1/projects', 'results');
      if (my !== gen) return;
      sel.replaceChildren();
      for (const p of list) {
        const o = el('option', null, p.displayName && p.displayName !== p.projectId ? `${p.displayName} (${p.projectId})` : p.projectId);
        o.value = p.projectId;
        sel.append(o);
      }
      if (!list.length) { sel.replaceChildren(placeholder('Firebase 프로젝트가 없어요')); return; }
      const last = ls.get(K.project);
      if (last && list.some((p) => p.projectId === last)) sel.value = last;
      await loadReleases();
    } catch (e) {
      if (my <= gen && sel.options.length && !sel.value) sel.replaceChildren(placeholder('불러오기 실패'));
      fail(e);
    }
  }

  async function loadReleases() {
    const my = ++gen;
    const project = $('rulesProject').value;
    clearFail();
    showEditor(false);
    cur = null;
    const sel = $('rulesTarget');
    sel.replaceChildren(placeholder('불러오는 중…'));
    if (!project) return;
    try {
      const all = await pages(`${RULES}projects/${encodeURIComponent(project)}/releases`, 'releases');
      if (my !== gen) return;
      releases = all.filter((r) => /^(cloud\.firestore|firebase\.storage)(\/|$)/.test(shortRelease(r.name)))
        .sort((a, b) => shortRelease(a.name).localeCompare(shortRelease(b.name)));
      sel.replaceChildren();
      for (const r of releases) { const o = el('option', null, releaseLabel(r.name)); o.value = r.name; sel.append(o); }
      if (!releases.length) {
        sel.replaceChildren(placeholder('적용된 규칙이 없어요'));
        fail(new Error('이 프로젝트에는 Firestore나 Storage 규칙이 아직 없어요. Firebase 콘솔에서 데이터베이스를 먼저 만들어 주세요.'));
        return;
      }
      const last = ls.get(K.target + project);
      if (releases.some((r) => r.name === last)) sel.value = last;
      await loadRules();
    } catch (e) {
      if (my === gen) sel.replaceChildren(placeholder('불러오기 실패'));
      fail(e);
    }
  }

  async function fetchCurrent(releaseName) {
    const project = releaseName.split('/')[1];
    const list = await pages(`${RULES}projects/${encodeURIComponent(project)}/releases`, 'releases');
    const release = list.find((r) => r.name === releaseName);
    if (!release) throw new Error('적용된 규칙을 찾지 못했어요. 새로고침해 주세요');
    return Object.assign({ release }, await fetchRuleset(release.rulesetName));
  }
  async function fetchRuleset(name) {
    const rs = await api(RULES + name);
    const source = rs.source || { files: [] };
    if (!source.files || !source.files.length) throw new Error('규칙 내용이 비어 있어요');
    return { rulesetName: name, source, text: source.files[0].content || '' };
  }

  async function loadRules() {
    const my = ++gen;
    const name = $('rulesTarget').value;
    clearFail();
    showEditor(false);
    cur = null;
    if (!name) return;
    $('rulesMeta').textContent = '규칙을 불러오는 중…';
    try {
      const got = await fetchCurrent(name);
      if (my !== gen) return;
      cur = got;
      resetUndo();
      let draft = null;
      try { draft = JSON.parse(ls.get(K.draft + name) || 'null'); } catch (e) { /* ignore */ }
      if (draft && draft.text !== cur.text) {
        $('rulesText').value = draft.text;
        toast('배포 안 한 수정 내용을 이어서 보여줘요', 'info');
      } else {
        ls.del(K.draft + name);
        $('rulesText').value = cur.text;
      }
      $('rulesMeta').textContent = `마지막 배포 ${when(cur.release.updateTime || cur.release.createTime)}`;
      fillPresets();
      showEditor(true);
      setTab('edit');
      changed();
    } catch (e) {
      if (my === gen) $('rulesMeta').textContent = '';
      fail(e);
    }
  }

  function when(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '알 수 없음' : d.toLocaleString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  // ---------- 편집 ----------
  const text = () => $('rulesText').value;
  const dirty = () => !!cur && text() !== cur.text;

  function changed() {
    if (!cur) return;
    const n = text().split('\n').length;
    $('rulesLines').textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
    $('rulesLines').scrollTop = $('rulesText').scrollTop;
    if (dirty()) ls.set(K.draft + cur.release.name, JSON.stringify({ text: text() }));
    else ls.del(K.draft + cur.release.name);
    $('rulesIssues').replaceChildren(...lint(text()).map((i) => issueRow(i.level, i.line, i.text)));
    updateBar();
  }
  function issueRow(level, line, msg) {
    const b = el('button', `r-issue ${level}`);
    b.append(icon('alert'), el('span', null, `${line ? line + '줄 · ' : ''}${msg}`));
    if (line) b.addEventListener('click', () => jump(line));
    return b;
  }
  function jump(line) {
    setTab('edit');
    const t = $('rulesText');
    const lines = text().split('\n');
    const start = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
    t.focus({ preventScroll: true });
    t.setSelectionRange(start, start + (lines[line - 1] || '').length);
    t.scrollTop = Math.max(0, (line - 4) * parseFloat(getComputedStyle(t).lineHeight));
    t.scrollIntoView({ block: 'center' });
  }

  function updateBar() {
    const ready = !!cur && !busy;
    const d = dirty();
    $('btnRulesTest').disabled = !ready;
    $('btnRulesDeploy').disabled = !ready || !d;
    $('btnRulesReset').classList.toggle('hidden', !d);
    $('rulesBarTitle').textContent = busy ? '처리 중…' : d ? '배포 안 한 수정이 있어요' : '서버와 같은 상태';
    $('rulesBarSub').textContent = cur ? `${$('rulesProject').value} · ${releaseLabel(cur.release.name)}` : '';
    $('rulesText').readOnly = busy;
    for (const id of ['rulesProject', 'rulesTarget', 'btnRulesReload', 'btnRulesAdd', 'btnRulesReset', 'btnRulesFile', 'btnRulesPaste', 'btnRulesCopyAll', 'btnRulesUndo']) $(id).disabled = busy;
  }
  async function working(fn) {
    if (busy) return;
    busy = true; clearFail(); updateBar();
    try { await fn(); } catch (e) { fail(e); } finally { busy = false; updateBar(); }
  }

  function setTab(tab) {
    for (const b of document.querySelectorAll('[data-rtab]')) b.classList.toggle('on', b.dataset.rtab === tab);
    $('rulesEdit').classList.toggle('hidden', tab !== 'edit');
    $('rulesCols').classList.toggle('hidden', tab !== 'cols');
    $('rulesVers').classList.toggle('hidden', tab !== 'vers');
    if (tab === 'cols') { openCol = null; renderCols(); }
    if (tab === 'vers') loadVersions();
  }

  // ---------- 컬렉션별 ----------
  function renderCols() {
    const list = $('rulesColList');
    const src = text();
    const q = $('rulesColFind').value.trim().toLowerCase();
    const all = parse(src).filter((b) => !b.isRoot);
    const seen = {};
    for (const b of all) { b.nth = seen[b.short] = (seen[b.short] || 0) + 1; }
    $('rulesColFindBox').classList.toggle('hidden', all.length < 6 && !q);
    const blocks = all.filter((b) => !q || b.short.toLowerCase().includes(q));
    list.replaceChildren(...blocks.map((b) => {
      const li = el('li');
      const isOpenNow = !!openCol && openCol.short === b.short && openCol.nth === b.nth;
      const btn = el('button', 'r-col');
      btn.setAttribute('aria-expanded', String(isOpenNow));
      btn.append(el('span', 'r-path', b.short));
      if (!isOpenNow) {
        if (!b.allows.length) btn.append(el('span', 'meta', '직접 적힌 허용 규칙이 없어요'));
        for (const a of b.allows) {
          const row = el('span', 'r-allow');
          row.append(el('b', isOpen(a) ? 'open' : isShut(a) ? 'shut' : '', a.ops.join(', ')), el('code', null, a.cond === null ? '조건 없음' : a.cond));
          btn.append(row);
        }
      }
      btn.addEventListener('click', () => { openCol = isOpenNow ? null : { short: b.short, nth: b.nth }; renderCols(); });
      li.append(btn);
      if (isOpenNow) li.append(blockEditor(src, b));
      return li;
    }));
    if (!blocks.length) list.append(el('li', 'meta', q ? '찾는 컬렉션이 없어요.' : '컬렉션별 규칙이 아직 없어요.'));
  }
  const refreshCols = () => { if (!$('rulesCols').classList.contains('hidden')) renderCols(); };

  // 컬렉션 하나만 고치는 칸 — 입력하는 대로 전체 규칙에 반영
  function blockEditor(src, b) {
    const box = el('div', 'r-block');
    const pad = padAt(src, b.start);
    const head = src.slice(0, b.start), tail = src.slice(b.end + 1);
    const area = el('textarea', 'r-block-text');
    area.value = dedent(src.slice(b.start, b.end + 1));
    area.rows = Math.min(16, Math.max(5, area.value.split('\n').length + 1));
    area.wrap = 'off'; area.spellcheck = false;
    area.setAttribute('autocapitalize', 'off');
    area.setAttribute('autocorrect', 'off');
    area.setAttribute('aria-label', `${b.short} 규칙`);
    const bad = el('p', 'r-bad hidden', '괄호가 맞지 않아요');
    area.addEventListener('input', () => {
      if (busy) return;
      if (/[‘’“”]/.test(area.value)) {
        const s = area.selectionStart, e = area.selectionEnd;
        area.value = area.value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
        area.setSelectionRange(s, e);
      }
      $('rulesText').value = head + indent(area.value, pad) + tail;
      bad.classList.toggle('hidden', balanced(area.value));
      resetUndo();
      changed();
    });
    const row = el('div', 'r-tools');
    const copy = el('button', 'btn small', '복사');
    copy.addEventListener('click', () => copyText(area.value));
    const whole = el('button', 'btn small', '전체에서 보기');
    whole.addEventListener('click', () => jump(b.line));
    const del = el('button', 'btn small danger', '삭제');
    del.addEventListener('click', async () => {
      const now = text();
      const ok = await sheetConfirm({
        title: `${b.short} 규칙을 지울까요?`,
        body: el('p', 'sheet-note', '편집기에서만 지워요. 배포하면 적용되고, 다른 허용 규칙이 없으면 이 데이터를 읽거나 쓸 수 없게 돼요.'),
        ok: '지우기', danger: true,
      });
      if (!ok || !cur || busy || text() !== now) return;
      const end = now.length - tail.length;
      openCol = null;
      replaceText(removeRange(now, commentStart(now, b.start), end));
      renderCols();
      toast('지웠어요. 배포해야 적용돼요', 'ok');
    });
    row.append(copy, whole, del);
    box.append(area, bad, row);
    return box;
  }
  $('rulesColFind').addEventListener('input', () => { openCol = null; renderCols(); });

  // ---------- 붙여넣기 ----------
  function replaceText(next) {
    undo.push(text());
    $('rulesText').value = next;
    $('rulesNote').classList.add('hidden');
    $('btnRulesUndo').classList.remove('hidden');
    changed();
  }
  function resetUndo() {
    undo = [];
    $('btnRulesUndo').classList.add('hidden');
    $('rulesNote').classList.add('hidden');
  }
  $('btnRulesUndo').addEventListener('click', () => {
    if (!undo.length || !cur || busy) return;
    $('rulesText').value = undo.pop();
    $('btnRulesUndo').classList.toggle('hidden', !undo.length);
    $('rulesNote').classList.add('hidden');
    openCol = null;
    changed();
    refreshCols();
    toast('직전 상태로 돌아갔어요', 'ok');
  });

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); toast('복사했어요', 'ok'); }
    catch (e) { toast('복사하지 못했어요. 길게 눌러서 복사해 주세요', 'err'); }
  }
  $('btnRulesCopyAll').addEventListener('click', () => { if (cur) copyText(text()); });

  $('btnRulesPaste').addEventListener('click', async () => {
    if (!cur || busy) return;
    const at = cur;
    let raw = '';
    try { raw = await navigator.clipboard.readText(); }
    catch (e) { // 권한을 거절했거나 지원하지 않는 브라우저
      const area = el('textarea', 'r-block-text');
      area.rows = 9; area.spellcheck = false;
      area.placeholder = '여기를 길게 눌러 붙여넣어요';
      area.setAttribute('aria-label', '붙여넣을 규칙');
      if (!await sheetConfirm({ title: '규칙 붙여넣기', body: area, ok: '넣기' })) return;
      raw = area.value;
    }
    if (cur === at && !busy) await paste(raw);
  });

  // 받은 규칙 파일을 그대로 넣기
  $('rulesFile').addEventListener('change', async () => {
    const f = $('rulesFile').files[0];
    const at = cur;
    $('rulesFile').value = '';
    if (!f || !cur || busy) return;
    if (f.size > 256 * 1024) { toast('파일이 너무 커요. 규칙은 256KB까지 쓸 수 있어요', 'err', 5000); return; }
    let raw;
    try { raw = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()); }
    catch (e) { toast('글자로 된 규칙 파일이 아니에요', 'err', 5000); return; }
    if (cur === at && !busy) await paste(raw);
  });
  $('btnRulesFile').addEventListener('click', () => $('rulesFile').click());

  async function paste(raw) {
    const p = readPaste(raw);
    if (p.error) { toast(p.error, 'err', 6000); return; }
    const mine = service(cur.release.name) === 'storage' ? 'firebase.storage' : 'cloud.firestore';
    if (p.service && p.service !== mine) { toast(`${p.service === 'firebase.storage' ? 'Storage' : 'Firestore'} 규칙이에요. 위에서 대상을 바꾼 뒤 붙여넣어 주세요`, 'err', 6000); return; }
    const src = text();
    let r = null;
    if (p.full) {
      // 전체 규칙이면 통째로 교체. 사라지는 컬렉션은 아래 요약과 배포 확인창에서 알려 줌
      const before = new Map(items(src).map((i) => [i.key, src.slice(i.start, i.end)]));
      const now = items(p.text);
      r = { text: p.text + '\n', lost: lostPaths(src, p.text), same: [], added: now.filter((i) => !before.has(i.key)).map((i) => i.label),
        replaced: now.filter((i) => before.has(i.key) && dedent(before.get(i.key)) !== dedent(p.text.slice(i.start, i.end))).map((i) => i.label) };
    }
    if (!r) r = merge(src, p.text);
    if (!r) { toast('넣을 자리를 찾지 못했어요. 편집 탭에서 괄호가 맞는지 확인해 주세요', 'err', 5000); return; }
    if (r.text.trim() === src.trim()) { toast('지금 규칙과 똑같아요. 바뀐 게 없어요', 'info'); return; }
    openCol = null;
    replaceText(r.text);
    refreshCols();
    const line = (cls, k, arr) => { const d = el('div', cls); d.append(el('b', null, `${k} ${arr.length}`), el('span', null, [...new Set(arr)].join(', '))); return d; };
    $('rulesNote').replaceChildren(...[
      r.replaced.length && line('', '바뀜', r.replaced),
      r.added.length && line('', '추가', r.added),
      r.lost.length && line('lost', '사라짐', r.lost),
      !r.replaced.length && !r.added.length && !r.lost.length && el('div', null, '컬렉션 규칙 말고 다른 부분이 바뀌었어요.'),
    ].filter(Boolean));
    $('rulesNote').classList.remove('hidden');
    toast(p.full ? '전체 규칙을 바꿨어요. 배포해야 적용돼요' : '제자리에 넣었어요. 배포해야 적용돼요', 'ok');
  }

  function fillPresets() {
    const st = service(cur.release.name) === 'storage';
    $('rulesColLabel').textContent = st ? '폴더 이름' : '컬렉션 이름';
    $('rulesColName').placeholder = st ? '예: photos' : '예: game2048_users';
    $('rulesPreset').replaceChildren(...PRESETS[st ? 'storage' : 'firestore'].map((p) => { const o = el('option', null, p.name); o.value = p.id; return o; }));
  }
  $('btnRulesAdd').addEventListener('click', async () => {
    if (!cur) return;
    const name = $('rulesColName').value.trim();
    if (!name || /[\s/{}'"*;]/.test(name) || /^\.{1,2}$/.test(name) || /^__.*__$/.test(name)) { toast('이름에는 공백, /, 괄호, 따옴표를 쓸 수 없어요', 'err'); return; }
    if (parse(text()).some((b) => b.short.split('/')[1] === name)) {
      const ok = await sheetConfirm({
        title: `${name} 규칙이 이미 있어요`,
        body: el('p', 'sheet-note', '같은 곳에 규칙이 여러 개면 하나만 허용해도 허용돼요. 더 막으려는 거라면 추가하지 말고 원래 규칙을 고쳐야 해요.'),
        ok: '그래도 추가',
      });
      if (!ok) return;
    }
    const preset = PRESETS[service(cur.release.name)].find((p) => p.id === $('rulesPreset').value);
    const r = insertBlock(text(), name, preset);
    if (!r) { toast('넣을 자리를 찾지 못했어요. 편집 탭에서 괄호가 맞는지 확인해 주세요', 'err', 5000); return; }
    replaceText(r.text);
    $('rulesColName').value = '';
    jump(lineOf(r.text, r.at));
    toast('규칙을 넣었어요. 배포해야 적용돼요', 'ok');
  });

  // ---------- 검사 · 배포 ----------
  function buildSource() {
    const files = cur.source.files.map((f, i) => ({ name: f.name || 'firestore.rules', content: i ? f.content : text() }));
    return Object.assign({}, cur.source, { files });
  }
  const projectPath = () => `projects/${encodeURIComponent(cur.release.name.split('/')[1])}`;

  async function test(source) {
    const r = await api(`${RULES}${projectPath()}:test`, { method: 'POST', body: { source } });
    const issues = r.issues || [];
    const errors = issues.filter((i) => i.severity === 'ERROR');
    $('rulesIssues').replaceChildren(
      ...issues.map((i) => issueRow(i.severity === 'ERROR' ? 'danger' : 'warn', i.sourcePosition && i.sourcePosition.line, `${i.severity === 'ERROR' ? '문법 오류' : '확인'}: ${i.description}`)),
      ...lint(text()).map((i) => issueRow(i.level, i.line, i.text)));
    return errors.length;
  }
  $('btnRulesTest').addEventListener('click', () => working(async () => {
    const n = await test(buildSource());
    setTab('edit');
    toast(n ? `문법 오류가 ${n}개 있어요` : '문법 오류가 없어요', n ? 'err' : 'ok');
  }));

  function diffNode(from, to) {
    const rows = lineDiff(from, to);
    const pre = el('pre', 'diff r-diff');
    let skipped = false;
    rows.forEach((r, i) => {
      const near = r[0] !== 'ctx' || rows.slice(Math.max(0, i - 2), i + 3).some((x) => x[0] !== 'ctx');
      if (!near) { if (!skipped) pre.append(el('span', 'hunk', '⋯')); skipped = true; return; }
      skipped = false;
      pre.append(el('span', r[0], (r[0] === 'add' ? '+' : r[0] === 'del' ? '-' : ' ') + r[1]));
    });
    return pre;
  }

  function confirmApply({ title, ok, live, next, moved, lost }) {
    const risks = lint(next).filter((i) => i.level === 'danger');
    const gone = lostPaths(live.text, next);
    const body = [
      kv('프로젝트', cur.release.name.split('/')[1]),
      kv('대상', releaseLabel(cur.release.name)),
      moved ? el('div', 'notice err-text', '불러온 뒤에 다른 곳에서 규칙이 바뀌었어요. 아래 빨간 줄이 지워도 되는 내용인지 꼭 확인해 주세요.') : null,
      gone.length ? el('div', 'notice err-text', `사라지는 컬렉션 규칙 ${gone.length}개: ${gone.join(', ')}`) : null,
      lost ? el('div', 'notice warn', '편집기에 있는 배포 안 한 수정 내용은 사라져요.') : null,
      ...risks.map((r) => el('div', 'notice err-text', `${r.line}줄 · ${r.text}`)),
      diffNode(live.text, next),
      el('p', 'sheet-note', '이 프로젝트를 쓰는 사이트와 앱 전체에 적용돼요. 다 퍼지는 데 몇 분 걸릴 수 있어요.'),
    ];
    return sheetConfirm({ title, body, ok, danger: !!risks.length || !!gone.length || moved });
  }

  async function publish(rulesetName) {
    const name = cur.release.name;
    const path = name.split('/').map(encodeURIComponent).join('/');
    await api(RULES + path, { method: 'PATCH', body: { release: { name, rulesetName } } });
  }

  $('btnRulesDeploy').addEventListener('click', () => working(async () => {
    const source = buildSource();
    const next = text();
    if (await test(source)) { setTab('edit'); toast('문법 오류를 먼저 고쳐 주세요', 'err'); return; }
    const live = await fetchCurrent(cur.release.name);
    if (live.text === next) { ls.del(K.draft + cur.release.name); cur = live; changed(); toast('이미 서버에 같은 규칙이 적용돼 있어요', 'info'); return; }
    if (!await confirmApply({ title: '규칙을 배포할까요?', ok: '배포', live, next, moved: live.rulesetName !== cur.rulesetName })) return;
    const rs = await api(`${RULES}${projectPath()}/rulesets`, { method: 'POST', body: { source } });
    await publish(rs.name);
    await applied(rs.name, source, next, '규칙을 배포했어요');
  }));

  async function applied(rulesetName, source, next, msg) {
    ls.del(K.draft + cur.release.name);
    cur = { release: Object.assign({}, cur.release, { rulesetName, updateTime: new Date().toISOString() }), rulesetName, source, text: next };
    $('rulesText').value = next;
    resetUndo();
    $('rulesMeta').textContent = `마지막 배포 ${when(cur.release.updateTime)}`;
    changed();
    setTab('edit');
    toast(msg, 'ok');
  }

  $('btnRulesReset').addEventListener('click', async () => {
    if (!cur) return;
    const ok = await sheetConfirm({ title: '수정한 내용을 버릴까요?', body: el('p', 'sheet-note', '서버에 적용된 규칙으로 돌아가요. 버린 내용은 되살릴 수 없어요.'), ok: '버리기', danger: true });
    if (ok && cur) { $('rulesText').value = cur.text; resetUndo(); changed(); refreshCols(); }
  });

  // ---------- 이전 버전 ----------
  async function loadVersions() {
    const box = $('rulesVerList');
    const at = cur;
    if (!at) return;
    box.replaceChildren(el('li', 'meta', '불러오는 중…'));
    try {
      const svc = service(at.release.name) === 'storage' ? 'firebase.storage' : 'cloud.firestore';
      const list = (await pages(`${RULES}${projectPath()}/rulesets`, 'rulesets', 25))
        .filter((r) => !r.metadata || !r.metadata.services || r.metadata.services.includes(svc))
        .sort((a, b) => String(b.createTime).localeCompare(String(a.createTime))).slice(0, 30);
      if (cur !== at) return;
      box.replaceChildren(...list.map((r) => {
        const li = el('li', 'r-ver');
        li.append(el('span', null, when(r.createTime)));
        if (r.name === at.rulesetName) li.append(el('span', 'pill on', '적용 중'));
        else {
          const b = el('button', 'btn small', '되돌리기');
          b.addEventListener('click', () => rollback(r));
          li.append(b);
        }
        return li;
      }));
      if (!list.length) box.append(el('li', 'meta', '이전 버전이 없어요.'));
    } catch (e) { box.replaceChildren(); fail(e); }
  }
  const rollback = (r) => working(async () => {
    const old = await fetchRuleset(r.name);
    const live = await fetchCurrent(cur.release.name);
    if (!await confirmApply({ title: `${when(r.createTime)} 버전으로 되돌릴까요?`, ok: '되돌리기', live, next: old.text, moved: live.rulesetName !== cur.rulesetName, lost: dirty() })) return;
    await publish(r.name);
    await applied(r.name, old.source, old.text, '이전 규칙으로 되돌렸어요');
  });

  // ---------- 화면 전환 ----------
  function showEditor(on) {
    $('rulesMain').classList.toggle('hidden', !on);
    $('rulesBar').classList.toggle('hidden', !on);
    if (!on) $('rulesMeta').textContent = '';
  }
  function render() {
    const client = ls.get(K.client);
    const setup = !client || editSetup;
    const inn = !!getToken();
    $('rulesSetup').classList.toggle('hidden', !setup);
    $('rulesLogin').classList.toggle('hidden', setup || inn);
    $('rulesPick').classList.toggle('hidden', setup || !inn);
    $('btnRulesConf').classList.toggle('hidden', !client);
    $('btnRulesLogout').classList.toggle('hidden', !inn);
    if (setup || !inn) { showEditor(false); cur = null; gen++; }
    if (setup) $('rulesClient').value = client || '';
    return !setup && inn;
  }
  function open() {
    const r = $('rules');
    if (!r.classList.contains('hidden')) return;
    r.classList.remove('hidden');
    document.body.classList.add('rules-open');
    requestAnimationFrame(() => r.classList.add('open'));
    try { history.pushState({ rules: true }, ''); } catch (e) { /* ignore */ }
    clearFail();
    if (render() && !cur) loadProjects();
  }
  function hide() {
    $('rules').classList.remove('open');
    document.body.classList.remove('rules-open');
    setTimeout(() => $('rules').classList.add('hidden'), 200);
  }
  $('btnRules').addEventListener('click', open);
  $('rulesClose').addEventListener('click', () => { if (history.state && history.state.rules) history.back(); else hide(); });
  window.addEventListener('popstate', (e) => {
    if (!$('rules').classList.contains('hidden') && !(e.state && e.state.rules)) hide();
  });

  $('btnRulesLogin').addEventListener('click', login);
  $('btnRulesLogout').addEventListener('click', () => { ss.del(K.token); render(); toast('구글에서 로그아웃했어요', 'ok'); });
  $('btnRulesConf').addEventListener('click', () => { editSetup = !editSetup; if (render()) loadProjects(); });
  $('btnRulesClient').addEventListener('click', () => {
    const v = $('rulesClient').value.trim();
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) { toast('클라이언트 ID는 .apps.googleusercontent.com으로 끝나요', 'err', 5000); return; }
    if (v !== ls.get(K.client)) ss.del(K.token);
    ls.set(K.client, v);
    editSetup = false;
    if (render()) loadProjects();
  });
  $('rulesRedirect').textContent = redirectUri;
  $('btnRulesCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(redirectUri); toast('주소를 복사했어요', 'ok'); }
    catch (e) { toast('복사하지 못했어요. 길게 눌러서 복사해 주세요', 'err'); }
  });

  $('rulesProject').addEventListener('change', () => { ls.set(K.project, $('rulesProject').value); loadReleases(); });
  $('rulesTarget').addEventListener('change', () => { ls.set(K.target + $('rulesProject').value, $('rulesTarget').value); loadRules(); });
  $('btnRulesReload').addEventListener('click', () => ($('rulesTarget').value ? loadRules() : loadProjects()));
  for (const b of document.querySelectorAll('[data-rtab]')) b.addEventListener('click', () => setTab(b.dataset.rtab));
  $('rulesText').addEventListener('scroll', () => { $('rulesLines').scrollTop = $('rulesText').scrollTop; });
  $('rulesText').addEventListener('input', () => {
    const t = $('rulesText');
    if (/[‘’“”]/.test(t.value)) { // 아이폰 키보드의 둥근 따옴표는 규칙 문법 오류가 됨
      const s = t.selectionStart, e = t.selectionEnd;
      t.value = t.value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
      t.setSelectionRange(s, e);
    }
    resetUndo();
    changed();
  });

  // 새로고침하면 화면은 닫혀 있는데 기록에만 열린 상태가 남아서, 뒤로가기가 헛돌지 않게 지움
  if (history.state && history.state.rules) history.replaceState(null, '');
  if (receiveLogin()) open();
  window.addEventListener('hashchange', () => { if (receiveLogin()) { open(); if (render()) loadProjects(); } });
})(typeof self !== 'undefined' ? self : this);
