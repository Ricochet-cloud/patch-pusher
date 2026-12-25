/* Patch Pusher — UI & GitHub API */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = { token: 'pp.token', repo: 'pp.repo', branch: 'pp.branch:', exp: 'pp.tokenExp', hist: 'pp.history', last: 'pp.last', pr: 'pp.prMode' };
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
    del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const p2 = (n) => String(n).padStart(2, '0');
  const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');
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
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const link = (cls, text, href) => {
    const a = el('a', cls, text);
    a.href = href; a.target = '_blank'; a.rel = 'noopener';
    return a;
  };
  const placeholder = (text) => { const o = el('option', null, text); o.value = ''; return o; };
  const vibrate = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ } };

  // ---------- 아이콘 (SVG, 선 굵기 통일) ----------
  const ICONS = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    pencil: '<path d="M4 20h4L18.5 9.5a2.12 2.12 0 0 0-3-3L5 17v3z"/><path d="M13.5 8.5l2 2"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    repo: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 20V8M7 13l5-5 5 5M5 4h14"/>',
    pr: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/><path d="M6 7v10M18 17V9a3 3 0 0 0-3-3h-4M13 3.5L10.5 6 13 8.5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
    clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>',
    shield: '<path d="M12 3l7 3v5c0 4.6-2.9 8.2-7 10-4.1-1.8-7-5.4-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    logout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
    wifiOff: '<path d="M2 8.5a15 15 0 0 1 4-2.4M10 5.1A15 15 0 0 1 22 8.5M5 12.5a10 10 0 0 1 5.5-2.4M15.5 10.6a10 10 0 0 1 3.5 1.9M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>',
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ic');
    svg.innerHTML = ICONS[name] || '';
    return svg;
  }
  for (const s of document.querySelectorAll('[data-icon]')) {
    const svg = icon(s.dataset.icon);
    if (s.className) svg.setAttribute('class', `ic ${s.className}`);
    s.replaceWith(svg);
  }

  // ---------- 토스트 ----------
  function toast(msg, kind = 'info', ms = 3500) {
    const t = el('div', `toast ${kind}`);
    t.append(icon(kind === 'err' ? 'alert' : kind === 'ok' ? 'check' : 'alert'), el('span', null, msg));
    $('toasts').append(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
  }

  // ---------- 하단 시트 확인창 ----------
  let sheetResolve = null;
  function sheetConfirm({ title, body, ok, danger = false }) {
    if (sheetResolve) sheetResolve(false);
    $('sheetTitle').textContent = title;
    $('sheetBody').replaceChildren(...(Array.isArray(body) ? body : [body]).filter(Boolean));
    $('sheetOk').textContent = ok;
    $('sheetOk').className = danger ? 'btn danger-fill' : 'btn primary';
    const wrap = $('sheet');
    wrap.classList.remove('hidden');
    requestAnimationFrame(() => wrap.classList.add('open'));
    setTimeout(() => $('sheetOk').focus(), 50);
    return new Promise((resolve) => { sheetResolve = resolve; });
  }
  function closeSheet(result) {
    const wrap = $('sheet');
    wrap.classList.remove('open');
    setTimeout(() => wrap.classList.add('hidden'), 200);
    if (sheetResolve) { const r = sheetResolve; sheetResolve = null; r(result); }
  }
  $('sheetOk').addEventListener('click', () => closeSheet(true));
  $('sheetCancel').addEventListener('click', () => closeSheet(false));
  $('sheetBackdrop').addEventListener('click', () => closeSheet(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetResolve) closeSheet(false); });
  const kv = (k, v) => { const r = el('div', 'kv'); r.append(el('span', 'k', k), el('span', 'v', v)); return r; };

  // 규칙 화면(rules.js)에서 같이 쓰는 도구 — GitHub 토큰은 넘기지 않음
  window.PP = { $, el, icon, link, placeholder, toast, sheetConfirm, kv, ls };

  let token = ls.get(KEY.token) || '';
  let patches = null;
  let patchSource = '';
  let patchBytes = null;
  let busy = false;
  let repoList = [];
  let targetOpen = false;

  // ---------- GitHub API ----------
  let lastHeaders = null;
  async function gh(path, { method = 'GET', body } = {}) {
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (body) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch('https://api.github.com' + path, {
        method, headers, cache: 'no-store', body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      const err = new Error('인터넷 연결이 끊겼어요');
      err.offline = true;
      throw err;
    }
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

  // ---------- 상단 패널(설정·기록) ----------
  function togglePanel(id, show) {
    const sec = $(id);
    const visible = show === undefined ? sec.classList.contains('hidden') : show;
    sec.classList.toggle('hidden', !visible);
    $(id === 'secSettings' ? 'btnSettings' : 'btnHistory').classList.toggle('active', visible);
    if (visible) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return visible;
  }

  async function checkUser() {
    if (!token) {
      $('userInfo').textContent = '토큰을 먼저 저장해 주세요.';
      togglePanel('secSettings', true);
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
      if (e.offline) { $('userInfo').textContent = '오프라인이에요 — 연결되면 다시 확인해요'; return true; }
      $('userInfo').textContent = e.message;
      togglePanel('secSettings', true);
      return false;
    }
  }

  $('btnSettings').addEventListener('click', () => togglePanel('secSettings'));
  $('btnSaveToken').addEventListener('click', async () => {
    const v = $('token').value.trim();
    if (!v) return;
    token = v;
    ls.set(KEY.token, v);
    ls.del(KEY.exp);
    $('expSrc').textContent = '';
    $('token').value = '';
    if (await checkUser()) {
      togglePanel('secSettings', false);
      toast('토큰을 저장했어요', 'ok');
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
    renderTarget();
    updateBar();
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
    sel.replaceChildren(placeholder('불러오는 중…'));
    renderTarget();
    try {
      let repos;
      try {
        repos = (await fetchAll('/user/repos?sort=pushed'))
          .filter((r) => !r.permissions || r.permissions.push)
          .map((r) => ({ full_name: r.full_name, default_branch: r.default_branch, pushed_at: r.pushed_at }));
        ls.set('pp.repoCache', JSON.stringify(repos));
      } catch (e) {
        const cached = JSON.parse(ls.get('pp.repoCache') || 'null');
        if (!e.offline || !cached) throw e;
        repos = cached;
        toast('오프라인이라 저장해 둔 레포 목록을 써요', 'info');
      }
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
      if (!repos.length) sel.replaceChildren(placeholder('쓸 수 있는 레포가 없어요'));
      await loadBranches();
      recommendRepo();
    } catch (e) {
      sel.replaceChildren(placeholder('불러오기 실패'));
      toast(e.message, 'err', 6000);
      renderTarget();
    }
  }

  async function loadBranches() {
    const full = $('repoSel').value;
    const sel = $('branchSel');
    const opt = $('repoSel').selectedOptions[0];
    if (!full || !opt || !opt.dataset.def) { sel.replaceChildren(); renderTarget(); updateBar(); return; }
    sel.replaceChildren(placeholder('불러오는 중…'));
    renderTarget();
    try {
      const def = opt.dataset.def;
      let names;
      try {
        names = (await fetchAll(`/repos/${full}/branches`)).map((b) => b.name);
        ls.set('pp.branchCache:' + full, JSON.stringify(names));
      } catch (e) {
        const cached = JSON.parse(ls.get('pp.branchCache:' + full) || 'null');
        if (!e.offline) throw e;
        names = cached || [def];
      }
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
      sel.replaceChildren(placeholder('불러오기 실패'));
      toast(e.message, 'err', 6000);
    }
    renderTarget();
    updateBar();
  }

  $('repoSel').addEventListener('change', () => {
    ls.set(KEY.repo, $('repoSel').value);
    loadBranches();
    if (lastRec) showRecommendation(lastRec);
  });
  $('branchSel').addEventListener('change', () => {
    ls.set(KEY.branch + $('repoSel').value, $('branchSel').value);
    renderTarget();
    updateBar();
  });
  $('btnReloadRepos').addEventListener('click', (e) => { e.preventDefault(); loadRepos(); });

  // ---------- 푸시할 곳: 접기/펼치기 ----------
  function targetReady() { return !!(token && $('repoSel').value && $('branchSel').value); }
  function renderTarget() {
    const hintWarn = $('repoHint').classList.contains('warn');
    const showForm = targetOpen || !targetReady() || hintWarn;
    $('targetForm').classList.toggle('hidden', !showForm);
    $('targetSummary').classList.toggle('hidden', showForm);
    $('btnTargetDone').classList.toggle('hidden', !targetReady());
    if (!showForm) {
      $('tsRepo').replaceChildren(el('span', null, $('repoSel').value));
      if ($('repoHint').classList.contains('ok')) {
        const okb = el('span', 'ok-badge');
        okb.append(icon('check'), el('span', null, '파일 일치'));
        $('tsRepo').append(okb);
      }
      const b = $('branchSel').value;
      $('tsBranch').textContent = $('prMode').checked
        ? `${b} ← 새 브랜치 ${$('newBranch').value} (PR)`
        : `@ ${b}`;
    }
  }
  $('btnTargetEdit').addEventListener('click', () => { targetOpen = true; renderTarget(); });
  $('btnTargetDone').addEventListener('click', (e) => { e.preventDefault(); targetOpen = false; renderTarget(); });

  // ---------- 새 브랜치 + PR 모드 ----------
  function autoBranchName() {
    const d = new Date();
    return `patch/${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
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
    ls.set(KEY.pr, on ? '1' : '0');
    renderTarget();
    updateBar();
  }
  $('prMode').checked = ls.get(KEY.pr) === '1';
  $('prMode').addEventListener('change', applyPrMode);
  $('newBranch').addEventListener('input', () => { renderTarget(); updateBar(); });
  $('btnNewName').addEventListener('click', (e) => { e.preventDefault(); $('newBranch').value = autoBranchName(); renderTarget(); });

  // ---------- 레포 자동 추천 ----------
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

  function setHint(cls, ...nodes) {
    const hint = $('repoHint');
    hint.className = cls ? `repo-hint ${cls}` : 'repo-hint hidden';
    hint.replaceChildren(...nodes);
    renderTarget();
  }

  async function recommendRepo() {
    const gen = ++recGen;
    lastRec = null;
    if (!patches || !repoList.length) { setHint(null); return; }
    const { need, fresh } = requiredPaths();
    if (!need.size) { setHint(null); return; }
    setHint('dim', el('span', null, '패치에 맞는 레포 찾는 중…'));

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
    const cur = $('repoSel').value;
    const curScore = scored.find((s) => s.full === cur);
    if (curScore && curScore.hit === curScore.total && curScore.clash === 0) {
      setHint('ok', icon('check'), el('span', null, `패치의 파일 ${curScore.total}개가 모두 이 레포에 있어요`));
    } else if (best && best.hit > 0 && best.full !== cur) {
      const b = el('button', 'chip', '이 레포로');
      b.addEventListener('click', async (e) => {
        e.preventDefault();
        $('repoSel').value = best.full;
        ls.set(KEY.repo, best.full);
        await loadBranches();
        showRecommendation(lastRec);
      });
      setHint('warn', icon('alert'), el('span', null, `추천: ${best.full} (파일 ${best.hit}/${best.total}개 일치)`), b);
    } else if (curScore) {
      setHint('warn', icon('alert'), el('span', null, `이 레포에는 패치 파일이 ${curScore.hit}/${curScore.total}개만 있어요 (최근 레포 ${checked}개 확인)`));
    } else {
      setHint('warn', icon('alert'), el('span', null, `최근 레포 ${checked}개 중에 패치 파일이 있는 레포를 못 찾았어요`));
    }
  }

  // ---------- 패치 불러오기 ----------
  function showPatchError(msg) {
    const box = $('patchError');
    box.replaceChildren();
    if (msg) box.append(icon('alert'), el('span', null, msg));
    box.classList.toggle('hidden', !msg);
  }

  function renderPicked() {
    const has = !!patches;
    $('pickEmpty').classList.toggle('hidden', has);
    $('picked').classList.toggle('hidden', !has);
    if (has) {
      const files = patches.reduce((n, p) => n + p.files.length, 0);
      $('pickedName').textContent = patchSource;
      $('pickedMeta').textContent = `커밋 ${patches.length}개 · 파일 ${files}개`;
    }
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
    hideResult();
    try {
      patches = PatchLib.parsePatchText(text);
      patchBytes = text;
      patchSource = parts.length === 1 ? parts[0].name : `${parts[0].name} 외 ${parts.length - 1}개`;
      targetOpen = false;
    } catch (e) {
      patches = null;
      showPatchError(e.message);
    }
    renderPicked();
    renderPreview();
    updateBar();
    recommendRepo();
  }

  function clearPatch() {
    patches = null;
    patchBytes = null;
    patchSource = '';
    showPatchError('');
    renderPicked();
    renderPreview();
    updateBar();
    recommendRepo();
  }

  $('fileInput').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    const parts = await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    e.target.value = '';
    loadParts(parts);
  });
  $('btnRepick').addEventListener('click', () => $('fileInput').click());
  $('btnClearPatch').addEventListener('click', clearPatch);
  $('btnPaste').addEventListener('click', () => {
    const t = $('pasteText').value;
    if (!t.trim()) return;
    loadParts([{ name: '붙여넣은 패치', bytes: new TextEncoder().encode(t) }]);
    $('pasteBox').open = false;
    $('pasteText').value = '';
  });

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
  const TYPE = {
    add: ['A', '추가'], delete: ['D', '삭제'], modify: ['M', '수정'], rename: ['R', '이름 변경'], copy: ['C', '복사'],
  };

  function pathNode(path) {
    const span = el('span', 'path');
    const i = path.lastIndexOf('/');
    if (i >= 0) span.append(el('span', 'dir', path.slice(0, i + 1)));
    span.append(el('span', 'base', path.slice(i + 1)));
    return span;
  }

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
    if (!f.hunks.length) pre.append(el('span', 'hunk', f.binaryPatch ? '바이너리 파일 — 미리보기 없음' : '내용 변경 없음'));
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
      const titleWrap = el('div', 'patch-title');
      const title = el('strong', null, p.plain ? '(일반 diff — 위에서 메시지 입력)' : p.subject);
      titleWrap.append(title);
      if (p.author) {
        const when = p.author.date ? new Date(p.author.date).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '';
        titleWrap.append(el('div', 'meta', `${p.author.name} · ${when}`));
      }
      head.append(titleWrap);
      card.append(head);
      if (!p.plain) {
        const editBtn = el('button', 'icon-btn small edit-btn');
        editBtn.append(icon('pencil'));
        editBtn.setAttribute('aria-label', '커밋 메시지 수정');
        head.append(editBtn);
        const editWrap = el('div', 'msg-edit hidden');
        const editor = el('textarea', 'msg-editor');
        editor.rows = Math.min(10, Math.max(3, p.message.split('\n').length + 1));
        editor.spellcheck = false;
        if (p.original === undefined) p.original = p.message;
        editor.value = p.message.replace(/\n+$/, '');
        const reset = el('button', 'chip ghost hidden', '원래대로');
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
          const open = editWrap.classList.toggle('hidden') === false;
          editBtn.classList.toggle('active', open);
          if (open) editor.focus();
        });
        reset.addEventListener('click', () => { editor.value = p.original.replace(/\n+$/, ''); sync(); });
        editWrap.append(editor, reset);
        card.append(editWrap);
        sync();
      }
      const ul = el('ul', 'files');
      for (const f of p.files) {
        files++; adds += f.adds; dels += f.dels;
        const li = el('li');
        const det = el('details');
        const sum = el('summary');
        const [letter, label] = TYPE[f.type];
        const badge = el('span', `fbadge t-${f.type}`, letter);
        badge.title = label;
        sum.append(badge);
        const names = el('span', 'names');
        names.append(pathNode(f.newPath || f.oldPath));
        if ((f.type === 'rename' || f.type === 'copy') && f.oldPath !== f.newPath) names.append(el('span', 'from', `← ${f.oldPath}`));
        sum.append(names);
        const st = el('span', 'stat');
        const modeChanged = f.oldMode && f.newMode && f.oldMode !== f.newMode;
        if (modeChanged) st.append(el('span', 'tag', f.newMode === '100755' ? '+x' : '권한'));
        if (f.binary) st.append(el('span', 'warn', '내용 없음'));
        else if (f.binaryPatch) st.append(el('span', 'tag', `BIN ${fmtSize(f.binaryPatch.forward)}`));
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
      if (!p.files.length) ul.append(el('li', 'meta empty', '변경 없는 커밋'));
      card.append(ul);
      box.append(card);
    });
    const bin = patches.some((p) => p.files.some((f) => f.binary));
    const sum = $('summary');
    sum.replaceChildren(
      el('span', null, `커밋 ${patches.length}개 · 파일 ${files}개 `),
      el('span', 'plus', `+${adds}`), el('span', null, ' '), el('span', 'minus', `−${dels}`),
    );
    if (bin) sum.append(el('div', 'warn', '⚠ 바이너리 내용이 빠진 파일이 있어요 (git diff --binary로 다시 만들어 주세요)'));
  }

  // ---------- 클립보드 · 아이폰 단축어 링크 ----------
  const looksLikePatch = (t) => /^diff --git |^From [0-9a-f]{40} |^--- \S|^Subject: /m.test(t);
  $('btnClip').addEventListener('click', async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t || !t.trim()) { toast('클립보드가 비어 있어요', 'info'); return; }
      if (!looksLikePatch(t)) { toast('클립보드 내용이 패치가 아닌 것 같아요', 'err'); return; }
      loadParts([{ name: '클립보드에서 붙여넣은 패치', bytes: new TextEncoder().encode(t) }]);
    } catch (e) {
      $('pasteBox').open = true;
      $('pasteText').focus();
      toast('클립보드를 바로 읽을 수 없어요 — 아래 칸을 길게 눌러 붙여넣어 주세요', 'info', 5000);
    }
  });

  function receiveHash() {
    const h = location.hash;
    if (!h.startsWith('#patch=')) return;
    history.replaceState(null, '', location.pathname + location.search);
    try {
      let b = decodeURIComponent(h.slice(7)).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
      while (b.length % 4) b += '=';
      const bytes = PatchLib.b64ToBytes(b);
      if (!bytes.length) throw new Error('비어 있음');
      loadParts([{ name: '단축어로 받은 패치', bytes }]);
    } catch (e) {
      showPatchError('링크에 담긴 패치를 읽지 못했어요. 단축어의 Base64 인코딩 줄 바꿈 옵션이 "없음"인지 확인해 주세요.');
    }
  }

  window.addEventListener('hashchange', receiveHash); // 이미 열린 탭에 단축어 링크가 또 들어온 경우

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) $('iosHint').classList.remove('hidden');
  const shareUrl = location.origin + location.pathname + '#patch=';
  $('guideUrl').textContent = shareUrl;
  $('btnCopyUrl').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(shareUrl); toast('주소를 복사했어요', 'ok'); }
    catch (e) { toast('복사하지 못했어요. 길게 눌러서 복사해 주세요', 'err'); }
  });
  $('btnIosGuide').addEventListener('click', () => {
    togglePanel('secSettings', true);
    $('iosGuide').open = true;
    setTimeout(() => $('iosGuide').scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  });

  // ---------- 하단 고정 바 ----------
  function stats() {
    let adds = 0, dels = 0, files = 0;
    for (const p of patches || []) for (const f of p.files) { adds += f.adds; dels += f.dels; files++; }
    return { adds, dels, files };
  }
  function updateBar() {
    const pr = $('prMode').checked;
    const full = $('repoSel').value;
    const branch = $('branchSel').value;
    const hasBin = patches && patches.some((p) => p.files.some((f) => f.binary));
    let reason = null;
    if (!token) reason = 'GitHub 토큰이 필요해요';
    else if (!patches) reason = '패치를 선택해 주세요';
    else if (!full || !branch) reason = '레포와 브랜치를 골라 주세요';
    else if (hasBin) reason = '바이너리 내용이 빠진 패치예요';
    const ok = !busy && !reason;
    $('btnPush').disabled = !ok;
    $('btnPushLabel').textContent = busy ? '올리는 중…' : !navigator.onLine ? '대기열에 넣기' : pr ? 'PR 만들기' : '푸시';
    $('btnPush').classList.toggle('busy', busy);
    if (reason) {
      $('barTitle').textContent = reason;
      $('barSub').textContent = full ? `${full.split('/')[1]}${branch ? ' @ ' + branch : ''}` : '';
    } else {
      const s = stats();
      $('barTitle').textContent = pr ? `${full.split('/')[1]} ← ${$('newBranch').value}` : `${full.split('/')[1]} @ ${branch}`;
      $('barSub').textContent = (navigator.onLine ? '' : '오프라인 · ') + `커밋 ${patches.length}개 · +${s.adds} −${s.dels}`;
    }
  }

  // ---------- 진행 단계 + 결과 카드 ----------
  let resultFor = null;
  function hideResult() { $('secResult').classList.add('hidden'); stopDeploy(); resultFor = null; renderLast(); }
  function progStart(labels) {
    const ol = $('steps');
    ol.replaceChildren(...labels.map((t, i) => {
      const li = el('li', i === 0 ? 'active' : '');
      li.append(el('span', 'dot-n', String(i + 1)), el('span', 'lbl', t));
      return li;
    }));
    ol.classList.remove('hidden');
    $('stepDetail').textContent = '';
    $('stepDetail').classList.remove('hidden');
    $('resultBody').replaceChildren();
    $('secResult').classList.remove('hidden');
    $('secResult').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function progStep(i, detail) {
    [...$('steps').children].forEach((li, k) => {
      li.className = k < i ? 'done' : k === i ? 'active' : '';
      const n = li.querySelector('.dot-n');
      n.replaceChildren(k < i ? icon('check') : document.createTextNode(String(k + 1)));
    });
    if (detail !== undefined) $('stepDetail').textContent = detail;
  }
  function progDetail(t) { $('stepDetail').textContent = t; }
  function progFinish(failed) {
    const lis = [...$('steps').children];
    if (failed) {
      const cur = lis.find((li) => li.classList.contains('active'));
      if (cur) { cur.className = 'failed'; cur.querySelector('.dot-n').replaceChildren(icon('x')); }
    } else progStep(lis.length);
    $('stepDetail').classList.add('hidden');
  }
  function resultHead(kind, title, sub) {
    const box = el('div', `result-head ${kind}`);
    const ic = el('span', 'result-icon');
    ic.append(icon(kind === 'ok' ? 'check' : kind === 'undo' ? 'undo' : kind === 'queue' ? 'clock' : 'alert'));
    const txt = el('div', 'result-text');
    txt.append(el('div', 'result-title', title));
    if (sub) txt.append(el('div', 'result-sub', sub));
    box.append(ic, txt);
    return box;
  }
  function showResultOnly(nodes) {
    $('steps').classList.add('hidden');
    $('stepDetail').classList.add('hidden');
    $('resultBody').replaceChildren(...nodes);
    $('secResult').classList.remove('hidden');
    $('secResult').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---------- 푸시 ----------
  // 버튼 → 확인 시트 → (온라인) 바로 실행 / (오프라인) 대기열
  async function push() {
    if (busy || !patches) return;
    const full = $('repoSel').value;
    const branch = $('branchSel').value;
    const plainMsg = $('commitMsg').value.trim();
    if (patches.some((p) => p.plain) && !plainMsg) {
      $('commitMsg').focus();
      toast('일반 diff는 커밋 메시지를 입력해야 해요', 'err');
      return;
    }
    const prMode = $('prMode').checked;
    const newBranch = $('newBranch').value.trim();
    if (prMode) {
      const bad = branchNameError(newBranch);
      if (bad) { targetOpen = true; renderTarget(); $('newBranch').focus(); toast(bad, 'err'); return; }
    }
    const job = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(),
      full, branch, prMode, newBranch, plainMsg, source: patchSource,
      bytes: bytesToB64(patchBytes), messages: patches.map((p) => (p.plain ? null : p.message)),
      subjects: patches.map((p) => (p.plain ? plainMsg : p.subject)), status: 'waiting',
    };

    const offline = !navigator.onLine;
    const s = stats();
    const list = el('ol', 'sheet-commits');
    for (const t of job.subjects) list.append(el('li', null, t));
    const ok = await sheetConfirm({
      title: offline ? '인터넷이 끊겨 있어요' : prMode ? 'PR을 만들까요?' : `${branch}에 푸시할까요?`,
      body: [
        kv('레포', full),
        prMode ? kv('브랜치', `${branch} ← 새 브랜치 ${newBranch}`) : kv('브랜치', branch),
        kv('변경', `커밋 ${patches.length}개 · 파일 ${s.files}개 · +${s.adds} −${s.dels}`),
        list,
        el('p', 'sheet-note', offline
          ? '대기열에 넣어 두면 인터넷이 다시 연결되는 순간 자동으로 올려요. (앱이 열려 있을 때, 아니면 다음에 열 때)'
          : prMode ? `기준 브랜치(${branch})는 그대로 두고, 새 브랜치에 올려서 PR을 열어요.` : '패치가 하나라도 안 맞으면 아무것도 바뀌지 않아요.'),
      ],
      ok: offline ? '대기열에 넣기' : prMode ? 'PR 만들기' : '푸시',
    });
    if (!ok) return;
    if (offline) { enqueue(job); return; }
    await runPush(job, false);
  }

  function clearLoadedPatch() {
    patches = null;
    patchBytes = null;
    patchSource = '';
    renderPicked();
    renderPreview();
    recommendRepo();
  }

  // job 실행: 'ok' | 'offline' | 'failed'
  async function runPush(job, fromQueue) {
    const { full, branch, prMode, newBranch, plainMsg } = job;
    let jobPatches;
    try {
      jobPatches = PatchLib.parsePatchText(PatchLib.b64ToBytes(job.bytes));
      jobPatches.forEach((p, i) => {
        if (!p.plain && job.messages[i]) { p.message = job.messages[i]; p.subject = job.messages[i].split('\n')[0].trim() || p.subject; }
      });
    } catch (e) {
      toast('저장된 패치를 읽지 못했어요: ' + e.message, 'err');
      return 'failed';
    }

    busy = true;
    updateBar();
    stopDeploy();
    showPatchError('');
    const labels = ['확인', '적용', '커밋', prMode ? 'PR' : '푸시'];
    progStart(labels);
    if (fromQueue) progDetail('대기열에서 꺼내 올리는 중…');
    try {
      progStep(0, fromQueue ? `대기열: ${full} 확인 중…` : '브랜치와 파일 목록 확인 중…');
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
        getBytes: async (sha, path) => {
          progDetail(`읽는 중: ${path}`);
          const b = await gh(`/repos/${full}/git/blobs/${sha}`);
          return b.encoding === 'base64' ? PatchLib.b64ToBytes(b.content) : new TextEncoder().encode(b.content);
        },
      };

      progStep(1, '패치가 깔끔하게 들어가는지 확인 중…');
      const results = await PatchLib.buildSeries(jobPatches, repo, { message: plainMsg });

      progStep(2, '커밋 만드는 중…');
      let parent = baseSha, parentTree = baseCommit.tree.sha;
      const made = [];
      for (const [k, r] of results.entries()) {
        progDetail(`커밋 ${k + 1}/${results.length}: ${r.subject}`);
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
      }

      progStep(3, prMode ? '새 브랜치 만들고 PR 여는 중…' : '브랜치 업데이트 중…');
      let prUrl = null, prNumber = null, prError = null;
      if (prMode) {
        try {
          await gh(`/repos/${full}/git/refs`, { method: 'POST', body: { ref: `refs/heads/${newBranch}`, sha: parent } });
        } catch (e) {
          if (e.status === 422) throw new Error(`브랜치 ${newBranch} 를 만들 수 없어요 (이미 있거나 이름이 잘못됐어요).`);
          throw e;
        }
        const title = made.length === 1 ? made[0].subject : `${made[0].subject} 외 ${made.length - 1}개`;
        const prBody = made.map((m) => `- ${m.subject}`).join('\n') + '\n\n_Patch Pusher로 올림_';
        try {
          const pr = await gh(`/repos/${full}/pulls`, { method: 'POST', body: { title, head: newBranch, base: branch, body: prBody } });
          prUrl = pr.html_url;
          prNumber = pr.number;
        } catch (e) {
          prError = e.status === 403 ? '토큰에 Pull requests 쓰기 권한이 필요해요' : e.message;
        }
      } else {
        try {
          await gh(`/repos/${full}/git/refs/heads/${encPath(branch)}`, { method: 'PATCH', body: { sha: parent, force: false } });
        } catch (e) {
          if (e.status === 422) throw new Error('그 사이에 브랜치가 바뀌었어요. 다시 푸시해 주세요. (덮어쓰지 않았어요)');
          throw e;
        }
      }
      progFinish(false);
      vibrate([25, 50, 25]);

      const record = {
        full, branch: prMode ? newBranch : branch, base: branch, mode: prMode ? 'pr' : 'direct', prUrl,
        before: baseSha, after: parent, count: made.length,
        subject: made.length ? made[made.length - 1].subject : '', at: Date.now(),
      };
      resultFor = parent;
      saveLast(record);
      addHist({ ...record, subjects: made.map((m) => m.subject), shas: made.map((m) => m.sha) });

      const body = [resultHead('ok',
        (fromQueue ? '대기열 → ' : '') + (prMode ? (prUrl ? `PR #${prNumber}을 만들었어요` : '새 브랜치에 올렸어요') : '푸시 완료'),
        prMode ? `${full} · ${newBranch} → ${branch}` : `${full} @ ${branch}`)];
      if (prUrl) {
        const a = link('btn primary wide', '', prUrl);
        a.append(icon('pr'), el('span', null, `PR #${prNumber} 열기`));
        body.push(a);
      } else if (prError) {
        const w = el('div', 'notice warn');
        w.append(icon('alert'), el('span', null, `PR은 자동으로 못 만들었어요 (${prError}). `),
          link(null, '여기서 직접 만들기', `https://github.com/${full}/compare/${encPath(branch)}...${encPath(newBranch)}?expand=1`));
        body.push(w);
      }
      const cl = el('ul', 'commit-list');
      for (const m of made) {
        const li = el('li');
        const a = link(null, '', `https://github.com/${full}/commit/${m.sha}`);
        a.append(el('code', null, m.sha.slice(0, 7)), el('span', null, m.subject));
        li.append(a);
        cl.append(li);
      }
      body.push(cl);
      const undoBtn = el('button', 'btn danger small');
      undoBtn.append(icon(prMode ? 'trash' : 'undo'), el('span', null, prMode ? '브랜치 삭제' : '되돌리기'));
      undoBtn.addEventListener('click', () => doUndo());
      const actions = el('div', 'result-actions');
      actions.append(undoBtn);
      body.push(actions);
      $('resultBody').replaceChildren(...body);

      if (!fromQueue) clearLoadedPatch();
      if (prMode && !fromQueue) $('newBranch').value = autoBranchName();
      renderTarget();
      toast((fromQueue ? '대기열 → ' : '') + (prMode ? 'PR을 만들었어요' : '푸시 완료!'), 'ok');
      watchDeploy(full, parent);
      return 'ok';
    } catch (e) {
      progFinish(true);
      if (e.offline) {
        if (!fromQueue) {
          enqueue(job, true);
          $('resultBody').replaceChildren(resultHead('queue', '연결이 끊겨서 대기열에 넣었어요', '인터넷이 다시 연결되면 자동으로 올려요. 브랜치는 아직 그대로예요.'));
        } else {
          $('resultBody').replaceChildren(resultHead('queue', '아직 연결이 불안정해요', '대기열에 그대로 있어요. 연결되면 다시 시도해요.'));
        }
        return 'offline';
      }
      vibrate(150);
      const nb = [resultHead('err', (fromQueue ? '대기열 → ' : '') + '푸시하지 못했어요', prMode ? '기존 브랜치는 그대로예요.' : '브랜치는 그대로예요 (아무것도 바뀌지 않았어요).')];
      if (e.conflict) nb.push(conflictView(e.conflict, job));
      else nb.push(el('div', 'notice err-text', e.message));
      $('resultBody').replaceChildren(...nb);
      job.error = e.message;
      return 'failed';
    } finally {
      busy = false;
      updateBar();
    }
  }

  // ---------- 충돌 도움말 ----------
  function conflictView(c, job) {
    const box = el('div', 'conflict');
    const head = el('div', 'cf-head');
    head.append(icon('file'), el('span', 'cf-file', c.file), el('code', null, c.header));
    box.append(head);

    const found = c.similarity >= 0.34;
    const diffIdx = new Set();
    c.expected.forEach((line, k) => { if (c.actual[k] !== line) diffIdx.add(k); });
    box.append(el('p', 'cf-note', found
      ? `패치는 ${c.expectedStart}번째 줄 근처가 왼쪽처럼 생겼다고 알고 있는데, 지금 레포의 비슷한 자리(${c.actualStart}번째 줄)는 오른쪽처럼 바뀌어 있어요. 다른 줄은 노랗게 표시했어요.`
      : '레포에서 비슷한 부분을 찾지 못했어요. 그 사이 파일이 크게 바뀌었거나, 다른 브랜치·레포일 수 있어요.'));

    const col = (title, startNo, lines, side) => {
      const wrap = el('div', `cf-col ${side}`);
      wrap.append(el('div', 'cf-title', title));
      const pre = el('pre', 'cf-pre');
      const add = (no, text, cls) => {
        const row = el('span', `cf-line ${cls || ''}`);
        row.append(el('i', null, no == null ? '' : String(no)), document.createTextNode(text === '' ? ' ' : text));
        pre.append(row);
      };
      if (side === 'theirs') c.before.forEach((t, k) => add(startNo - c.before.length + k, t, 'dim'));
      lines.forEach((t, k) => add(startNo + k, t, diffIdx.has(k) ? 'diff' : ''));
      if (side === 'theirs') c.after.forEach((t, k) => add(startNo + lines.length + k, t, 'dim'));
      wrap.append(pre);
      return wrap;
    };
    const grid = el('div', 'cf-grid');
    grid.append(col('패치가 기대한 내용', c.expectedStart, c.expected, 'ours'));
    if (found) grid.append(col('지금 레포 내용', c.actualStart, c.actual, 'theirs'));
    box.append(grid);

    const want = el('details', 'cf-want');
    want.append(el('summary', null, '패치가 바꾸려던 내용 보기'));
    const pre = el('pre', 'diff');
    for (const l of c.hunk) pre.append(el('span', l.t === '+' ? 'add' : l.t === '-' ? 'del' : 'ctx', l.t + l.s + '\n'));
    want.append(pre);
    box.append(want);

    const tips = el('ul', 'cf-tips');
    tips.append(
      el('li', null, '레포 최신 상태를 기준으로 패치를 다시 만들어 달라고 하면 가장 확실해요.'),
      el('li', null, '패치를 만들 때 쓴 브랜치가 따로 있었다면 그 브랜치를 골라서 다시 시도해 보세요.'),
    );
    box.append(tips);

    const copy = el('button', 'btn small');
    copy.append(icon('copy'), el('span', null, '충돌 보고서 복사'));
    copy.addEventListener('click', async () => {
      const lines = [
        'Patch Pusher 충돌 보고',
        `레포: ${job.full} @ ${job.branch}`,
        `파일: ${c.file}`,
        `hunk: ${c.header}`,
        '',
        `[패치가 기대한 내용 — ${c.expectedStart}번째 줄부터]`,
        ...c.expected,
        '',
        found ? `[지금 레포 내용 — ${c.actualStart}번째 줄부터]` : '[지금 레포에서 비슷한 부분을 찾지 못함]',
        ...(found ? [...c.before.map((t) => '  ' + t), ...c.actual, ...c.after.map((t) => '  ' + t)] : []),
        '',
        '레포 최신 상태에 맞게 패치를 다시 만들어 주세요.',
      ];
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
        toast('복사했어요 — Claude에게 붙여넣으면 맞는 패치를 다시 만들어 줄 수 있어요', 'ok', 5000);
      } catch (err) {
        toast('복사하지 못했어요. 화면을 캡처해서 보내 주세요', 'err');
      }
    });
    const act = el('div', 'result-actions');
    act.append(copy);
    box.append(act);
    return box;
  }

  // ---------- 오프라인 대기열 ----------
  const QKEY = 'pp.queue';
  function getQueue() {
    try { return JSON.parse(ls.get(QKEY) || '[]'); } catch (e) { return []; }
  }
  function setQueue(q) {
    try { localStorage.setItem(QKEY, JSON.stringify(q)); }
    catch (e) { toast('대기열을 저장할 공간이 부족해요 (패치가 너무 커요)', 'err'); return false; }
    renderQueue();
    return true;
  }
  function enqueue(job, silentResult) {
    const q = getQueue();
    q.push({ ...job, status: 'waiting', error: null });
    if (!setQueue(q)) return;
    clearLoadedPatch();
    updateBar();
    vibrate(30);
    toast('대기열에 넣었어요 — 연결되면 자동으로 올려요', 'ok', 4000);
    if (!silentResult) {
      hideResult();
      $('secQueue').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  function renderQueue() {
    const q = getQueue();
    const sec = $('secQueue');
    sec.classList.toggle('hidden', !q.length);
    if (!q.length) return;
    const online = navigator.onLine;
    $('queueTitle').textContent = `대기 중인 푸시 ${q.length}개`;
    $('queueState').textContent = online ? '온라인' : '오프라인';
    $('queueState').className = `pill ${online ? 'on' : 'off'}`;
    $('queueSub').textContent = online
      ? (q.some((j) => j.status === 'waiting') ? '연결돼 있어요. 곧 올리거나, 아래 버튼으로 바로 올릴 수 있어요.' : '실패한 항목만 남았어요. 확인 후 다시 시도하거나 지워 주세요.')
      : '인터넷이 연결되면 자동으로 올려요. (앱이 열려 있을 때, 아니면 다음에 열 때)';
    $('btnQueueRun').classList.toggle('hidden', !online || !q.length);
    const list = $('queueList');
    list.replaceChildren();
    for (const j of q) {
      const li = el('li', j.status === 'failed' ? 'failed' : '');
      const top = el('div', 'q-top');
      const ic = el('span', `hist-ic ${j.prMode ? 'pr' : 'direct'}`);
      ic.append(icon(j.prMode ? 'pr' : 'upload'));
      const d = new Date(j.at);
      top.append(ic, el('span', 'hist-repo', j.full), el('span', 'hist-time', `${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`));
      const del = el('button', 'icon-btn small');
      del.setAttribute('aria-label', '대기열에서 빼기');
      del.append(icon('x'));
      del.addEventListener('click', async () => {
        const ok = await sheetConfirm({ title: '대기열에서 뺄까요?', body: [kv('레포', j.full), el('p', 'sheet-note', '이 푸시는 올라가지 않아요. 패치 파일은 원래 있던 곳에 그대로 있어요.')], ok: '빼기', danger: true });
        if (ok) { setQueue(getQueue().filter((x) => x.id !== j.id)); toast('대기열에서 뺐어요', 'ok'); }
      });
      top.append(del);
      li.append(top);
      li.append(el('div', 'meta', `${j.prMode ? `${j.branch} ← ${j.newBranch} (PR)` : `@ ${j.branch}`} · 커밋 ${j.subjects.length}개 · ${j.source || ''}`));
      const subj = el('ul', 'hist-subj');
      for (const t of j.subjects.slice(0, 2)) subj.append(el('li', null, t));
      if (j.subjects.length > 2) subj.append(el('li', 'meta', `외 ${j.subjects.length - 2}개`));
      li.append(subj);
      if (j.status === 'failed') {
        const f = el('div', 'q-fail');
        f.append(icon('alert'), el('span', null, j.error || '실패'));
        const retry = el('button', 'chip', '다시 시도');
        retry.addEventListener('click', () => {
          setQueue(getQueue().map((x) => (x.id === j.id ? { ...x, status: 'waiting', error: null } : x)));
          processQueue();
        });
        f.append(retry);
        li.append(f);
      }
      list.append(li);
    }
  }
  let queueRunning = false;
  async function processQueue() {
    if (queueRunning || busy || !token || !navigator.onLine) return;
    queueRunning = true;
    try {
      for (;;) {
        const job = getQueue().find((j) => j.status === 'waiting');
        if (!job) break;
        const r = await runPush(job, true);
        if (r === 'ok') setQueue(getQueue().filter((x) => x.id !== job.id));
        else if (r === 'offline') break;
        else setQueue(getQueue().map((x) => (x.id === job.id ? { ...x, status: 'failed', error: job.error || '실패' } : x)));
      }
    } finally {
      queueRunning = false;
      renderQueue();
    }
  }
  $('btnQueueRun').addEventListener('click', () => processQueue());
  window.addEventListener('online', () => {
    renderQueue();
    if (getQueue().some((j) => j.status === 'waiting')) {
      toast('다시 연결됐어요 — 대기열을 올릴게요', 'info');
      setTimeout(processQueue, 800);
    }
  });
  window.addEventListener('offline', () => { renderQueue(); updateBar(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') processQueue(); });

  $('btnPush').addEventListener('click', push);

  // ---------- 최근 푸시 / 되돌리기 ----------
  const LAST_TTL = 24 * 60 * 60 * 1000;
  function getLast() {
    try { return JSON.parse(ls.get(KEY.last) || 'null'); } catch (e) { return null; }
  }
  function saveLast(v) { ls.set(KEY.last, JSON.stringify(v)); renderLast(); }

  function renderLast() {
    const last = getLast();
    const sec = $('secLast');
    if (!last || last.undone || last.dismissed || Date.now() - last.at > LAST_TTL || last.after === resultFor) {
      sec.classList.add('hidden');
      return;
    }
    const when = new Date(last.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const where = last.mode === 'pr' ? `${last.full} ← ${last.branch} (PR)` : `${last.full} @ ${last.branch}`;
    $('lastInfo').textContent = `${where} · 커밋 ${last.count}개 · ${when}\n${last.subject}`;
    $('btnUndoLabel').textContent = last.mode === 'pr' ? '브랜치 삭제' : '되돌리기';
    sec.classList.remove('hidden');
  }

  $('btnLastClose').addEventListener('click', () => {
    const last = getLast();
    if (last) saveLast({ ...last, dismissed: true });
  });
  $('btnUndo').addEventListener('click', () => doUndo());

  async function doUndo() {
    const last = getLast();
    if (!last || busy || last.undone) return;
    const isPr = last.mode === 'pr';
    const ok = await sheetConfirm({
      title: isPr ? '새 브랜치를 삭제할까요?' : '푸시를 되돌릴까요?',
      body: isPr
        ? [kv('레포', last.full), kv('대상', last.branch),
          el('p', 'sheet-note', `열려 있는 PR은 자동으로 닫혀요. ${last.base} 브랜치는 원래부터 그대로예요.`)]
        : [kv('레포', last.full), kv('브랜치', last.branch), kv('되돌릴 위치', `${last.before.slice(0, 7)} (푸시 전)`),
          el('p', 'sheet-note', `방금 올린 커밋 ${last.count}개가 브랜치에서 빠져요. 그 사이 다른 커밋이 올라왔으면 되돌리지 않아요.`)],
      ok: isPr ? '브랜치 삭제' : '되돌리기',
      danger: true,
    });
    if (!ok) return;
    busy = true;
    updateBar();
    $('btnUndo').disabled = true;
    stopDeploy();
    try {
      const ref = await gh(`/repos/${last.full}/git/ref/heads/${encPath(last.branch)}`);
      if (ref.object.sha !== last.after) {
        throw new Error('그 사이에 브랜치에 다른 커밋이 올라와서 되돌리지 않았어요. (덮어쓰면 그 커밋이 사라져요)');
      }
      if (isPr) {
        await gh(`/repos/${last.full}/git/refs/heads/${encPath(last.branch)}`, { method: 'DELETE' });
      } else {
        try {
          await gh(`/repos/${last.full}/git/refs/heads/${encPath(last.branch)}`, { method: 'PATCH', body: { sha: last.before, force: true } });
        } catch (e) {
          if (e.status === 422 || e.status === 403) throw new Error(`${e.message}\n브랜치 보호 규칙이 강제 이동을 막고 있을 수 있어요.`);
          throw e;
        }
      }
      saveLast({ ...last, undone: true });
      markHistUndone(last.after);
      vibrate(40);
      toast(isPr ? '브랜치를 삭제했어요' : '되돌렸어요', 'ok');
      resultFor = null;
      showResultOnly([resultHead('undo',
        isPr ? '새 브랜치를 삭제했어요' : '푸시를 되돌렸어요',
        isPr ? `${last.full} · ${last.branch}` : `${last.full} @ ${last.branch} → ${last.before.slice(0, 7)}`)]);
      if (!isPr) watchDeploy(last.full, last.before);
    } catch (e) {
      toast(e.message, 'err', 7000);
    } finally {
      busy = false;
      $('btnUndo').disabled = false;
      updateBar();
    }
  }

  // ---------- 배포(Actions) 상태 ----------
  let deployGen = 0;
  function stopDeploy() { deployGen++; $('deploy').classList.add('hidden'); }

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
    const title = () => { const d = el('div', 'deploy-title', '배포 / Actions '); d.append(qBtn('actions')); return d; };
    box.classList.remove('hidden');
    box.replaceChildren(title(), el('div', 'dim', '워크플로 확인 중…'));
    const start = Date.now();
    const site = siteUrl(full);
    while (gen === deployGen) {
      let runs;
      try {
        runs = (await ghRead(`/repos/${full}/actions/runs?head_sha=${sha}&per_page=10`)).workflow_runs || [];
      } catch (e) {
        if (gen !== deployGen) return;
        box.replaceChildren(title(), el('div', 'dim', '상태를 볼 수 없어요. 비공개 레포면 토큰에 Actions: Read-only 권한을 추가해 주세요.'));
        return;
      }
      if (gen !== deployGen) return;
      const list = el('ul', 'runs');
      for (const r of runs) {
        const [label, cls] = RUN_STATE(r);
        const li = el('li', cls);
        li.append(el('span', `dot ${cls}`), link(null, r.name || r.display_title || 'workflow', r.html_url), el('span', 'run-state', label));
        list.append(li);
      }
      const parts = [title(), list];
      const done = runs.length && runs.every((r) => r.status === 'completed');
      const elapsed = Date.now() - start;

      if (!runs.length && elapsed > 45000) {
        box.replaceChildren(title(), el('div', 'dim', '이 커밋으로 실행된 워크플로가 없어요. (Pages를 안 쓰는 레포일 수 있어요)'));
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
            const a = link('btn primary wide site-link', '', await site);
            a.append(icon('external'), el('span', null, '사이트 열기'));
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
    banner.replaceChildren(icon('alert'), el('span', null, days <= 0
      ? 'GitHub 토큰이 만료됐어요.'
      : `GitHub 토큰이 ${days}일 뒤(${d.toLocaleDateString('ko-KR')}) 만료돼요.`),
    link(null, '새 토큰 만들기', 'https://github.com/settings/personal-access-tokens'));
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
    if (!h.length) { list.append(el('li', 'meta empty', '아직 기록이 없어요.')); return; }
    for (const x of h) {
      const li = el('li', x.undone ? 'undone' : '');
      const d = new Date(x.at);
      const top = el('div', 'hist-top');
      const ic = el('span', `hist-ic ${x.mode === 'pr' ? 'pr' : 'direct'}`);
      ic.append(icon(x.mode === 'pr' ? 'pr' : 'upload'));
      top.append(ic, el('span', 'hist-repo', x.full));
      if (x.undone) top.append(el('span', 'tag', x.mode === 'pr' ? '삭제됨' : '되돌림'));
      top.append(el('span', 'hist-time', `${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`));
      li.append(top);
      li.append(el('div', 'meta', `${x.mode === 'pr' ? `${x.base} ← ${x.branch}` : `@ ${x.branch}`} · 커밋 ${x.count}개`));
      const subj = el('ul', 'hist-subj');
      for (const t of x.subjects.slice(0, 3)) subj.append(el('li', null, t));
      if (x.subjects.length > 3) subj.append(el('li', 'meta', `외 ${x.subjects.length - 3}개`));
      li.append(subj);
      const links = el('div', 'hist-links');
      if (x.prUrl) links.append(link(null, 'PR', x.prUrl));
      links.append(link(null, x.count > 1 ? '변경 비교' : '커밋', x.count > 1
        ? `https://github.com/${x.full}/compare/${x.before.slice(0, 12)}...${x.after.slice(0, 12)}`
        : `https://github.com/${x.full}/commit/${x.after}`));
      li.append(links);
      list.append(li);
    }
  }
  // ---------- GitHub 전체 내역 (PC 등 다른 곳에서 올린 것 포함) ----------
  let histTab = 'local';
  let remoteFilter = 'all';
  let remoteCache = null;
  let remoteGen = 0;
  const REMOTE_DAYS = 14;

  function phoneShas() {
    const set = new Set();
    for (const x of getHist()) {
      for (const s of x.shas || []) set.add(s);
      if (x.after) set.add(x.after);
    }
    return set;
  }
  function dayLabel(d) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const day = new Date(d); day.setHours(0, 0, 0, 0);
    const diff = Math.round((today - day) / 86400000);
    if (diff === 0) return '오늘';
    if (diff === 1) return '어제';
    const w = '일월화수목금토'[day.getDay()];
    return `${day.getMonth() + 1}월 ${day.getDate()}일 (${w})`;
  }

  function setHistTab(tab) {
    histTab = tab;
    for (const b of document.querySelectorAll('#secHistory .tab')) b.classList.toggle('on', b.dataset.tab === tab);
    $('histList').classList.toggle('hidden', tab !== 'local');
    $('histRemote').classList.toggle('hidden', tab !== 'remote');
    $('btnHistClear').classList.toggle('hidden', tab !== 'local');
    $('btnRemoteRefresh').classList.toggle('hidden', tab !== 'remote');
    if (tab === 'remote') loadRemote(false);
    else renderHist();
  }
  for (const b of document.querySelectorAll('#secHistory .tab')) b.addEventListener('click', () => setHistTab(b.dataset.tab));
  for (const b of document.querySelectorAll('#remoteFilter button')) {
    b.addEventListener('click', () => {
      remoteFilter = b.dataset.f;
      for (const x of document.querySelectorAll('#remoteFilter button')) x.classList.toggle('on', x === b);
      renderRemote();
    });
  }
  $('btnRemoteRefresh').addEventListener('click', () => loadRemote(true));

  async function loadRemote(force) {
    const body = $('remoteBody');
    if (!token) { body.replaceChildren(el('p', 'meta empty', 'GitHub 토큰을 먼저 넣어 주세요.')); return; }
    if (remoteCache && !force && Date.now() - remoteCache.at < 2 * 60 * 1000) { renderRemote(); return; }
    const gen = ++remoteGen;
    const loading = el('div', 'remote-loading');
    loading.append(el('span', 'spinner'), el('span', null, '최근 푸시를 모으는 중…'));
    body.replaceChildren(loading);
    $('btnRemoteRefresh').classList.add('spin');
    const since = new Date(Date.now() - REMOTE_DAYS * 86400000);
    try {
      if (!repoList.length) await loadRepos();
      const repos = repoList
        .filter((r) => !r.pushed_at || new Date(r.pushed_at) >= since)
        .slice(0, 15);
      const items = [];
      let failed = 0;
      for (let i = 0; i < repos.length; i += 5) {
        await Promise.all(repos.slice(i, i + 5).map(async (r) => {
          try {
            const cs = await gh(`/repos/${r.full_name}/commits?per_page=20&since=${since.toISOString()}`);
            for (const c of cs) {
              items.push({
                repo: r.full_name,
                branch: r.default_branch,
                sha: c.sha,
                subject: (c.commit.message || '').split('\n')[0],
                author: (c.commit.author && c.commit.author.name) || (c.author && c.author.login) || '',
                date: (c.commit.committer && c.commit.committer.date) || (c.commit.author && c.commit.author.date),
                url: c.html_url,
              });
            }
          } catch (e) {
            if (e.offline) throw e;
            if (e.status !== 409) failed++; // 409 = 빈 레포
          }
        }));
        if (gen !== remoteGen) return;
      }
      items.sort((a, b) => new Date(b.date) - new Date(a.date));
      remoteCache = { at: Date.now(), items: items.slice(0, 80), repos: repos.length, failed };
      renderRemote();
    } catch (e) {
      if (gen !== remoteGen) return;
      body.replaceChildren(el('p', 'meta empty', e.offline ? '오프라인이에요. 연결되면 새로고침을 눌러 주세요.' : e.message));
    } finally {
      if (gen === remoteGen) $('btnRemoteRefresh').classList.remove('spin');
    }
  }

  function renderRemote() {
    const body = $('remoteBody');
    if (!remoteCache) return;
    const mine = phoneShas();
    const all = remoteCache.items.map((x) => ({ ...x, phone: mine.has(x.sha) }));
    const list = all.filter((x) => remoteFilter === 'all' || (remoteFilter === 'phone' ? x.phone : !x.phone));
    const nPhone = all.filter((x) => x.phone).length;
    const parts = [el('p', 'remote-sum',
      `최근 ${REMOTE_DAYS}일 · 레포 ${remoteCache.repos}개 · 커밋 ${all.length}개 (📱 ${nPhone} · 💻 ${all.length - nPhone})` +
      (remoteCache.failed ? ` · ${remoteCache.failed}개 레포는 못 읽었어요` : ''))];
    if (!list.length) {
      parts.push(el('p', 'meta empty', all.length ? '이 조건에 맞는 커밋이 없어요.' : `최근 ${REMOTE_DAYS}일 동안 올라온 커밋이 없어요.`));
      body.replaceChildren(...parts);
      return;
    }
    let curDay = '';
    let ul = null;
    for (const x of list) {
      const dl = dayLabel(x.date);
      if (dl !== curDay) {
        curDay = dl;
        parts.push(el('h3', 'day', dl));
        ul = el('ul', 'timeline');
        parts.push(ul);
      }
      const li = el('li', x.phone ? 'from-phone' : 'from-other');
      const src = el('span', `src ${x.phone ? 'phone' : 'other'}`);
      src.title = x.phone ? '이 폰(Patch Pusher)에서 올림' : 'PC나 다른 곳에서 올림';
      src.append(icon(x.phone ? 'phone' : 'monitor'));
      const main = el('div', 'tl-main');
      const a = link('tl-subject', x.subject || '(메시지 없음)', x.url);
      const d = new Date(x.date);
      const meta = el('div', 'tl-meta');
      meta.append(
        el('span', 'tl-repo', x.repo.split('/')[1]),
        el('span', null, `${p2(d.getHours())}:${p2(d.getMinutes())}`),
        el('span', null, x.author),
        el('code', null, x.sha.slice(0, 7)),
      );
      main.append(a, meta);
      li.append(src, main);
      ul.append(li);
    }
    parts.push(el('p', 'meta remote-note', '각 레포의 기본 브랜치 기준이에요. 📱 표시는 이 폰의 Patch Pusher로 올린 커밋이에요.'));
    body.replaceChildren(...parts);
  }

  $('btnHistory').addEventListener('click', () => { if (togglePanel('secHistory')) setHistTab(histTab); });
  $('btnHistClear').addEventListener('click', async () => {
    const ok = await sheetConfirm({
      title: '푸시 기록을 지울까요?',
      body: el('p', 'sheet-note', '이 기기에 저장된 기록만 지워요. GitHub에는 아무 영향 없어요.'),
      ok: '기록 지우기', danger: true,
    });
    if (ok) { setHist([]); toast('기록을 지웠어요', 'ok'); }
  });

  // ---------- 용어 사전 ----------
  const G = window.Glossary || { CATEGORIES: [], TERMS: [] };
  const termById = new Map(G.TERMS.map((t) => [t.id, t]));
  let glossCat = 'all';

  function qBtn(id) {
    const b = el('button', 'q', '?');
    b.dataset.term = id;
    const t = termById.get(id);
    b.setAttribute('aria-label', t ? `${t.term} 설명` : '설명');
    return b;
  }
  // 화면 어디서든 ? 버튼 → 그 용어로 열기
  document.addEventListener('click', (e) => {
    const q = e.target.closest && e.target.closest('.q[data-term]');
    if (!q) return;
    e.preventDefault();
    e.stopPropagation();
    openGloss(q.dataset.term);
  }, true);

  function termCard(t) {
    const det = el('details', 'term');
    det.id = `term-${t.id}`;
    const sum = el('summary');
    const head = el('div', 'term-head');
    head.append(el('span', 'term-name', t.term));
    if (t.aka) head.append(el('span', 'term-aka', t.aka));
    sum.append(head, el('div', 'term-short', t.short));
    det.append(sum);
    const body = el('div', 'term-body');
    for (const para of t.body || []) body.append(el('p', null, para));
    if (t.analogy) {
      const box = el('div', 'term-box analogy');
      box.append(icon('bulb'), el('div', null, t.analogy));
      body.append(box);
    }
    if (t.app) {
      const box = el('div', 'term-box inapp');
      const txt = el('div');
      txt.append(el('b', null, '이 앱에서는 '), document.createTextNode(t.app));
      box.append(icon('phone'), txt);
      body.append(box);
    }
    if (t.related && t.related.length) {
      const rel = el('div', 'term-rel');
      rel.append(el('span', 'meta', '같이 보기'));
      for (const id of t.related) {
        const r = termById.get(id);
        if (!r) continue;
        const b = el('button', 'chip ghost', r.term);
        b.addEventListener('click', () => showTerm(id));
        rel.append(b);
      }
      body.append(rel);
    }
    det.append(body);
    return det;
  }

  function renderGlossCats() {
    const box = $('glossCats');
    box.replaceChildren();
    for (const c of [{ id: 'all', name: '전체' }, ...G.CATEGORIES]) {
      const b = el('button', `cat${glossCat === c.id ? ' on' : ''}`, c.name);
      b.addEventListener('click', () => { glossCat = c.id; $('glossQ').value = ''; renderGlossCats(); renderGlossList(); $('glossList').scrollTop = 0; });
      box.append(b);
    }
  }

  function renderGlossList() {
    const list = $('glossList');
    list.replaceChildren();
    const q = $('glossQ').value.trim().toLowerCase();
    if (q) {
      const hits = G.TERMS.filter((t) =>
        [t.term, t.aka, t.short, ...(t.body || []), t.analogy, t.app].filter(Boolean).join(' ').toLowerCase().includes(q));
      list.append(el('div', 'gloss-count', hits.length ? `"${$('glossQ').value.trim()}" 검색 결과 ${hits.length}개` : `"${$('glossQ').value.trim()}"에 해당하는 용어가 없어요`));
      // 이름에 들어간 것 먼저
      hits.sort((a, b) => (b.term.toLowerCase().includes(q) ? 1 : 0) - (a.term.toLowerCase().includes(q) ? 1 : 0));
      for (const t of hits) list.append(termCard(t));
      return;
    }
    for (const c of G.CATEGORIES) {
      if (glossCat !== 'all' && glossCat !== c.id) continue;
      list.append(el('h3', 'gloss-sec', c.name));
      for (const t of G.TERMS.filter((x) => x.cat === c.id)) list.append(termCard(t));
    }
  }

  function showTerm(id) {
    if (!termById.has(id)) return;
    glossCat = 'all';
    $('glossQ').value = '';
    renderGlossCats();
    renderGlossList();
    const det = $(`term-${id}`);
    det.open = true;
    det.classList.add('flash');
    setTimeout(() => det.classList.remove('flash'), 1400);
    requestAnimationFrame(() => det.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }

  function openGloss(id) {
    const g = $('gloss');
    if (g.classList.contains('hidden')) {
      g.classList.remove('hidden');
      document.body.classList.add('noscroll');
      requestAnimationFrame(() => g.classList.add('open'));
      try { history.pushState({ gloss: true }, ''); } catch (e) { /* ignore */ }
      if (!id) { glossCat = 'all'; $('glossQ').value = ''; renderGlossCats(); renderGlossList(); $('glossList').scrollTop = 0; }
    }
    if (id) showTerm(id);
  }
  function hideGloss() {
    const g = $('gloss');
    g.classList.remove('open');
    document.body.classList.remove('noscroll');
    setTimeout(() => g.classList.add('hidden'), 200);
  }
  function closeGloss() {
    if (history.state && history.state.gloss) history.back(); // 안드로이드 뒤로가기와 같은 경로
    else hideGloss();
  }
  window.addEventListener('popstate', () => { if (!$('gloss').classList.contains('hidden')) hideGloss(); });
  $('btnGloss').addEventListener('click', () => openGloss());
  $('glossClose').addEventListener('click', closeGloss);
  $('glossQ').addEventListener('input', () => { if ($('glossQ').value) { glossCat = 'all'; renderGlossCats(); } renderGlossList(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('gloss').classList.contains('hidden') && !sheetResolve) closeGloss(); });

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
  applyPrMode();
  renderPicked();
  (async () => {
    renderLast();
    renderExp();
    renderQueue();
    await receiveShared();
    receiveHash();
    if (await checkUser()) await loadRepos();
    renderTarget();
    updateBar();
    processQueue();
  })();
})();
