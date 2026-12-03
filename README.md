# Firefox MCP

AI가 Firefox의 탭을 읽고, 클릭하고, 입력할 수 있게 해 주는 MCP 서버입니다.
**내가 열어 둔 Firefox에 연결해서 함께 사용할 수 있습니다.**

[Mozilla Firefox DevTools MCP](https://github.com/mozilla/firefox-devtools-mcp) v0.10.7을 바탕으로, 연결 안정성과 **AI·사용자 동시 브라우징(Co-browsing)** 경험을 대폭 개선한 개인 수정본입니다.

## 무엇을 고쳤나요?

### 연결 안정성
- **무한 대기 방지:** WebDriver 명령에 15초 제한을 적용합니다.
- **연결 복구:** 응답하지 않는 연결을 정리하고 다음 요청에서 재접속할 수 있게 합니다. 기존 Firefox에 연결한 경우 브라우저 창은 유지합니다.
- **중복 실행 방지:** 결과를 확인하지 못한 클릭·입력을 자동으로 다시 실행하지 않습니다.
- **프로세스 정리 및 stdout 보호:** 실제 geckodriver를 직접 실행해 고아 프로세스를 줄이고, npm `geckodriver` 다운로드 로그가 `stdout`으로 출력되어 MCP JSON-RPC 스트림을 깨뜨리지 않도록 `stderr`로 우회합니다.

### AI·사용자 동시 브라우징 및 조작 개선
- **확인창(`alert`/`confirm`/`prompt`) 유지:** `--connect-existing` 연결 시 `unhandledPromptBehavior: 'ignore'`를 적용해, AI가 연결된 상태에서도 사용자가 띄운 확인창이 자동 취소되지 않습니다.
- **다이얼로그 상태 조회 (`get_dialog_info`):** BiDi `userPromptOpened`/`userPromptClosed` 이벤트를 구독해 현재 열린 확인창의 메시지와 기본값을 AI가 읽고, 필요 시 `accept_dialog`/`dismiss_dialog`로 처리할 수 있습니다.
- **마우스·폼·대기 도구 확장:**
  - `scroll`: 네이티브 휠 이벤트로 페이지나 특정 요소 스크롤
  - `click_at` 및 `click_by_uid(button)`: 좌표 클릭, 우클릭(`right`), 중간클릭(`middle`), 더블클릭 지원
  - `select_option_by_uid`: `<select>` 드롭다운을 `value`/`label`/`index`로 선택하고 `input`/`change` 이벤트 발생
  - `wait_for`: CSS 셀렉터(`visible`/`attached`/`hidden`), 텍스트, URL 조건을 페이지 내부 폴링으로 대기 (동일 출처 iframe 및 open Shadow DOM 포함)
  - `fill_by_uid`: React/Vue 제어 입력창과 호환되도록 네이티브 value setter + `input` 이벤트로 초기화 후 입력
- **스냅샷·iframe·최적화:**
  - 스냅샷 최대 깊이(`MAX_DEPTH`)를 10 → 25로 확대하고 **open Shadow DOM** 순회와 **`viewportOnly` 옵션**을 추가했습니다.
  - 클릭/호버 시 가시성 대기·스크롤·좌표 계산을 단일 BiDi 호출로 합쳐 왕복(RTT)을 줄였고, 중첩된 동일 출처 iframe 내부 요소의 클릭 좌표를 정확히 보정합니다.
  - `screenshot_page` / `screenshot_by_uid`에 `format: 'jpeg'` 및 `quality`(1–100) 옵션을 추가했습니다.

모든 사이트나 Firefox 오류를 해결하는 도구는 아닙니다. 시간 초과가 발생한 작업은 화면에서 결과를 확인한 뒤 다시 요청하세요.

## 설치

Node.js **20.19 이상**, Firefox, Git이 필요합니다.

```bash
git clone https://github.com/Junyoung1201/firefox-mcp.git
cd firefox-mcp
npm ci
npm run build:moz
```

## Codex에서 사용하기

**1. Firefox를 원격 연결 옵션으로 실행합니다.**

이미 실행 중이라면 먼저 종료한 뒤 실행하세요. 아래는 Linux 기준입니다.

```bash
firefox --marionette --remote-debugging-port
```

자주 사용한다면 Firefox 바로가기의 실행 명령에 위 두 옵션을 추가하면 됩니다.

**2. `~/.codex/config.toml`에 추가합니다.**

`/절대/경로/firefox-mcp`를 실제 설치한 폴더 경로로 바꾸세요. 기존 Firefox MCP 설정이 있으면 해당 항목을 교체합니다.

```toml
[mcp_servers.firefox-devtools]
command = "node"
args = [
  "/절대/경로/firefox-mcp/dist.moz/index.js",
  "--connect-existing",
  "--marionette-port", "2828",
  "--idle-timeout", "60"
]
```

**3. Codex를 재시작하고 요청합니다.**

> Firefox에서 열려 있는 탭 목록을 보여줘.

사용하지 않는 연결은 60초 후 해제하고, 다음 요청에서 다시 연결합니다. 연결된 브라우저의 로그인된 페이지도 접근할 수 있으므로, 사용하는 AI와 작업 범위를 확인하세요.

## 검증

Linux · Firefox 환경에서 단위 테스트 **744개(59개 파일)**, 타입 체크(`typecheck`, `typecheck:tests`), ESLint 검사, `dist/`·`dist.moz/` 빌드를 모두 통과했습니다. 실제 실행 중인 Firefox에 `--connect-existing`으로 연결해 `wait_for`, Shadow DOM·`viewportOnly` 스냅샷, `select_option_by_uid`, `scroll`, `click_at`, JPEG 스크린샷, `get_dialog_info`·`accept_dialog` 동작도 확인했습니다.

```bash
npm run test:unit
npm run typecheck
npm run typecheck:tests
npm run lint
```

전체 도구 목록은 [도구 문서](docs/tools.md), 테스트 방법은 [테스트 문서](docs/testing.md)를 참고하세요.

## 원본과 라이선스

- 원본: [mozilla/firefox-devtools-mcp](https://github.com/mozilla/firefox-devtools-mcp)
- 원본 코드와 이력을 보존한 독립 저장소이며, Mozilla 공식 배포판이 아닙니다.
- 라이선스: [MIT](LICENSE-MIT) 또는 [Apache-2.0](LICENSE-APACHE)
- 이 수정본은 npm에 배포하지 않았습니다. 위의 소스 설치 방법을 사용하세요.
