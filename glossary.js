/* Patch Pusher — 용어 사전 데이터
   id: 링크용 키 · term: 이름 · aka: 영어/다른 이름 · short: 한 줄 요약
   body: 설명 문단 배열 · analogy: 비유 · app: 이 앱에서는 · related: 관련 용어 id */
(function (root) {
  'use strict';

  const CATEGORIES = [
    { id: 'basic', name: '기본 개념' },
    { id: 'patch', name: '패치' },
    { id: 'upload', name: '올리기 · 협업' },
    { id: 'deploy', name: '배포' },
    { id: 'auth', name: '토큰 · 권한' },
    { id: 'error', name: '오류 메시지' },
    { id: 'app', name: '이 앱 화면' },
    { id: 'vs', name: '헷갈리는 짝' },
  ];

  const TERMS = [
    // ───────── 기본 개념 ─────────
    {
      id: 'git', cat: 'basic', term: 'Git', aka: '깃',
      short: '파일이 바뀐 기록을 저장해 두는 프로그램',
      body: [
        '코드나 글이 언제, 누가, 어떻게 바뀌었는지 전부 기록해 두는 도구예요. 기록이 있으니까 예전 상태로 돌아가거나 여러 사람이 동시에 작업한 걸 합칠 수 있어요.',
        'Git 자체는 내 컴퓨터에서 돌아가는 프로그램이고, 그 기록을 인터넷에 올려 두는 곳이 GitHub예요.',
      ],
      analogy: '문서의 "버전 기록" 기능을 아주 강력하게 만든 것. 최종.hwp, 최종_진짜.hwp 같은 파일을 만들 필요가 없어져요.',
      related: ['github', 'commit', 'repo'],
    },
    {
      id: 'github', cat: 'basic', term: 'GitHub', aka: '깃허브',
      short: 'Git 기록을 인터넷에 올려 두고 같이 쓰는 사이트',
      body: [
        'Git으로 만든 저장소(레포)를 올려 두는 웹사이트예요. 다른 기기에서 받아 쓰거나, 다른 사람과 같이 작업하거나, 웹사이트로 배포(Pages)할 수 있어요.',
      ],
      analogy: 'Git이 "내 노트"라면 GitHub는 그 노트를 올려 두는 "클라우드 드라이브 + 협업 게시판".',
      app: 'Patch Pusher는 GitHub의 API(프로그램끼리 대화하는 창구)를 써서 폰에서 바로 커밋을 만들어요.',
      related: ['git', 'repo', 'pages'],
    },
    {
      id: 'repo', cat: 'basic', term: '레포', aka: '저장소 · repository · repo',
      short: '프로젝트 하나의 파일과 변경 기록 전체를 담은 상자',
      body: [
        '프로젝트 하나 = 레포 하나라고 생각하면 돼요. 파일들과 그 파일들이 바뀐 모든 기록(커밋)이 같이 들어 있어요.',
        '이름은 보통 "주인/레포이름" 형태예요. 예: Ricochet-cloud/patch-pusher',
      ],
      analogy: '프로젝트 전용 폴더인데, 폴더 안 모든 파일의 타임머신이 같이 붙어 있는 것.',
      app: '"푸시할 곳"에서 고르는 첫 번째 항목이에요. 패치에 나온 파일이 실제로 있는 레포를 자동으로 추천해 줘요.',
      related: ['commit', 'branch', 'recommend'],
    },
    {
      id: 'commit', cat: 'basic', term: '커밋', aka: 'commit',
      short: '"여기까지 저장" 하고 찍어 두는 변경 기록 한 칸',
      body: [
        '파일을 고친 뒤 "이만큼 고쳤다"고 묶어서 기록하는 단위예요. 커밋마다 메시지(무엇을 바꿨는지), 작성자, 시간, 고유 번호(SHA)가 붙어요.',
        '커밋은 앞 커밋에 줄줄이 이어 붙어서 하나의 역사(히스토리)를 만들어요.',
      ],
      analogy: '게임의 세이브 포인트. 언제든 그 지점으로 돌아갈 수 있어요.',
      app: '패치 파일 하나에 커밋이 여러 개 들어 있을 수 있어요. 미리보기의 1, 2, 3 카드가 각각 커밋 하나예요.',
      related: ['commit-msg', 'sha', 'push', 'vs-commit-push'],
    },
    {
      id: 'commit-msg', cat: 'basic', term: '커밋 메시지', aka: 'commit message',
      short: '커밋에 붙이는 "무엇을 바꿨는지" 설명',
      body: [
        '첫 줄은 제목, 한 줄 띄우고 그 아래는 자세한 설명(본문)이에요. 나중에 기록을 볼 때 이 제목만 보고도 무슨 변경인지 알 수 있게 쓰는 게 좋아요.',
      ],
      app: '미리보기에서 커밋 옆 ✏ 버튼으로 올리기 전에 고칠 수 있어요. "원래대로"를 누르면 패치에 적힌 메시지로 돌아가요.',
      related: ['commit'],
    },
    {
      id: 'sha', cat: 'basic', term: 'SHA', aka: '커밋 해시 · commit ID · 해시',
      short: '커밋마다 붙는 고유 번호 (예: 3f9a2c1)',
      body: [
        '원래 40자리 영어+숫자인데 보통 앞 7자리만 보여 줘요. 내용이 조금만 달라도 완전히 다른 번호가 나와서, 커밋을 정확히 가리키는 주민번호 같은 역할을 해요.',
      ],
      app: '결과 카드와 기록에서 커밋 앞에 붙은 파란 글자(예: 3f9a2c1)가 SHA예요. 누르면 GitHub에서 그 커밋을 볼 수 있어요.',
      related: ['commit'],
    },
    {
      id: 'branch', cat: 'basic', term: '브랜치', aka: 'branch · 가지',
      short: '커밋 기록의 갈래. 본 작업을 건드리지 않고 따로 작업하는 길',
      body: [
        '레포 안에서 커밋들이 이어지는 "줄" 하나예요. 새 브랜치를 만들면 지금 상태에서 갈라져 나와서, 원래 브랜치에 영향 없이 따로 커밋을 쌓을 수 있어요.',
        '다 되면 원래 브랜치로 합치고(머지), 마음에 안 들면 그냥 지우면 돼요.',
      ],
      analogy: '원고를 복사해서 "수정본"에 마음껏 고쳐 보는 것. 원본은 그대로예요.',
      app: '"브랜치"에서 고른 곳에 커밋이 올라가요. PR 모드를 켜면 patch/날짜-시간 이름으로 새 브랜치를 만들어서 거기에 올려요.',
      related: ['main', 'pr', 'merge', 'vs-undo-delete'],
    },
    {
      id: 'main', cat: 'basic', term: 'main', aka: '기본 브랜치 · default branch · master',
      short: '레포의 대표 브랜치. 보통 "진짜 최신본"',
      body: [
        '레포를 만들면 처음 생기는 브랜치예요. 옛날 레포는 master라는 이름을 쓰기도 해요. GitHub Pages도 보통 이 브랜치 내용으로 사이트를 만들어요.',
      ],
      app: '브랜치 목록에서 "(기본)"이 붙은 게 기본 브랜치예요.',
      related: ['branch', 'pages'],
    },
    {
      id: 'author', cat: 'basic', term: '작성자 · 커미터', aka: 'author · committer',
      short: '변경을 만든 사람 vs 실제로 기록을 올린 사람',
      body: [
        '작성자(author)는 코드를 고친 사람, 커미터(committer)는 그 변경을 레포에 기록한 사람이에요. 보통 같지만, 남이 만든 패치를 내가 올리면 둘이 달라요.',
      ],
      app: '패치에 적힌 사람·시간이 작성자로 그대로 들어가고, 커미터는 토큰 주인(내 계정)이 돼요. git am과 같은 방식이에요.',
      related: ['commit', 'git-am'],
    },

    // ───────── 패치 ─────────
    {
      id: 'patch', cat: 'patch', term: '패치', aka: '.patch 파일 · patch',
      short: '"어디를 어떻게 바꿔라"를 적어 둔 변경 설명서',
      body: [
        '파일 전체가 아니라 바뀐 부분만 담은 텍스트 파일이에요. 받은 사람이 이걸 적용하면 똑같은 변경이 생겨요.',
        'git format-patch로 만든 패치에는 커밋 메시지·작성자·날짜까지 들어 있어서, 커밋을 그대로 옮길 수 있어요.',
      ],
      analogy: '원고 전체를 다시 보내는 대신 "3쪽 둘째 줄 ○○을 △△로"라고 적어 보내는 교정지.',
      app: 'Claude가 만들어 주는 .patch 파일이 바로 이거예요. 여러 개를 한꺼번에 고르면 파일 이름순으로 적용돼요.',
      related: ['diff', 'format-patch', 'git-am', 'hunk'],
    },
    {
      id: 'diff', cat: 'patch', term: 'diff', aka: '디프 · 차이',
      short: '두 버전 사이에 무엇이 달라졌는지 보여 주는 것',
      body: [
        '앞에 −가 붙은 줄은 지워진 줄, +가 붙은 줄은 새로 생긴 줄, 아무것도 없는 줄은 위치를 찾기 위한 주변 줄(컨텍스트)이에요.',
        '패치는 diff에 커밋 정보를 붙인 것이라고 보면 돼요.',
      ],
      app: '미리보기에서 파일 이름을 누르면 diff가 펼쳐져요. 빨간 줄은 삭제, 초록 줄은 추가예요.',
      related: ['patch', 'hunk', 'context'],
    },
    {
      id: 'hunk', cat: 'patch', term: 'hunk', aka: '헝크 · 변경 덩어리',
      short: 'diff 안에서 한 군데 바뀐 부분을 묶은 덩어리',
      body: [
        '@@ -10,7 +10,8 @@ 처럼 시작하는 한 묶음이에요. "원래 10번째 줄부터 7줄이, 새 파일에서는 10번째 줄부터 8줄이 된다"는 뜻이에요.',
        '파일 하나에 고친 곳이 여러 군데면 hunk도 여러 개예요.',
      ],
      app: '"이 부분이 현재 내용과 안 맞아요 → @@ … @@" 오류가 나면, 그 hunk가 가리키는 곳이 레포에서 이미 바뀌었다는 뜻이에요.',
      related: ['diff', 'context', 'conflict'],
    },
    {
      id: 'context', cat: 'patch', term: '컨텍스트 줄', aka: 'context line · 주변 줄',
      short: '바뀌진 않았지만 "여기쯤이야"를 알려 주는 앞뒤 줄',
      body: [
        '패치는 줄 번호만 믿지 않고 바뀐 곳 앞뒤의 줄(보통 3줄)을 같이 적어 둬요. 적용할 때 이 줄들이 똑같이 있는 위치를 찾아서 고쳐요.',
        '그래서 위쪽에 다른 줄이 추가돼서 번호가 밀려도, 주변 줄이 같으면 잘 들어가요.',
      ],
      related: ['hunk', 'conflict'],
    },
    {
      id: 'format-patch', cat: 'patch', term: 'git format-patch', aka: '패치 만들기 명령',
      short: '커밋들을 .patch 파일로 뽑아내는 Git 명령',
      body: [
        '커밋 메시지·작성자·날짜까지 담아서 패치를 만들어요. 예: git format-patch -1 은 마지막 커밋 1개를 패치로 만들어요.',
      ],
      related: ['patch', 'git-am'],
    },
    {
      id: 'git-am', cat: 'patch', term: 'git am', aka: '패치 적용 명령 · apply mailbox',
      short: '.patch 파일을 커밋으로 되살리는 Git 명령',
      body: [
        'format-patch로 만든 패치를 적용하면서 커밋 메시지·작성자까지 그대로 살려 커밋을 만들어요.',
        'PC에서 git am "파일.patch" → git push 하던 걸 Patch Pusher가 폰에서 대신 해 주는 거예요.',
      ],
      related: ['format-patch', 'push', 'vs-am-apply'],
    },
    {
      id: 'noeol', cat: 'patch', term: '\\ No newline at end of file', aka: '파일 끝 줄바꿈 없음',
      short: '"이 파일은 마지막 줄 뒤에 줄바꿈이 없어요"라는 표시',
      body: [
        '보통 텍스트 파일은 마지막 줄 끝에도 줄바꿈이 있는데, 없는 경우 diff에 이 표시가 붙어요. 오류가 아니라 정보예요.',
      ],
      related: ['diff'],
    },
    {
      id: 'binary', cat: 'patch', term: '바이너리 패치', aka: 'binary patch · GIT binary patch',
      short: '이미지 같은 글자가 아닌 파일의 변경',
      body: [
        '이미지·아이콘·폰트처럼 사람이 읽는 글자가 아닌 파일은 줄 단위 diff를 못 만들어서, 압축된 데이터로 패치에 들어가요.',
        'git diff 로만 만들면 "Binary files differ"라고만 적히고 내용이 빠져요. 이럴 땐 git diff --binary 나 git format-patch 로 만들어야 해요.',
      ],
      app: '파일 목록에 BIN 표시가 붙어요. 적용한 결과가 패치에 적힌 해시와 똑같은지 확인한 뒤에 올려요.',
      related: ['patch', 'sha'],
    },
    {
      id: 'conflict', cat: 'patch', term: '충돌', aka: '패치가 안 맞음 · conflict',
      short: '패치가 기대한 내용과 레포의 현재 내용이 달라서 못 넣는 상황',
      body: [
        '패치를 만든 뒤에 레포의 같은 부분이 다른 방식으로 바뀌었으면, 패치가 고칠 위치를 못 찾아요.',
        '해결: 레포 최신 상태로 패치를 다시 만들어 달라고 하거나, 브랜치를 패치를 만들 때와 같은 곳으로 골라요.',
      ],
      app: '하나라도 안 맞으면 아무것도 올리지 않고 멈춰요. "적용" 단계에 ✕가 뜨고, 패치가 기대한 내용과 지금 레포 내용을 나란히 보여 줘요(다른 줄은 노란색). "충돌 보고서 복사"를 눌러 Claude에게 붙여넣으면 맞는 패치를 다시 만들어 받을 수 있어요.',
      related: ['hunk', 'context', 'pull'],
    },

    // ───────── 올리기 · 협업 ─────────
    {
      id: 'push', cat: 'upload', term: '푸시', aka: 'push · 올리기',
      short: '내 커밋을 GitHub 레포에 올리는 것',
      body: [
        '커밋은 만들기만 하면 내 쪽에만 있어요. 푸시해야 GitHub에 올라가서 다른 기기·사람·Pages가 볼 수 있어요.',
      ],
      analogy: '노트에 적은 걸(커밋) 클라우드에 업로드(푸시).',
      app: '하단 초록 버튼 "푸시"를 누르면 커밋 만들기부터 브랜치 업데이트까지 한 번에 해요.',
      related: ['commit', 'pull', 'vs-commit-push', 'vs-push-pr'],
    },
    {
      id: 'pull', cat: 'upload', term: '풀', aka: 'pull · 받아오기',
      short: 'GitHub의 최신 내용을 내 컴퓨터로 받아오는 것',
      body: [
        '폰(Patch Pusher)에서 올린 커밋은 PC에는 아직 없어요. PC에서 계속 작업하려면 먼저 git pull 로 받아와야 해요. 안 그러면 다음 패치가 안 맞을 수 있어요.',
      ],
      related: ['push', 'clone', 'conflict'],
    },
    {
      id: 'clone', cat: 'upload', term: '클론', aka: 'clone · 복제',
      short: 'GitHub 레포를 통째로 내 컴퓨터에 복사해 오는 것',
      body: ['처음 한 번 레포를 받아올 때 써요. 그 뒤로는 pull로 바뀐 것만 받아와요.'],
      related: ['pull', 'remote'],
    },
    {
      id: 'remote', cat: 'upload', term: '원격', aka: 'remote · origin',
      short: '내 컴퓨터 레포와 연결된 GitHub 쪽 레포',
      body: ['보통 이름이 origin이에요. git push origin main = "origin(GitHub)의 main 브랜치로 올려라".'],
      related: ['push', 'pull'],
    },
    {
      id: 'pr', cat: 'upload', term: 'PR', aka: 'Pull Request · 풀 리퀘스트',
      short: '"내 브랜치의 변경을 main에 합쳐 주세요"라는 요청 글',
      body: [
        '다른 브랜치에 올린 변경을 바로 main에 넣지 않고, "이렇게 바꿨는데 합쳐도 될까요?"라고 GitHub에 올리는 게시글이에요.',
        'PR 화면에서 바뀐 내용을 한눈에 보고, 댓글로 의견을 나누고, 괜찮으면 "Merge" 버튼으로 합쳐요. 마음에 안 들면 닫으면 끝이라 main은 안전해요.',
        '이름은 "Pull"인데 실제 뜻은 "내 변경을 당겨 가 주세요(받아 주세요)"예요.',
      ],
      analogy: '원본에 바로 고치는 대신 "수정 제안" 모드로 보내고, 승인 버튼을 눌러야 반영되는 것.',
      app: '"새 브랜치에 올리고 PR 만들기"를 켜면 patch/날짜 브랜치에 커밋을 올리고 PR까지 자동으로 열어요. 팀 프로젝트처럼 main을 함부로 건드리면 안 될 때 좋아요.',
      related: ['branch', 'merge', 'vs-push-pr', 'perm-pr'],
    },
    {
      id: 'merge', cat: 'upload', term: '머지', aka: 'merge · 합치기',
      short: '한 브랜치의 변경을 다른 브랜치에 합치는 것',
      body: [
        'PR을 승인할 때 누르는 버튼이 머지예요. 누르면 PR 브랜치의 커밋이 main에 들어가요. 머지가 끝난 PR 브랜치는 지워도 돼요.',
      ],
      app: 'Patch Pusher는 PR을 만들어 주기까지만 해요. 머지는 GitHub PR 화면에서 직접 눌러요.',
      related: ['pr', 'branch'],
    },
    {
      id: 'force', cat: 'upload', term: '강제 푸시', aka: 'force push',
      short: '기존 기록을 덮어쓰면서 브랜치를 옮기는 것',
      body: [
        '보통 푸시는 기존 커밋 뒤에 이어 붙이기만 해요. 강제 푸시는 브랜치를 아예 다른 지점으로 옮겨서, 그 사이 커밋이 브랜치에서 사라질 수 있어 위험해요.',
      ],
      app: '"되돌리기"가 내부적으로 이걸 써요. 대신 내가 올린 직후 상태(그 사이 아무도 안 올렸을 때)일 때만 실행해서 남의 커밋을 지우지 않아요.',
      related: ['undo', 'protection'],
    },
    {
      id: 'protection', cat: 'upload', term: '브랜치 보호', aka: 'branch protection · 보호 규칙',
      short: 'main에 바로 푸시하거나 강제 이동하는 걸 막아 두는 설정',
      body: ['팀 레포에서 실수를 막으려고 켜 두는 경우가 많아요. 이러면 PR로만 변경을 넣을 수 있어요.'],
      app: '푸시나 되돌리기가 403/422로 막히면 이 설정 때문일 수 있어요. 그럴 땐 PR 모드를 쓰면 돼요.',
      related: ['pr', 'force', 'err-403'],
    },

    // ───────── 배포 ─────────
    {
      id: 'pages', cat: 'deploy', term: 'GitHub Pages', aka: '페이지스 · 깃허브 페이지',
      short: '레포의 HTML 파일을 무료 웹사이트로 띄워 주는 기능',
      body: [
        '레포 설정에서 켜면 사용자이름.github.io/레포이름 주소로 사이트가 열려요. 브랜치에 푸시할 때마다 자동으로 다시 만들어져요(배포).',
      ],
      app: '푸시가 끝나면 Pages 배포 상태를 따라가다가, 다 되면 "사이트 열기" 버튼을 보여 줘요. 이 앱도 Pages로 돌아가요.',
      related: ['deploy', 'actions'],
    },
    {
      id: 'deploy', cat: 'deploy', term: '배포', aka: 'deploy',
      short: '만든 걸 실제로 사람들이 쓸 수 있게 내보내는 것',
      body: ['웹사이트라면 서버(여기선 GitHub Pages)에 최신 파일을 올려서 주소로 접속하면 바뀐 게 보이게 하는 과정이에요. 보통 1~2분 걸려요.'],
      related: ['pages', 'actions'],
    },
    {
      id: 'actions', cat: 'deploy', term: 'GitHub Actions', aka: '액션 · 액션스',
      short: '푸시 같은 일이 생기면 GitHub가 자동으로 작업을 돌려 주는 기능',
      body: [
        '"푸시되면 테스트 돌리기", "푸시되면 사이트 배포하기" 같은 자동 작업을 GitHub 서버에서 실행해요. Pages 배포도 사실 Actions로 돌아가요.',
      ],
      app: '결과 카드의 "배포 / Actions"에 이번 커밋으로 실행된 작업들이 보여요. 노란 점 = 진행 중, 초록 = 완료, 빨강 = 실패.',
      related: ['workflow', 'pages', 'perm-actions'],
    },
    {
      id: 'workflow', cat: 'deploy', term: '워크플로', aka: 'workflow · run',
      short: 'Actions에서 실행되는 자동 작업 하나',
      body: ['"pages build and deployment"처럼 이름이 붙어 있어요. 실패하면 눌러서 로그(무엇이 잘못됐는지)를 볼 수 있어요.'],
      related: ['actions'],
    },
    {
      id: 'pwa', cat: 'deploy', term: 'PWA', aka: '웹앱 · Progressive Web App',
      short: '웹사이트인데 앱처럼 설치해서 쓰는 것',
      body: [
        '홈 화면에 아이콘이 생기고, 주소창 없이 앱처럼 열려요. 안드로이드에서는 다른 앱의 "공유" 목록에도 나타날 수 있어요.',
        '서비스워커라는 부품이 파일을 저장해 둬서 빨리 열리고, 업데이트되면 다음에 열 때 새 버전이 떠요.',
      ],
      app: '새 버전을 푸시한 뒤 앱을 완전히 닫았다 열면 업데이트돼요.',
      related: ['pages'],
    },

    // ───────── 토큰 · 권한 ─────────
    {
      id: 'token', cat: 'auth', term: '토큰', aka: 'PAT · Personal Access Token · github_pat_…',
      short: '비밀번호 대신 쓰는 "권한이 정해진 출입증"',
      body: [
        '앱이 내 GitHub 계정으로 일하려면 증명이 필요한데, 비밀번호를 주는 대신 토큰을 만들어 줘요. 토큰은 할 수 있는 일(권한)과 쓸 수 있는 레포, 만료일을 정할 수 있고 언제든 지울 수 있어요.',
        '비밀번호처럼 남에게 보여 주면 안 돼요.',
      ],
      analogy: '집 열쇠(비밀번호) 대신 "택배함만 열 수 있고 3개월 뒤 만료되는" 임시 카드키.',
      app: '⚙ 설정에 넣으면 이 폰에만 저장돼요. 레포 코드에는 들어가지 않아요.',
      related: ['fine-grained', 'perm-contents', 'expire'],
    },
    {
      id: 'fine-grained', cat: 'auth', term: 'Fine-grained 토큰', aka: '세분화된 토큰',
      short: '레포·권한을 하나하나 골라서 만드는 안전한 토큰',
      body: ['예전 방식(classic) 토큰보다 필요한 권한만 딱 줄 수 있어서 더 안전해요. GitHub → Settings → Developer settings → Fine-grained tokens에서 만들어요.'],
      related: ['token', 'perm-contents'],
    },
    {
      id: 'perm-contents', cat: 'auth', term: 'Contents 권한', aka: 'Contents: Read and write',
      short: '레포의 파일·커밋을 읽고 쓰는 권한 (필수)',
      body: ['이게 있어야 파일을 읽고, 커밋을 만들고, 브랜치를 옮길 수 있어요. Patch Pusher에 꼭 필요한 유일한 권한이에요.'],
      related: ['token', 'perm-pr', 'perm-actions'],
    },
    {
      id: 'perm-pr', cat: 'auth', term: 'Pull requests 권한', aka: 'Pull requests: Read and write',
      short: 'PR을 자동으로 만드는 권한 (선택)',
      body: ['없으면 PR 모드에서 브랜치까지만 올라가고, PR은 "여기서 직접 만들기" 링크로 GitHub에서 눌러야 해요.'],
      related: ['pr', 'perm-contents'],
    },
    {
      id: 'perm-actions', cat: 'auth', term: 'Actions 권한', aka: 'Actions: Read-only',
      short: '배포·Actions 상태를 읽는 권한 (선택)',
      body: ['공개 레포는 이 권한이 없어도 상태가 보여요. 비공개 레포에서 배포 상태까지 보려면 추가해요.'],
      related: ['actions', 'perm-contents'],
    },
    {
      id: 'expire', cat: 'auth', term: '토큰 만료', aka: 'expiration',
      short: '토큰을 쓸 수 있는 기한',
      body: ['만료되면 401 오류가 나요. 새 토큰을 만들어서 ⚙ 설정에 다시 넣으면 돼요. 기존 토큰은 GitHub에서 기한을 연장(regenerate)할 수도 있어요.'],
      app: '만료 7일 전부터 화면 위에 노란 배너가 떠요.',
      related: ['token', 'err-401'],
    },

    // ───────── 오류 메시지 ─────────
    {
      id: 'fb-rules', cat: 'auth', term: 'Firebase 규칙', aka: 'Security Rules · 보안 규칙',
      short: '누가 어떤 데이터를 읽고 쓸 수 있는지 정한 문서',
      body: [
        'Firestore와 Storage에 요청이 올 때마다 서버가 이 규칙을 보고 허용할지 정해요. 웹앱은 코드가 공개되니까, 데이터를 실제로 지켜 주는 건 이 규칙이에요.',
        '규칙은 프로젝트마다 하나예요. 사이트 두 개가 같은 프로젝트를 쓰면 규칙도 같이 써요.',
        '같은 문서에 맞는 규칙이 여러 개면, 하나만 허용해도 허용돼요.',
      ],
      analogy: '건물 입구의 출입 명단. 문(코드)은 누구나 볼 수 있어도, 명단에 맞는 사람만 들어가요.',
      app: '위쪽 방패 버튼에서 고쳐요. 받은 규칙 파일을 고르거나 붙여넣으면 전체가 한 번에 바뀌어요. 배포하기 전에 문법을 검사하고 바뀐 줄을 보여줘요. 이전 버전으로 되돌릴 수도 있어요.',
      related: ['oauth-client', 'deploy'],
    },
    {
      id: 'oauth-client', cat: 'auth', term: 'OAuth 클라이언트 ID', aka: 'Client ID · 구글 로그인',
      short: '구글 로그인 화면에서 "어떤 앱인지" 알려 주는 이름표',
      body: [
        '비밀번호가 아니라서 이 값만으로는 아무것도 할 수 없어요. 같이 나오는 보안 비밀번호(secret)는 웹앱에 넣으면 안 되고, 이 앱에서는 필요도 없어요.',
      ],
      app: '클라이언트 ID는 이 기기에 저장돼요. 로그인 토큰은 앱을 닫거나 약 1시간이 지나면 없어져요.',
      related: ['fb-rules', 'token'],
    },
    {
      id: 'err-401', cat: 'error', term: '401', aka: 'Unauthorized',
      short: '토큰이 틀렸거나 만료됨',
      body: ['토큰을 다시 복사해서 넣거나, 만료됐으면 새로 만들어요.'],
      related: ['token', 'expire'],
    },
    {
      id: 'err-403', cat: 'error', term: '403', aka: 'Forbidden',
      short: '토큰은 맞는데 그 일을 할 권한이 없음',
      body: ['토큰에 Contents 쓰기 권한이 있는지, 이 레포가 토큰의 레포 목록에 들어 있는지 확인해요. 브랜치 보호 때문일 수도 있어요.'],
      related: ['perm-contents', 'protection'],
    },
    {
      id: 'err-404', cat: 'error', term: '404', aka: 'Not Found',
      short: '레포·브랜치를 못 찾음 (또는 토큰이 그 레포를 볼 수 없음)',
      body: ['GitHub는 권한이 없는 비공개 레포도 "없다(404)"고 답해요. 토큰의 Repository access에 이 레포를 넣었는지 확인해요.'],
      related: ['token', 'repo'],
    },
    {
      id: 'err-422', cat: 'error', term: '422', aka: 'Unprocessable',
      short: 'GitHub가 요청 내용을 거부함',
      body: ['주로 "그 사이 브랜치가 바뀜", "같은 이름의 브랜치가 이미 있음", "브랜치 보호" 때문이에요. 메시지를 읽고 다시 시도해요.'],
      related: ['protection', 'branch'],
    },
    {
      id: 'err-moved', cat: 'error', term: '그 사이에 브랜치가 바뀌었어요', aka: '푸시 경합',
      short: '내가 올리는 동안 다른 커밋이 먼저 올라옴',
      body: ['남의 커밋을 덮어쓰지 않으려고 멈춘 거예요. 아무것도 바뀌지 않았으니 그냥 다시 푸시하면 돼요.'],
      related: ['push', 'force'],
    },

    // ───────── 이 앱 화면 ─────────
    {
      id: 'badges', cat: 'app', term: 'A · M · D · R 아이콘', aka: '파일 변경 종류',
      short: '파일이 어떻게 바뀌는지 한 글자로',
      body: [
        'A (초록) = 추가(Added) — 새 파일',
        'M (노랑) = 수정(Modified) — 내용이 바뀜',
        'D (빨강) = 삭제(Deleted) — 파일이 지워짐',
        'R (보라) = 이름 변경(Renamed) — 아래에 ← 원래 경로가 보여요',
        '+x = 실행 권한이 생김, BIN = 바이너리 파일, +3 −1 = 추가 3줄·삭제 1줄',
      ],
      related: ['diff', 'binary'],
    },
    {
      id: 'recommend', cat: 'app', term: '레포 자동 추천', aka: '파일 일치',
      short: '패치에 나온 파일이 실제로 있는 레포를 찾아 줌',
      body: ['패치가 고치려는 파일 경로를 최근 레포 12개와 비교해요. 전부 맞으면 자동으로 그 레포를 고르고 "✓ 파일 일치"가 붙어요. 새 파일만 추가하는 패치는 비교할 게 없어서 추천을 안 해요.'],
      related: ['repo'],
    },
    {
      id: 'steps', cat: 'app', term: '확인 → 적용 → 커밋 → 푸시', aka: '진행 단계',
      short: '푸시 버튼을 누른 뒤 일어나는 일',
      body: [
        '확인: 브랜치의 최신 상태와 파일 목록을 가져와요.',
        '적용: 패치가 전부 깔끔하게 들어가는지 미리 계산해요. 여기서 하나라도 안 맞으면 멈춰요.',
        '커밋: GitHub에 커밋을 만들어요. (아직 브랜치에는 안 붙음)',
        '푸시: 브랜치를 새 커밋으로 옮겨요. 이 순간 실제로 반영돼요. PR 모드면 새 브랜치와 PR을 만들어요.',
      ],
      related: ['commit', 'push', 'conflict'],
    },
    {
      id: 'undo', cat: 'app', term: '되돌리기', aka: 'undo',
      short: '방금 푸시한 걸 없던 일로 — 브랜치를 푸시 전으로',
      body: ['브랜치를 푸시하기 전 커밋으로 다시 옮겨요. 그 사이 다른 커밋이 올라왔으면 그걸 지우게 되니까 실행하지 않아요. 푸시 후 24시간 동안 맨 위 "최근 푸시" 카드에서도 할 수 있어요.'],
      related: ['force', 'vs-undo-delete'],
    },
    {
      id: 'queue', cat: 'app', term: '오프라인 대기열', aka: 'queue · 대기 중인 푸시',
      short: '인터넷이 없을 때 눌러 둔 푸시를 모아 두었다가 연결되면 올리는 곳',
      body: [
        '지하철처럼 인터넷이 끊긴 상태에서 푸시를 누르면, 확인 창의 버튼이 "대기열에 넣기"로 바뀌어요. 넣어 두면 화면 맨 위 "대기 중인 푸시" 카드에 쌓여요.',
        '인터넷이 다시 연결되는 순간 순서대로 자동으로 올려요. 앱이 꺼져 있었다면 다음에 열 때 올려요.',
        '올리다가 패치가 안 맞으면(충돌) 그 항목만 "실패"로 남겨 두고 다음 걸 계속 올려요. 실패한 건 다시 시도하거나 ✕로 뺄 수 있어요.',
      ],
      analogy: '우체통에 편지를 넣어 두면 집배원이 올 때 가져가는 것.',
      related: ['push', 'conflict'],
    },
    {
      id: 'ios', cat: 'app', term: '아이폰 단축어', aka: 'Shortcuts · 공유 시트',
      short: '아이폰에서 공유 버튼으로 패치를 이 앱에 넘기는 방법',
      body: [
        '아이폰(iOS)은 웹앱을 공유 메뉴에 올릴 수 없어요. 대신 단축어 앱으로 "Patch Pusher" 단축어를 하나 만들어 두면, 공유 → Patch Pusher로 패치를 클립보드에 담아 줘요.',
        '그다음 이 앱을 열고 "클립보드에서 붙여넣기"를 누르면 끝이에요. 만드는 법은 ⚙ 설정 아래 "아이폰에서 공유로 보내기"에 단계별로 있어요.',
      ],
      app: '링크 방식(방법 B)도 있어요. 주소 끝 #patch= 뒤에 패치를 담아 열면 바로 불러와요.',
      related: ['pwa', 'patch'],
    },
    {
      id: 'history', cat: 'app', term: '푸시 기록', aka: '🕘',
      short: '이 폰에서 올린 것 + GitHub 전체(PC 포함) 최근 커밋',
      body: [
        '"이 폰에서" 탭: 이 폰의 Patch Pusher로 어느 레포·브랜치에 언제 무엇을 올렸는지, 되돌렸는지 보여 줘요. 이 폰에만 저장되고, "기록 지우기"를 해도 GitHub에는 영향 없어요.',
        '"GitHub 전체" 탭(PC 포함): 최근 14일 동안 내 레포들(기본 브랜치)에 올라온 커밋을 날짜별로 모아 보여 줘요. 📱는 이 폰에서 올린 것, 💻는 PC나 다른 곳에서 올린 것이에요. 위쪽 버튼으로 골라 볼 수 있어요.',
      ],
      related: ['undo'],
    },

    // ───────── 헷갈리는 짝 ─────────
    {
      id: 'vs-commit-push', cat: 'vs', term: '커밋 vs 푸시',
      short: '커밋 = 기록 만들기, 푸시 = 그 기록을 GitHub에 올리기',
      body: [
        'PC에서는 커밋만 하면 내 컴퓨터에만 있고, 푸시해야 GitHub에 올라가요.',
        'Patch Pusher에서는 버튼 한 번에 둘 다 해요.',
      ],
      related: ['commit', 'push'],
    },
    {
      id: 'vs-push-pr', cat: 'vs', term: '바로 푸시 vs PR',
      short: '바로 푸시 = main에 즉시 반영 / PR = 따로 올리고 확인 후 합치기',
      body: [
        '바로 푸시: 빠르고 간단. 혼자 쓰는 레포, 확실한 변경에 좋아요. 대신 잘못되면 바로 사이트에 반영돼요(되돌리기로 복구).',
        'PR: 새 브랜치에 올리고 "합쳐 주세요" 글을 열어요. 바뀐 내용을 GitHub에서 한 번 더 보고 Merge 버튼을 눌러야 반영돼요. 팀 프로젝트나 큰 변경에 좋아요.',
      ],
      related: ['push', 'pr', 'merge'],
    },
    {
      id: 'vs-undo-delete', cat: 'vs', term: '되돌리기 vs 브랜치 삭제',
      short: '바로 푸시를 취소 = 되돌리기 / PR 모드를 취소 = 브랜치 삭제',
      body: [
        '바로 푸시했으면 main 같은 기존 브랜치가 움직였으니, 원래 자리로 "되돌리기".',
        'PR 모드였으면 기존 브랜치는 처음부터 안 바뀌었으니, 새로 만든 브랜치만 "삭제"하면 끝이에요. 열려 있던 PR도 자동으로 닫혀요.',
      ],
      related: ['undo', 'branch', 'pr'],
    },
    {
      id: 'vs-pull-pr', cat: 'vs', term: 'pull vs Pull Request',
      short: '이름만 비슷하고 전혀 다른 것',
      body: [
        'git pull: GitHub의 최신 내용을 내 컴퓨터로 받아오는 명령.',
        'Pull Request(PR): "내 변경을 합쳐 주세요"라는 GitHub 게시글.',
      ],
      related: ['pull', 'pr'],
    },
    {
      id: 'vs-am-apply', cat: 'vs', term: 'git am vs git apply',
      short: 'am = 커밋까지 만들어 줌 / apply = 파일만 고침',
      body: [
        'git am: 패치의 커밋 메시지·작성자를 살려서 커밋까지 만들어요.',
        'git apply: 파일 내용만 바꾸고 커밋은 안 해요. 직접 git commit 해야 해요.',
        'Patch Pusher는 git am처럼 동작해요.',
      ],
      related: ['git-am', 'patch'],
    },
    {
      id: 'vs-git-github', cat: 'vs', term: 'Git vs GitHub',
      short: 'Git = 기록 도구(프로그램) / GitHub = 그 기록을 올려 두는 사이트',
      body: ['Git은 인터넷 없이도 내 컴퓨터에서 돌아가요. GitHub는 Git 레포를 온라인에 보관·공유·배포하는 서비스예요.'],
      related: ['git', 'github'],
    },
  ];

  root.Glossary = { CATEGORIES, TERMS };
})(typeof self !== 'undefined' ? self : this);
