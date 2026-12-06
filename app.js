/* Patch Pusher — UI & GitHub API */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = { token: 'pp.token', repo: 'pp.repo', branch: 'pp.branch:', exp: 'pp.tokenExp', hist: 'pp.history' };
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
    del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const bytesToB64 = (bytes) => {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const fmtSize = (blk) => {
    if (blk.type === 'delta') return '변경';
    const n = blk.size;
    return n < 1024 ? `${n}B` : n < 1048576 ? `${(n / 1024).toFixed(1)}KB` : `${(n / 1048576).toFixed(1)}MB`;
  };
  const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  let token = ls.get(KEY.token) || '';
  let patches = null;
  let busy = false;
  let repoList = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- GitHub API ----------
  let lastHeaders = null;
  async function gh(path, { method = 'GET', body } = {}) {
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch('https://api.github.com' + path, {
      method, headers, cache: 'no-store', body: body ? JSON.stringify(body) : undefined,
    });
    lastHeaders = res.headers;
    if (!res.ok) {
      let msg = '';
      try { msg = (await res.json()).message || ''; } catch (e) { /* ignore */ }
      const err = new Error(ghMessage(res.status, msg));
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  function ghMessage(status, msg) {
    switch (status) {
      case 401: return '토큰이 잘못됐거나 만료됐어요 (401)';
      case 403: return `권한이 없어요 (403) ${msg} — 토큰에 Contents 쓰기 권한이 있는지 확인해 주세요`;
      case 404: return `찾을 수 없어요 (404) ${msg} — 토큰이 이 레포에 접근할 수 있는지 확인해 주세요`;
      case 409: return `충돌 (409) ${msg}`;
      case 422: return `GitHub가 거부했어요 (422) ${msg}`;
      default: return `GitHub 오류 ${status} ${msg}`;
    }
  }

  // ---------- 설정 ----------
  function toggleSettings(show) {
    const sec = $('secSettings');
    const visible = show === undefined ? sec.classList.contains('hidden') : show;
    sec.classList.toggle('hidden', !visible);
  }

  async function checkUser() {
    if (!token) {
      $('userInfo').textContent = '토큰을 먼저 저장해 주세요.';
      toggleSettings(true);
      return false;
    }
    try {
      const u = await gh('/user');
      $('userInfo').textContent = `@${u.login} 계정으로 연결됨`;
      const exp = parseExp(lastHeaders && lastHeaders.get('github-authentication-token-expiration'));
      if (exp) {
        ls.set(KEY.exp, exp.toISOString());
        $('expSrc').textContent = '(GitHub에서 자동 확인)';
      } else if (!ls.get(KEY.exp)) {
        $('expSrc').textContent = '(자동 확인 안 됨 — 알고 있으면 직접 입력)';
      }
      renderExp();
      return true;
    } catch (e) {
      $('userInfo').textContent = e.message;
      toggleSettings(true);
      return false;
    }
  }

  $('btnSettings').addEventListener('click', () => toggleSettings());
  $('btnSaveToken').addEventListener('click', async () => {
    const v = $('token').value.trim();
    if (!v) return;
    token = v;
    ls.set(KEY.token, v);
    ls.del(KEY.exp);
    $('expSrc').textContent = '';
    $('token').value = '';
    if (await checkUser()) {
      toggleSettings(false);
      loadRepos();
    }
  });
  $('btnClearToken').addEventListener('click', () => {
    token = '';
    ls.del(KEY.token);
    ls.del(KEY.exp);
    renderExp();
    $('userInfo').textContent = '토큰을 지웠어요.';
    $('repoSel').replaceChildren();
    $('branchSel').replaceChildren();
    updatePushBtn();
  });

  // ---------- 레포/브랜치 ----------
  async function fetchAll(path) {
    let all = [];
    for (let page = 1; page <= 10; page++) {
      const sep = path.includes('?') ? '&' : '?';
      const r = await gh(`${path}${sep}per_page=100&page=${page}`);
      all = all.concat(r);
      if (r.length < 100) break;
    }
    return all;
  }

  async function loadRepos() {
    if (!token) return;
    const sel = $('repoSel');
    sel.replaceChildren(el('option', null, '불러오는 중…'));
    try {
      const repos = (await fetchAll('/user/repos?sort=pushed'))
        .filter((r) => !r.permissions || r.permissions.push);
      repoList = repos;
      sel.replaceChildren();
      for (const r of repos) {
        const o = el('option', null, r.full_name);
        o.value = r.full_name;
        o.dataset.def = r.default_branch;
        sel.append(o);
      }
      const last = ls.get(KEY.repo);
      if (last && repos.some((r) => r.full_name === last)) sel.value = last;
      if (!repos.length) sel.replaceChildren(el('option', null, '쓸 수 있는 레포가 없어요'));
      await loadBranches();
      recommendRepo();
    } catch (e) {
      sel.replaceChildren(el('option', null, '불러오기 실패'));
      showPatchError(e.message);
    }
  }

  async function loadBranches() {
    const full = $('repoSel').value;
    const sel = $('branchSel');
    const opt = $('repoSel').selectedOptions[0];
    if (!full || !opt || !opt.dataset.def) { sel.replaceChildren(); updatePushBtn(); return; }
    sel.replaceChildren(el('option', null, '불러오는 중…'));
    try {
      const def = opt.dataset.def;
      const names = (await fetchAll(`/repos/${full}/branches`)).map((b) => b.name);
      names.sort((a, b) => (a === def ? -1 : b === def ? 1 : a.localeCompare(b)));
      sel.replaceChildren();
      for (const n of names) {
        const o = el('option', null, n === def ? `${n} (기본)` : n);
        o.value = n;
        sel.append(o);
      }
      const last = ls.get(KEY.branch + full);
      sel.value = last && names.includes(last) ? last : def;
    } catch (e) {
      sel.replaceChildren(el('option', null, '불러오기 실패'));
      showPatchError(e.message);
    }
    updatePushBtn();
  }

  $('repoSel').addEventListener('change', () => {
    ls.set(KEY.repo, $('repoSel').value);
    loadBranches();
    if (lastRec) showRecommendation(lastRec);
  });

  // ---------- 새 브랜치 + PR 모드 ----------
  const pad = (n) => String(n).padStart(2, '0');
  function autoBranchName() {
    const d = new Date();
    return `patch/${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }
  function branchNameError(n) {
    if (!n) return '새 브랜치 이름을 입력해 주세요.';
    if (/[\s~^:?*[\\]|\.\.|@\{|\/\/|^[\/.-]|[\/.]$|\.lock$|\/\./.test(n)) return `브랜치 이름에 쓸 수 없는 형식이에요: ${n}`;
    if (n === $('branchSel').value) return '기준 브랜치와 다른 이름을 써 주세요.';
    return null;
  }
  function applyPrMode() {
    const on = $('prMode').checked;
    $('prFields').classList.toggle('hidden', !on);
    $('branchLabel').textContent = on ? '기준 브랜치 (PR 대상)' : '브랜치';
    if (on && !$('newBranch').value) $('newBranch').value = autoBranchName();
    ls.set('pp.prMode', on ? '1' : '0');
    updatePushBtn();
  }
  $('prMode').checked = ls.get('pp.prMode') === '1';
  $('prMode').addEventListener('change', applyPrMode);
  $('btnNewName').addEventListener('click', (e) => { e.preventDefault(); $('newBranch').value = autoBranchName(); });
  applyPrMode();

  // ---------- 레포 자동 추천 ----------
  // 패치가 "이미 있어야 하는 파일"(수정·삭제·이름변경 대상)이 실제로 있는 레포를 찾음
  const treeCache = new Map();
  let recGen = 0;
  let lastRec = null;

  function requiredPaths() {
    const need = new Set(), fresh = new Set(), created = new Set(), removed = new Set();
    for (const p of patches || []) {
      for (const f of p.files) {
        if (f.type === 'add') {
          if (!removed.has(f.newPath)) fresh.add(f.newPath);
          created.add(f.newPath);
        } else {
          if (!created.has(f.oldPath) && !removed.has(f.oldPath)) need.add(f.oldPath);
          if (f.type === 'delete' || f.type === 'rename') removed.add(f.oldPath);
          if (f.newPath) created.add(f.newPath);
        }
      }
    }
    return { need, fresh };
  }

  async function repoPaths(full, ref) {
    const key = `${full}@${ref}`;
    if (treeCache.has(key)) return treeCache.get(key);
    let set = null;
    try {
      const t = await gh(`/repos/${full}/git/trees/${encPath(ref)}?recursive=1`);
      set = new Set(t.tree.filter((e) => e.type === 'blob' || e.type === 'commit').map((e) => e.path));
    } catch (e) { set = null; }
    treeCache.set(key, set);
    return set;
  }

  async function recommendRepo() {
    const hint = $('repoHint');
    const gen = ++recGen;
    lastRec = null;
    if (!patches || !repoList.length) { hint.classList.add('hidden'); return; }
    const { need, fresh } = requiredPaths();
    if (!need.size) { hint.classList.add('hidden'); return; } // 새 파일만 추가하는 패치는 판단 불가
    hint.className = 'repo-hint dim';
    hint.textContent = '패치에 맞는 레포 찾는 중…';

    const cur = $('repoSel').value;
    const cands = repoList.slice(0, 12);
    const curRepo = repoList.find((r) => r.full_name === cur);
    if (curRepo && !cands.includes(curRepo)) cands.unshift(curRepo);

    const scored = [];
    for (let i = 0; i < cands.length; i += 4) {
      await Promise.all(cands.slice(i, i + 4).map(async (r) => {
        const paths = await repoPaths(r.full_name, r.default_branch);
        if (!paths) return;
        let hit = 0, clash = 0;
        for (const p of need) if (paths.has(p)) hit++;
        for (const p of fresh) if (paths.has(p)) clash++;
        scored.push({ full: r.full_name, hit, total: need.size, clash, order: repoList.indexOf(r) });
      }));
      if (gen !== recGen) return;
    }
    scored.sort((a, b) => b.hit - a.hit || a.clash - b.clash || a.order - b.order);
    const best = scored[0];
    const curScore = scored.find((s) => s.full === cur);
    const perfect = (s) => s && s.hit === s.total && s.clash === 0;

    if (best && perfect(best) && !perfect(curScore)) {
      $('repoSel').value = best.full;
      ls.set(KEY.repo, best.full);
      await loadBranches();
      if (gen !== recGen) return;
    }
    lastRec = { best, scored, checked: cands.length };
    showRecommendation(lastRec);
  }

  function showRecommendation({ best, scored, checked }) {
    const hint = $('repoHint');
    const cur = $('repoSel').value;
    const curScore = scored.find((s) => s.full === cur);
    hint.replaceChildren();
    if (curScore && curScore.hit === curScore.total && curScore.clash === 0) {
      hint.className = 'repo-hint ok';
      hint.textContent = `✓ 패치의 파일 ${curScore.total}개가 모두 이 레포에 있어요`;
    } else if (best && best.hit > 0 && best.full !== cur) {
      hint.className = 'repo-hint warn';
      hint.append(el('span', null, `추천: ${best.full} (파일 ${best.hit}/${best.total}개 일치) `));
      const b = el('button', 'chip', '이 레포로');
      b.addEventListener('click', async (e) => {
        e.preventDefault();
        $('repoSel').value = best.full;
        ls.set(KEY.repo, best.full);
        await loadBranches();
        showRecommendation(lastRec);
      });
      hint.append(b);
    } else if (curScore) {
      hint.className = 'repo-hint warn';
      hint.textContent = `⚠ 이 레포에는 패치 파일이 ${curScore.hit}/${curScore.total}개만 있어요 (최근 레포 ${checked}개 확인)`;
    } else {
      hint.className = 'repo-hint warn';
      hint.textContent = `⚠ 최근 레포 ${checked}개 중에 패치 파일이 있는 레포를 못 찾았어요`;
    }
  }
  $('branchSel').addEventListener('change', () => ls.set(KEY.branch + $('repoSel').value, $('branchSel').value));
  $('btnReloadRepos').addEventListener('click', (e) => { e.preventDefault(); loadRepos(); });

  // ---------- 패치 불러오기 ----------
  function showPatchError(msg) {
    const box = $('patchError');
    box.textContent = msg || '';
    box.classList.toggle('hidden', !msg);
  }

  function loadParts(parts) {
    parts.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const chunks = [];
    parts.forEach((p, k) => { if (k) chunks.push(new Uint8Array([10])); chunks.push(p.bytes); });
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const text = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { text.set(c, o); o += c.length; }
    showPatchError('');
    $('secLog').classList.add('hidden');
    try {
      patches = PatchLib.parsePatchText(text);
      $('dropLabel').textContent = parts.length === 1 ? parts[0].name : `파일 ${parts.length}개`;
    } catch (e) {
      patches = null;
      $('dropLabel').textContent = '.patch 파일 선택';
      showPatchError(e.message);
    }
    renderPreview();
    updatePushBtn();
    recommendRepo();
  }

  $('fileInput').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    const parts = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    e.target.value = '';
    loadParts(parts);
  });

  $('btnPaste').addEventListener('click', () => {
    const t = $('pasteText').value;
    if (!t.trim()) return;
    loadParts([{ name: '붙여넣은 패치', bytes: new TextEncoder().encode(t) }]);
    $('pasteBox').open = false;
  });

  // 안드로이드 공유로 받은 파일 (service worker가 캐시에 넣어 둠)
  async function receiveShared() {
    const u = new URL(location.href);
    if (!u.searchParams.has('shared')) return;
    history.replaceState(null, '', u.pathname);
    if (!('caches' in window)) return;
    const key = (k) => new URL(`__share__/${k}`, location.href).href;
    try {
      const c = await caches.open('pp-share');
      const metaRes = await c.match(key('meta'));
      if (!metaRes) return;
      const meta = await metaRes.json();
      const parts = [];
      for (let i = 0; i < meta.count; i++) {
        const r = await c.match(key(i));
        if (r) parts.push({ name: decodeURIComponent(r.headers.get('X-Name') || 'shared.patch'), bytes: new Uint8Array(await r.arrayBuffer()) });
      }
      if (!parts.length && meta.text) parts.push({ name: '공유받은 텍스트', bytes: new TextEncoder().encode(meta.text) });
      for (const k of await c.keys()) await c.delete(k);
      if (parts.length) loadParts(parts);
      else showPatchError('공유받은 내용이 비어 있어요.');
    } catch (e) {
      showPatchError('공유받은 파일을 읽지 못했어요: ' + e.message);
    }
  }

  // ---------- 미리보기 ----------
  const TYPE_LABEL = { add: '추가', delete: '삭제', modify: '수정', rename: '이름변경', copy: '복사' };

  function diffView(f) {
    const pre = el('pre', 'diff');
    let count = 0;
    for (const h of f.hunks) {
      pre.append(el('span', 'hunk', PatchLib.u8(h.header) + '\n'));
      for (const l of h.lines) {
        if (++count > 1500) { pre.append(el('span', 'hunk', '… (너무 길어서 생략)\n')); return pre; }
        pre.append(el('span', l.t === '+' ? 'add' : l.t === '-' ? 'del' : 'ctx', l.t + PatchLib.u8(l.s) + '\n'));
      }
    }
    if (!f.hunks.length) pre.append(el('span', 'hunk', '내용 변경 없음'));
    return pre;
  }

  function renderPreview() {
    const box = $('preview');
    box.replaceChildren();
    const sec = $('secPreview');
    if (!patches) { sec.classList.add('hidden'); $('msgField').classList.add('hidden'); return; }
    sec.classList.remove('hidden');
    $('msgField').classList.toggle('hidden', !patches.some((p) => p.plain));

    let files = 0, adds = 0, dels = 0;
    patches.forEach((p, idx) => {
      const card = el('div', 'patch');
      const head = el('div', 'patch-head');
      head.append(el('span', 'num', String(idx + 1)));
      const title = el('strong', null, p.plain ? '(일반 diff — 메시지 직접 입력)' : p.subject);
      head.append(title);
      card.append(head);
      if (!p.plain) {
        const editBtn = el('button', 'icon-btn small edit-btn', '✏');
        editBtn.setAttribute('aria-label', '커밋 메시지 수정');
        head.append(editBtn);
        const editor = el('textarea', 'msg-editor hidden');
        editor.rows = Math.min(10, Math.max(3, p.message.split('\n').length + 1));
        editor.spellcheck = false;
        editor.value = p.message.replace(/\n+$/, '');
        if (p.original === undefined) p.original = p.message;
        const reset = el('button', 'chip hidden', '원래대로');
        const sync = () => {
          const v = editor.value.replace(/\s+$/, '');
          const subject = v.split('\n')[0].trim();
          p.message = (v || '(제목 없음)') + '\n';
          p.subject = subject || '(제목 없음)';
          title.textContent = p.subject;
          const changed = p.message !== p.original;
          title.classList.toggle('edited', changed);
          reset.classList.toggle('hidden', !changed);
        };
        editor.addEventListener('input', sync);
        editBtn.addEventListener('click', () => {
          editor.classList.toggle('hidden');
          if (!editor.classList.contains('hidden')) editor.focus();
        });
        reset.addEventListener('click', () => { editor.value = p.original.replace(/\n+$/, ''); sync(); });
        card.append(editor, reset);
        sync();
      }
      if (p.author) {
        const when = p.author.date ? new Date(p.author.date).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '';
        card.append(el('div', 'meta', `${p.author.name} · ${when}`));
      }
      const ul = el('ul', 'files');
      for (const f of p.files) {
        files++; adds += f.adds; dels += f.dels;
        const li = el('li');
        const det = el('details');
        const sum = el('summary');
        const modeChanged = f.oldMode && f.newMode && f.oldMode !== f.newMode;
        sum.append(el('span', `badge t-${f.type}`, TYPE_LABEL[f.type] + (modeChanged ? '·권한' : '')));
        const name = f.type === 'rename' || f.type === 'copy' ? `${f.oldPath} → ${f.newPath}` : (f.newPath || f.oldPath);
        sum.append(el('span', 'path', name));
        const st = el('span', 'stat');
        if (f.binary) st.append(el('span', 'warn', '바이너리 내용 없음 ✕'));
        else if (f.binaryPatch) st.append(el('span', 'bin', `바이너리 ${fmtSize(f.binaryPatch.forward)}`));
        else {
          if (f.adds) st.append(el('span', 'plus', `+${f.adds}`));
          if (f.dels) st.append(el('span', 'minus', `−${f.dels}`));
        }
        sum.append(st);
        det.append(sum);
        det.addEventListener('toggle', () => {
          if (det.open && !det.querySelector('pre')) det.append(diffView(f));
        });
        li.append(det);
        ul.append(li);
      }
      if (!p.files.length) ul.append(el('li', 'meta', '변경 없는 커밋'));
      card.append(ul);
      box.append(card);
    });
    const bin = patches.some((p) => p.files.some((f) => f.binary));
    $('summary').textContent = `커밋 ${patches.length}개 · 파일 ${files}개 · +${adds} −${dels}` + (bin ? ' · ⚠ 바이너리 내용이 빠진 파일이 있어요 (git diff --binary로 다시 만들어 주세요)' : '');
  }

  function updatePushBtn() {
    const ok = !busy && patches && token && $('repoSel').value && $('branchSel').value &&
      !patches.some((p) => p.files.some((f) => f.binary));
    $('btnPush').disabled = !ok;
    const verb = $('prMode').checked ? 'PR로 올리기' : '푸시하기';
    $('btnPush').textContent = busy ? '올리는 중…' : patches ? `${verb} (커밋 ${patches.length}개)` : verb;
  }

  // ---------- 로그 ----------
  function log(msg, kind) {
    $('secLog').classList.remove('hidden');
    const li = el('li', kind || '', msg);
    $('log').append(li);
    li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return li;
  }

  // ---------- 푸시 ----------
  async function push() {
    if (busy || !patches) return;
    const full = $('repoSel').value;
    const branch = $('branchSel').value;
    const plainMsg = $('commitMsg').value.trim();
    if (patches.some((p) => p.plain) && !plainMsg) {
      $('commitMsg').focus();
      showPatchError('일반 diff는 커밋 메시지를 입력해야 해요.');
      return;
    }
    const prMode = $('prMode').checked;
    const newBranch = $('newBranch').value.trim();
    if (prMode) {
      const bad = branchNameError(newBranch);
      if (bad) { $('newBranch').focus(); showPatchError(bad); return; }
    }
    const question = prMode
      ? `${full}\n${branch} 기준으로 새 브랜치 ${newBranch} 를 만들고\n커밋 ${patches.length}개를 올린 뒤 PR을 만들까요?`
      : `${full}\n${branch} 브랜치에 커밋 ${patches.length}개를 푸시할까요?`;
    if (!confirm(question)) return;

    busy = true;
    updatePushBtn();
    $('log').replaceChildren();
    stopDeploy();
    showPatchError('');
    try {
      log('브랜치 확인 중…', 'dim');
      const ref = await gh(`/repos/${full}/git/ref/heads/${encPath(branch)}`);
      const baseSha = ref.object.sha;
      if (prMode) {
        try {
          await gh(`/repos/${full}/git/ref/heads/${encPath(newBranch)}`);
          throw new Error(`브랜치 ${newBranch} 가 이미 있어요. 다른 이름을 써 주세요.`);
        } catch (e) {
          if (e.status !== 404) throw e;
        }
      }
      const baseCommit = await gh(`/repos/${full}/git/commits/${baseSha}`);
      const tree = await gh(`/repos/${full}/git/trees/${baseCommit.tree.sha}?recursive=1`);
      const map = new Map();
      for (const e of tree.tree) if (e.type === 'blob' || e.type === 'commit') map.set(e.path, { mode: e.mode, sha: e.sha });
      if (tree.truncated) log('레포가 커서 파일 목록이 잘렸어요. 필요한 파일은 하나씩 찾을게요.', 'dim');

      const repo = {
        getEntry: async (p) => {
          if (map.has(p)) return map.get(p);
          if (!tree.truncated) return null;
          try {
            const c = await gh(`/repos/${full}/contents/${encPath(p)}?ref=${baseSha}`);
            if (Array.isArray(c)) return null;
            return { mode: c.type === 'symlink' ? '120000' : '100644', sha: c.sha };
          } catch (e) {
            if (e.status === 404) return null;
            throw e;
          }
        },
        getBytes: async (sha) => {
          const b = await gh(`/repos/${full}/git/blobs/${sha}`);
          return b.encoding === 'base64' ? PatchLib.b64ToBytes(b.content) : new TextEncoder().encode(b.content);
        },
      };

      log('패치 적용 확인 중…', 'dim');
      const results = await PatchLib.buildSeries(patches, repo, { message: plainMsg });
      log('모든 변경이 깔끔하게 들어가요. 커밋 만드는 중…', 'dim');

      let parent = baseSha, parentTree = baseCommit.tree.sha;
      const made = [];
      for (const [k, r] of results.entries()) {
        const entries = [];
        for (const [path, e] of r.changes) {
          if (e === null) { entries.push({ path, mode: '100644', type: 'blob', sha: null }); continue; }
          const type = e.mode === '160000' ? 'commit' : 'blob';
          if (e.bytes === undefined) { entries.push({ path, mode: e.mode, type, sha: e.sha }); continue; }
          let text = null;
          try { text = dec.decode(e.bytes); } catch (err) { text = null; }
          if (text !== null) entries.push({ path, mode: e.mode, type, content: text });
          else {
            const blob = await gh(`/repos/${full}/git/blobs`, { method: 'POST', body: { content: bytesToB64(e.bytes), encoding: 'base64' } });
            entries.push({ path, mode: e.mode, type, sha: blob.sha });
          }
        }
        let treeSha = parentTree;
        if (entries.length) {
          const t = await gh(`/repos/${full}/git/trees`, { method: 'POST', body: { base_tree: parentTree, tree: entries } });
          treeSha = t.sha;
        }
        const body = { message: r.message, tree: treeSha, parents: [parent] };
        if (r.author) body.author = r.author;
        const c = await gh(`/repos/${full}/git/commits`, { method: 'POST', body });
        parent = c.sha;
        parentTree = treeSha;
        made.push({ sha: c.sha, subject: r.subject });
        log(`커밋 ${k + 1}/${results.length} 생성: ${r.subject}`, 'dim');
      }

      let prUrl = null;
      if (prMode) {
        try {
          await gh(`/repos/${full}/git/refs`, { method: 'POST', body: { ref: `refs/heads/${newBranch}`, sha: parent } });
        } catch (e) {
          if (e.status === 422) throw new Error(`브랜치 ${newBranch} 를 만들 수 없어요 (이미 있거나 이름이 잘못됐어요).`);
          throw e;
        }
        log(`✓ 새 브랜치 ${newBranch} 에 커밋 ${made.length}개를 올렸어요`, 'ok');
        const title = made.length === 1 ? made[0].subject : `${made[0].subject} 외 ${made.length - 1}개`;
        const body = made.map((m) => `- ${m.subject}`).join('\n') + '\n\n_Patch Pusher로 올림_';
        try {
          const pr = await gh(`/repos/${full}/pulls`, { method: 'POST', body: { title, head: newBranch, base: branch, body } });
          prUrl = pr.html_url;
          const li = log('', 'ok');
          const a = el('a', 'pr-link', `PR #${pr.number} 열기 ↗`);
          a.href = pr.html_url; a.target = '_blank'; a.rel = 'noopener';
          li.append(a);
        } catch (e) {
          const li = log(`PR은 자동으로 못 만들었어요 (${e.status === 403 ? '토큰에 Pull requests 쓰기 권한 필요' : e.message}). `, 'warn');
          const a = el('a', null, '여기서 직접 만들기 ↗');
          a.href = `https://github.com/${full}/compare/${encPath(branch)}...${encPath(newBranch)}?expand=1`;
          a.target = '_blank'; a.rel = 'noopener';
          li.append(a);
        }
      } else {
        try {
          await gh(`/repos/${full}/git/refs/heads/${encPath(branch)}`, { method: 'PATCH', body: { sha: parent, force: false } });
        } catch (e) {
          if (e.status === 422) throw new Error('그 사이에 브랜치가 바뀌었어요. 다시 푸시해 주세요. (덮어쓰지 않았어요)');
          throw e;
        }
        log(`✓ ${full} @ ${branch} 에 푸시 완료`, 'ok');
      }
      for (const m of made) {
        const li = log('', 'commit');
        const a = el('a', null, `${m.sha.slice(0, 7)}  ${m.subject}`);
        a.href = `https://github.com/${full}/commit/${m.sha}`;
        a.target = '_blank';
        a.rel = 'noopener';
        li.append(a);
      }
      patches = null;
      $('dropLabel').textContent = '.patch 파일 선택';
      renderPreview();
      recommendRepo();
      saveLast({
        full, branch: prMode ? newBranch : branch, base: branch, mode: prMode ? 'pr' : 'direct', prUrl,
        before: baseSha, after: parent, count: made.length,
        subject: made.length ? made[made.length - 1].subject : '', at: Date.now(),
      });
      addHist({
        at: Date.now(), full, branch: prMode ? newBranch : branch, base: branch, mode: prMode ? 'pr' : 'direct',
        prUrl, before: baseSha, after: parent, count: made.length, subjects: made.map((m) => m.subject),
      });
      if (prMode) { $('newBranch').value = autoBranchName(); }
      watchDeploy(full, parent);
    } catch (e) {
      log(e.message, 'err');
      log(prMode ? '기존 브랜치는 그대로예요.' : '브랜치는 그대로예요 (아무것도 바뀌지 않았어요).', 'dim');
    } finally {
      busy = false;
      updatePushBtn();
    }
  }
  $('btnPush').addEventListener('click', push);

  // ---------- 최근 푸시 되돌리기 ----------
  const LAST_KEY = 'pp.last';
  const LAST_TTL = 24 * 60 * 60 * 1000;

  function getLast() {
    try { return JSON.parse(ls.get(LAST_KEY) || 'null'); } catch (e) { return null; }
  }
  function saveLast(v) { ls.set(LAST_KEY, JSON.stringify(v)); renderLast(); }

  function renderLast() {
    const last = getLast();
    const sec = $('secLast');
    if (!last || last.undone || last.dismissed || Date.now() - last.at > LAST_TTL) { sec.classList.add('hidden'); return; }
    const when = new Date(last.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const where = last.mode === 'pr' ? `${last.full} → 새 브랜치 ${last.branch} (PR)` : `${last.full} @ ${last.branch}`;
    $('lastInfo').textContent = `${where} · 커밋 ${last.count}개 · ${when}\n${last.subject}`;
    $('btnUndo').textContent = last.mode === 'pr' ? '브랜치 삭제' : '되돌리기';
    sec.classList.remove('hidden');
  }

  $('btnLastClose').addEventListener('click', () => {
    const last = getLast();
    if (last) saveLast({ ...last, dismissed: true });
  });

  $('btnUndo').addEventListener('click', async () => {
    const last = getLast();
    if (!last || busy) return;
    const isPr = last.mode === 'pr';
    const q = isPr
      ? `${last.full}\n새 브랜치 ${last.branch} 를 삭제할까요?\n열려 있는 PR은 자동으로 닫혀요. ${last.base} 브랜치는 원래부터 그대로예요.`
      : `${last.full} @ ${last.branch}\n푸시 전(${last.before.slice(0, 7)})으로 되돌릴까요?\n방금 올린 커밋 ${last.count}개가 브랜치에서 빠져요.`;
    if (!confirm(q)) return;
    busy = true;
    updatePushBtn();
    $('btnUndo').disabled = true;
    $('log').replaceChildren();
    stopDeploy();
    try {
      const ref = await gh(`/repos/${last.full}/git/ref/heads/${encPath(last.branch)}`);
      if (ref.object.sha !== last.after) {
        throw new Error('그 사이에 브랜치에 다른 커밋이 올라와서 되돌리지 않았어요. (덮어쓰면 그 커밋이 사라져요)');
      }
      if (isPr) {
        await gh(`/repos/${last.full}/git/refs/heads/${encPath(last.branch)}`, { method: 'DELETE' });
        saveLast({ ...last, undone: true });
        markHistUndone(last.after);
        log(`🗑 ${last.full} 의 브랜치 ${last.branch} 를 삭제했어요`, 'ok');
      } else {
        try {
          await gh(`/repos/${last.full}/git/refs/heads/${encPath(last.branch)}`, { method: 'PATCH', body: { sha: last.before, force: true } });
        } catch (e) {
          if (e.status === 422 || e.status === 403) throw new Error(`${e.message}\n브랜치 보호 규칙이 강제 이동을 막고 있을 수 있어요.`);
          throw e;
        }
        saveLast({ ...last, undone: true });
        markHistUndone(last.after);
        log(`↩ ${last.full} @ ${last.branch} 를 ${last.before.slice(0, 7)} 으로 되돌렸어요`, 'ok');
        watchDeploy(last.full, last.before);
      }
    } catch (e) {
      log(e.message, 'err');
    } finally {
      busy = false;
      $('btnUndo').disabled = false;
      updatePushBtn();
    }
  });

  // ---------- 배포(Actions) 상태 ----------
  let deployGen = 0;
  function stopDeploy() { deployGen++; $('deploy').classList.add('hidden'); }

  // 토큰에 Actions 권한이 없어도 공개 레포는 익명으로 읽을 수 있음
  async function ghRead(path) {
    try { return await gh(path); }
    catch (e) {
      if (e.status !== 403 && e.status !== 404) throw e;
      const res = await fetch('https://api.github.com' + path, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!res.ok) { const err = new Error(`GitHub ${res.status}`); err.status = res.status; throw err; }
      return res.json();
    }
  }

  async function siteUrl(full) {
    try {
      const p = await ghRead(`/repos/${full}/pages`);
      if (p && p.html_url) return p.html_url;
    } catch (e) { /* 권한 없음 → 추측 */ }
    const [owner, repo] = full.split('/');
    const host = `${owner.toLowerCase()}.github.io`;
    return repo.toLowerCase() === host ? `https://${host}/` : `https://${host}/${repo}/`;
  }

  const RUN_STATE = (r) => {
    if (r.status !== 'completed') return r.status === 'in_progress' ? ['진행 중', 'running'] : ['대기 중', 'running'];
    switch (r.conclusion) {
      case 'success': return ['완료', 'ok'];
      case 'skipped': return ['건너뜀', 'dim'];
      case 'cancelled': return ['취소됨', 'dim'];
      default: return ['실패', 'err'];
    }
  };

  async function watchDeploy(full, sha) {
    const gen = ++deployGen;
    const box = $('deploy');
    box.classList.remove('hidden');
    box.replaceChildren(el('div', 'deploy-title', '배포 / Actions'), el('div', 'dim', '워크플로 확인 중…'));
    const start = Date.now();
    const site = siteUrl(full);
    while (gen === deployGen) {
      let runs;
      try {
        runs = (await ghRead(`/repos/${full}/actions/runs?head_sha=${sha}&per_page=10`)).workflow_runs || [];
      } catch (e) {
        if (gen !== deployGen) return;
        box.replaceChildren(el('div', 'deploy-title', '배포 / Actions'),
          el('div', 'dim', '상태를 볼 수 없어요. 비공개 레포면 토큰에 Actions: Read-only 권한을 추가해 주세요.'));
        return;
      }
      if (gen !== deployGen) return;
      const list = el('ul', 'runs');
      for (const r of runs) {
        const [label, cls] = RUN_STATE(r);
        const li = el('li', cls);
        const a = el('a', null, r.name || r.display_title || 'workflow');
        a.href = r.html_url; a.target = '_blank'; a.rel = 'noopener';
        li.append(el('span', `dot ${cls}`), a, el('span', 'run-state', label));
        list.append(li);
      }
      const parts = [el('div', 'deploy-title', '배포 / Actions'), list];
      const done = runs.length && runs.every((r) => r.status === 'completed');
      const elapsed = Date.now() - start;

      if (!runs.length && elapsed > 45000) {
        box.replaceChildren(el('div', 'deploy-title', '배포 / Actions'), el('div', 'dim', '이 커밋으로 실행된 워크플로가 없어요. (Pages를 안 쓰는 레포일 수 있어요)'));
        return;
      }
      if (!runs.length) parts.push(el('div', 'dim', '워크플로 시작 기다리는 중…'));
      if (done) {
        const failed = runs.some((r) => !['success', 'skipped', 'cancelled'].includes(r.conclusion));
        const hasPages = runs.some((r) => /pages/i.test(r.name || ''));
        if (failed) parts.push(el('div', 'err', '✕ 실패한 워크플로가 있어요. 위 링크에서 로그를 확인해 주세요.'));
        else {
          parts.push(el('div', 'ok', '✓ 모두 완료'));
          if (hasPages) {
            const a = el('a', 'site-link', '사이트 열기 ↗');
            a.href = await site; a.target = '_blank'; a.rel = 'noopener';
            parts.push(a);
          }
        }
      } else if (elapsed > 300000) {
        parts.push(el('div', 'dim', '아직 진행 중이에요. 위 링크에서 이어서 확인해 주세요.'));
      }
      box.replaceChildren(...parts);
      if (done || elapsed > 300000) return;
      await sleep(runs.length ? 5000 : 7000);
    }
  }

  // ---------- 토큰 만료 알림 ----------
  const p2 = (n) => String(n).padStart(2, '0');
  function parseExp(h) {
    if (!h) return null;
    const m = h.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(UTC|Z|[+-]\d{2}:?\d{2})?$/);
    let d;
    if (m) {
      const tz = !m[3] || m[3] === 'UTC' || m[3] === 'Z' ? 'Z' : m[3].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
      d = new Date(`${m[1]}T${m[2]}${tz}`);
    } else d = new Date(h);
    return isNaN(d) ? null : d;
  }
  function renderExp() {
    const v = ls.get(KEY.exp);
    const banner = $('expBanner');
    const input = $('tokenExp');
    if (!v || !token) { banner.classList.add('hidden'); input.value = ''; return; }
    const d = new Date(v);
    input.value = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const days = Math.ceil((d - Date.now()) / 86400000);
    if (days > 7) { banner.classList.add('hidden'); return; }
    banner.replaceChildren(el('span', null, days <= 0
      ? '⛔ GitHub 토큰이 만료됐어요. '
      : `⚠ GitHub 토큰이 ${days}일 뒤(${d.toLocaleDateString('ko-KR')}) 만료돼요. `));
    const a = el('a', null, '새 토큰 만들기 ↗');
    a.href = 'https://github.com/settings/personal-access-tokens';
    a.target = '_blank'; a.rel = 'noopener';
    banner.append(a);
    banner.className = days <= 0 ? 'banner err' : 'banner';
  }
  $('tokenExp').addEventListener('change', () => {
    const v = $('tokenExp').value;
    if (v) { ls.set(KEY.exp, new Date(`${v}T23:59:59`).toISOString()); $('expSrc').textContent = '(직접 입력)'; }
    else ls.del(KEY.exp);
    renderExp();
  });

  // ---------- 푸시 기록 ----------
  function getHist() {
    try { return JSON.parse(ls.get(KEY.hist) || '[]'); } catch (e) { return []; }
  }
  function setHist(h) { ls.set(KEY.hist, JSON.stringify(h.slice(0, 50))); renderHist(); }
  function addHist(item) { setHist([item, ...getHist()]); }
  function markHistUndone(after) {
    const h = getHist();
    for (const x of h) if (x.after === after) x.undone = true;
    setHist(h);
  }
  function renderHist() {
    const list = $('histList');
    const h = getHist();
    list.replaceChildren();
    if (!h.length) { list.append(el('li', 'meta', '아직 기록이 없어요.')); return; }
    for (const x of h) {
      const li = el('li', x.undone ? 'undone' : '');
      const d = new Date(x.at);
      const top = el('div', 'hist-top');
      top.append(el('span', 'hist-time', `${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`));
      top.append(el('span', 'hist-repo', x.full));
      if (x.undone) top.append(el('span', 'tag', x.mode === 'pr' ? '삭제됨' : '되돌림'));
      li.append(top);
      li.append(el('div', 'meta', `${x.mode === 'pr' ? `새 브랜치 ${x.branch} → ${x.base} PR` : `@ ${x.branch}`} · 커밋 ${x.count}개`));
      const subj = el('ul', 'hist-subj');
      for (const t of x.subjects.slice(0, 3)) subj.append(el('li', null, t));
      if (x.subjects.length > 3) subj.append(el('li', 'meta', `외 ${x.subjects.length - 3}개`));
      li.append(subj);
      const links = el('div', 'hist-links');
      const mk = (text, href) => { const a = el('a', null, text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; links.append(a); };
      if (x.prUrl) mk('PR ↗', x.prUrl);
      mk(x.count > 1 ? '변경 비교 ↗' : '커밋 ↗', x.count > 1
        ? `https://github.com/${x.full}/compare/${x.before.slice(0, 12)}...${x.after.slice(0, 12)}`
        : `https://github.com/${x.full}/commit/${x.after}`);
      li.append(links);
      list.append(li);
    }
  }
  $('btnHistory').addEventListener('click', () => {
    const sec = $('secHistory');
    sec.classList.toggle('hidden');
    if (!sec.classList.contains('hidden')) { renderHist(); sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  $('btnHistClear').addEventListener('click', () => {
    if (confirm('푸시 기록을 모두 지울까요? (GitHub에는 영향 없어요)')) setHist([]);
  });

  // ---------- 설치 버튼 / SW ----------
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvt = e;
    $('btnInstall').classList.remove('hidden');
  });
  $('btnInstall').addEventListener('click', async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice;
    installEvt = null;
    $('btnInstall').classList.add('hidden');
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* 로컬 파일로 열면 실패해도 OK */ });
  }

  // ---------- 시작 ----------
  (async () => {
    renderLast();
    renderExp();
    await receiveShared();
    if (await checkUser()) await loadRepos();
    updatePushBtn();
  })();
})();
