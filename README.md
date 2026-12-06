# Patch Pusher

폰에서 `.patch` 파일을 GitHub 브랜치에 바로 푸시하는 PWA.

- `git format-patch` 결과(여러 커밋, 한글 제목·파일명, 이름변경·삭제·권한 변경, 줄바꿈 없는 끝) 그대로 커밋 생성
- 커밋 작성자·날짜·메시지는 패치에 적힌 대로, committer는 토큰 계정
- 적용이 하나라도 실패하면 아무것도 바꾸지 않음 (브랜치는 마지막에 한 번, force 없이 업데이트)
- 안드로이드: 설치 후 파일 공유 → Patch Pusher / 아이폰·PC: 파일 선택 또는 붙여넣기
- 미지원: 바이너리 변경, UTF-8이 아닌 텍스트 파일, 서브모듈

## 토큰
GitHub → Settings → Developer settings → Fine-grained tokens →
Repository access(원하는 레포) + Permissions의 **Contents: Read and write**.
토큰은 그 기기의 localStorage에만 저장됨.
