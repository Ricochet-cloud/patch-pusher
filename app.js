/* Patch Pusher — UI & GitHub API */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = { token: 'pp.token', repo: 'pp.repo', branch: 'pp.branch:' };
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
    del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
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

  // ---------- GitHub API ----------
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
    $('token').value = '';
    if (await checkUser()) {
      toggleSettings(false);
      loadRepos();
    }
  });
  $('btnClearToken').addEventListener('click', () => {
    token = '';
    ls.del(KEY.token);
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

  $('repoSel').addEventListener('change', () => { ls.set(KEY.repo, $('repoSel').value); loadBranches(); });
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
    const text = parts.map((p) => p.text).join('\n');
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
  }

  $('fileInput').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    const parts = await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() })));
    e.target.value = '';
    loadParts(parts);
  });

  $('btnPaste').addEventListener('click', () => {
    const t = $('pasteText').value;
    if (!t.trim()) return;
    loadParts([{ name: '붙여넣은 패치', text: t }]);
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
        if (r) parts.push({ name: decodeURIComponent(r.headers.get('X-Name') || 'shared.patch'), text: await r.text() });
      }
      if (!parts.length && meta.text) parts.push({ name: '공유받은 텍스트', text: meta.text });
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
      pre.append(el('span', 'hunk', h.header + '\n'));
      for (const l of h.lines) {
        if (++count > 1500) { pre.append(el('span', 'hunk', '… (너무 길어서 생략)\n')); return pre; }
        pre.append(el('span', l.t === '+' ? 'add' : l.t === '-' ? 'del' : 'ctx', l.t + l.s + '\n'));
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
      head.append(el('strong', null, p.plain ? '(일반 diff — 메시지 직접 입력)' : p.subject));
      card.append(head);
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
        if (f.binary) st.append(el('span', 'warn', '바이너리 ✕'));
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
    $('summary').textContent = `커밋 ${patches.length}개 · 파일 ${files}개 · +${adds} −${dels}` + (bin ? ' · ⚠ 바이너리 변경은 지원 안 돼요' : '');
  }

  function updatePushBtn() {
    const ok = !busy && patches && token && $('repoSel').value && $('branchSel').value &&
      !patches.some((p) => p.files.some((f) => f.binary));
    $('btnPush').disabled = !ok;
    $('btnPush').textContent = busy ? '푸시하는 중…' : patches ? `푸시하기 (커밋 ${patches.length}개)` : '푸시하기';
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
    if (!confirm(`${full}\n${branch} 브랜치에 커밋 ${patches.length}개를 푸시할까요?`)) return;

    busy = true;
    updatePushBtn();
    $('log').replaceChildren();
    showPatchError('');
    try {
      log('브랜치 확인 중…', 'dim');
      const ref = await gh(`/repos/${full}/git/ref/heads/${encPath(branch)}`);
      const baseSha = ref.object.sha;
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
        getText: async (sha, path) => {
          const b = await gh(`/repos/${full}/git/blobs/${sha}`);
          const bytes = b.encoding === 'base64' ? PatchLib.b64ToBytes(b.content) : new TextEncoder().encode(b.content);
          try { return dec.decode(bytes); }
          catch (e) { throw new PatchLib.PatchError(`UTF-8 텍스트가 아니라서 적용할 수 없어요: ${path}`); }
        },
      };

      log('패치 적용 확인 중…', 'dim');
      const results = await PatchLib.buildSeries(patches, repo, { message: plainMsg });
      log('모든 변경이 깔끔하게 들어가요. 커밋 만드는 중…', 'dim');

      let parent = baseSha, parentTree = baseCommit.tree.sha;
      const made = [];
      for (const [k, r] of results.entries()) {
        const entries = [...r.changes].map(([path, e]) => {
          if (e === null) return { path, mode: '100644', type: 'blob', sha: null };
          const type = e.mode === '160000' ? 'commit' : 'blob';
          return e.text !== undefined
            ? { path, mode: e.mode, type, content: e.text }
            : { path, mode: e.mode, type, sha: e.sha };
        });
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

      try {
        await gh(`/repos/${full}/git/refs/heads/${encPath(branch)}`, { method: 'PATCH', body: { sha: parent, force: false } });
      } catch (e) {
        if (e.status === 422) throw new Error('그 사이에 브랜치가 바뀌었어요. 다시 푸시해 주세요. (덮어쓰지 않았어요)');
        throw e;
      }

      log(`✓ ${full} @ ${branch} 에 푸시 완료`, 'ok');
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
    } catch (e) {
      log(e.message, 'err');
      log('브랜치는 그대로예요 (아무것도 바뀌지 않았어요).', 'dim');
    } finally {
      busy = false;
      updatePushBtn();
    }
  }
  $('btnPush').addEventListener('click', push);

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
    await receiveShared();
    if (await checkUser()) await loadRepos();
    updatePushBtn();
  })();
})();
