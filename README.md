# qkrtndks32-create.github.io
빌딩 매니저 공식 안내 및 개인정보처리방침

## 입금 목록 앱 (`deposits/`)

아이폰 홈 화면에 추가해 쓰는 보기 전용 웹 앱입니다. PC 프로그램이 구글 드라이브의 `빌딩 매니저/월세`, `관리비`, `공통데이터`에 저장한 최신 파일(`bm-drive-v1`)을 본인 구글 로그인으로 읽습니다. 드라이브에 쓰지 않으며, 저장소와 페이지에는 입금 자료를 넣지 않습니다.

PC에서 **구글 드라이브 업데이트**로 월세·관리비를 저장해야 앱에도 새 입금이 보입니다.

### 구글 로그인 등록

`drive.file` 권한은 Google Cloud 프로젝트별로 적용되므로 PC 프로그램과 같은 `building-manager-drive` 프로젝트에 등록합니다.

1. [클라이언트 만들기](https://console.cloud.google.com/auth/clients/create?project=building-manager-drive)에서 **웹 애플리케이션**을 고릅니다.
2. **승인된 자바스크립트 원본**에 `https://qkrtndks32-create.github.io`를 넣습니다.
3. **승인된 리디렉션 URI**에 `https://qkrtndks32-create.github.io/deposits/`를 넣습니다. 끝의 `/`까지 같아야 합니다.
4. 나온 클라이언트 ID를 `deposits/config.js`에 넣습니다. 클라이언트 보안 비밀번호는 쓰지 않으므로 저장소에 올리지 않습니다.
