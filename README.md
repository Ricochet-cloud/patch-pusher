# Patch Pusher

폰에서 `.patch` 파일을 GitHub 브랜치에 바로 푸시하는 PWA.

- `git format-patch` 결과(여러 커밋, 한글 제목·파일명, 이름변경·삭제·권한 변경, 줄바꿈 없는 끝) 그대로 커밋 생성
- 커밋 작성자·날짜·메시지는 패치에 적힌 대로, committer는 토큰 계정
- 적용이 하나라도 실패하면 아무것도 바꾸지 않음 (브랜치는 마지막에 한 번, force 없이 업데이트)
- 안드로이드: 설치 후 파일 공유 → Patch Pusher / 아이폰·PC: 파일 선택 또는 붙여넣기
- 바이너리 패치(`GIT binary patch`)와 UTF-8이 아닌 파일도 바이트 그대로 적용
- 레포 자동 추천, 새 브랜치+PR, 커밋 메시지 수정, 되돌리기, 배포 상태, 푸시 기록, 토큰 만료 알림
- 미지원: 바이너리 내용이 빠진 diff(`Binary files ... differ`), 서브모듈

## Firebase 규칙
위쪽 방패 버튼 → Firestore·Storage 보안 규칙을 불러와서 수정·검사·배포·되돌리기.

- 처음 한 번: 구글 클라우드에서 Firebase Rules API와 Firebase Management API를 켜고, OAuth 웹 클라이언트를 만들어 클라이언트 ID를 앱에 넣음 (순서는 앱 화면에 있음)
- 파일로 바꾸기·붙여넣기: 규칙 전체면 통째로 교체, `match` 블록이나 함수 몇 개면 같은 자리만 교체 (없으면 추가)
- 컬렉션별 탭에서 하나만 열어 수정·복사·삭제
- 배포 전에 문법 검사와 바뀐 줄 확인, 다른 곳에서 바뀐 규칙이면 경고
- 구글 토큰은 sessionStorage에만 저장 (약 1시간). 서비스 계정 키와 client secret은 쓰지 않음
- 미지원: Realtime Database 규칙

## 토큰
GitHub → Settings → Developer settings → Fine-grained tokens →
Repository access(원하는 레포) + Permissions의 **Contents: Read and write**.
토큰은 그 기기의 localStorage에만 저장됨.
