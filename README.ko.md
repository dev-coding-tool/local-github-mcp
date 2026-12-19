# local-github-mcp

[English](README.md) · **한국어**

기존 로컬 클론 하나를 대상으로 AI 에이전트에 Git 도구 13개를 제공하는 stdio MCP 서버입니다. stdio MCP를 지원하는 사내 에이전트가 있고 외부 패키지 설치가 제한된 **GitHub Enterprise** 팀을 주 대상으로 하며, GitHub.com도 지원합니다.

에이전트가 실행되는 환경에 Node.js와 Git이 있으면 JavaScript 파일 하나로 실행할 수 있습니다. npm 패키지, 별도 웹 서비스, GitHub API 키는 필요 없습니다.

**기본 모드는 읽기 전용입니다.** 권한을 켠 뒤 충돌 없이 cherry-pick하면 로컬 커밋이 생성됩니다. 충돌을 해결한 경우에는 변경을 검토할 수 있도록 작업 트리에 남깁니다. Push는 별도 호출입니다.

GitHub, Inc.와 제휴하지 않은 비공식 프로젝트입니다.

## 설치

1. stdio MCP 클라이언트를 실행할 환경에 [Node.js](https://nodejs.org/) 22 이상과 [Git](https://git-scm.com/downloads)을 설치합니다. 해당 환경에서 `node --version`과 `git --version`을 실행합니다. Node 24와 Git for Windows 2.56에서 테스트했습니다. Cherry-pick 미리보기에는 `--write-tree`, `--merge-base`, `-Xno-renames`를 지원하는 [merge-tree](https://git-scm.com/docs/git-merge-tree)가 필요합니다. 미리보기가 지원되지 않으면 작업을 중단합니다.
2. 커밋이 하나 이상 있고 로컬 브랜치가 체크아웃된 신뢰할 수 있는 전체 클론을 사용합니다. `git rev-parse --show-toplevel`로 저장소 루트를 확인합니다. 커밋을 허용하기 전에 Git 사용자 이름과 이메일을 설정합니다. 부분 클론이나 `hook.*` 설정이 있으면 요청을 거부합니다. Sparse checkout, 서브모듈 변경, 사용자 지정 병합 드라이버가 없는 일반 작업 트리를 사용합니다.
3. GitHub에서 신뢰할 수 있는 리비전의 `local-github-mcp.js`를 열고 **Raw**를 눌러 UTF-8 파일로 저장합니다. 스크립트는 `C:/tools/local-github-mcp`처럼 **대상 작업 트리 밖**의 개인 폴더에 둡니다. 상위 Node 프로젝트가 `.js`를 ES 모듈로 해석하는 위치는 피합니다.
4. 아래 예시를 참고해 스크립트 옆에 `.env.local`을 만들거나, 전체 설정이 들어 있는 [`.env.example`](.env.example)을 복사합니다. 예시 경로와 사용하는 호스트명을 바꿉니다. 파일 이름에 `.txt`가 붙지 않았는지 확인합니다. 스크립트만 복사해 `.gitignore`가 없는 경우에도 설정 파일은 비공개로 보관합니다.
5. `node --check local-github-mcp.js`로 문법을 검사한 뒤 `node local-github-mcp.js`를 실행합니다. 터미널에 출력이 없으면 서버가 줄 단위 JSON-RPC 요청을 기다리는 상태입니다. `{"jsonrpc":"2.0","id":1,"method":"ping"}`을 붙여 넣고 Enter를 눌러 응답을 확인합니다. 클라이언트에 등록하기 전에 Ctrl+C로 종료합니다.

## 설정과 승인

로컬 조회만 하려면 `GIT_REPO_PATH` 한 줄이면 됩니다. macOS나 Linux에서는 `/home/example/work/my-project` 같은 절대 경로를 사용합니다.

```dotenv
GIT_REPO_PATH=C:/work/my-project
```

GitHub Enterprise에서 HTTPS로 pull을 허용하려면 호스트, 프로토콜, pull 권한을 추가합니다.

```dotenv
GIT_REPO_PATH=C:/work/my-project
GIT_MCP_ALLOWED_HOSTS=github.example.com
GIT_MCP_ALLOWED_PROTOCOLS=https
GIT_MCP_ALLOW_PULL=true
```

`github.example.com`을 실제 Enterprise 호스트명이나 `github.com`으로 바꿉니다. 둘 다 사용하면 쉼표로 구분합니다. 인증 정보는 Git Credential Manager 또는 SSH 설정에서 관리합니다.

서버는 스크립트 옆의 `.env.local`에서 권한을 읽습니다. 상속된 환경 변수로 쓰기 권한을 켤 수 없습니다. 설정을 바꾼 뒤에는 서버를 재시작합니다. 줄마다 따옴표 없이 `KEY=value`를 쓰고, 주석은 `#`으로 시작하는 별도 줄에 둡니다. 인라인 주석, 변수 치환, `export`는 피합니다. 알 수 없는 키, 중복 키, 잘못된 불리언 표기가 있으면 시작에 실패합니다.

| 키 | 기본값 | 허용 값과 동작 |
| --- | --- | --- |
| `GIT_REPO_PATH` | 필수 | 클론 루트의 절대 경로. 다른 클론을 지정하면 해당 파일과 이력이 노출될 수 있습니다. |
| `GIT_MCP_ALLOWED_HOSTS` | 비어 있음 | 정확한 DNS 호스트명을 쉼표로 구분합니다. 와일드카드, 포트, URL 스킴은 허용되지 않습니다. 호스트를 추가하면 그 호스트의 다른 저장소도 허용 범위에 들어갑니다. |
| `GIT_MCP_ALLOWED_PROTOCOLS` | `https,ssh` | `https`, `ssh`, 둘 다 또는 빈 값. 빈 값은 두 프로토콜을 모두 비활성화합니다. |
| `GIT_MCP_EXCLUDED_FOLDERS` | 비어 있음 | 폴더 이름이나 루트 기준 상대 경로를 쉼표로 구분합니다. 적용 범위는 아래 보안 설명을 참고하세요. |
| `GIT_MCP_ALLOW_COMMIT` | `false` | `true`이면 선택한 파일의 작업 트리 버전을 커밋합니다. 선택한 파일의 삭제도 포함합니다. |
| `GIT_MCP_ALLOW_CHERRYPICK` | `false` | `true`이면 커밋 하나를 적용합니다. 충돌이 없으면 `GIT_MCP_ALLOW_COMMIT=false`여도 로컬 커밋을 생성합니다. |
| `GIT_MCP_ALLOW_RESOLVE` | `false` | `true`이면 서버가 시작했고 이후 상태가 바뀌지 않은 cherry-pick의 충돌을 해결합니다. 새 cherry-pick을 시작하는 권한과 별개입니다. |
| `GIT_MCP_ALLOW_PUSH` | `false` | `true`이면 브랜치와 그 브랜치에서 도달 가능한 이력을 원격에 게시합니다. |
| `GIT_MCP_ALLOW_PULL` | `false` | `true`이면 원격에서 가져와 현재 브랜치를 fast-forward합니다. 파일과 ref가 바뀔 수 있습니다. 제외 경로를 설정하면 차단됩니다. |
| `GIT_MCP_ALLOW_CHECKOUT` | `false` | `true`이면 기존 로컬 브랜치로 전환합니다. 제외 경로를 설정하면 차단됩니다. |
| `GIT_MCP_ALLOW_ABORT` | `false` | `true`이면 서버가 시작했고 이후 상태가 바뀌지 않은 진행 중인 cherry-pick을 취소합니다. |

모든 쓰기 호출에는 JSON 불리언 `"confirm": true`도 필요합니다. **에이전트가 이 값을 전달할 수 있으므로 사람의 승인은 클라이언트의 호출별 승인 프롬프트에서 받으세요.** 승인할 때 경로, 브랜치, 해시를 확인하고 필요한 권한만 켭니다. 스크립트와 설정 파일은 에이전트가 편집할 수 없는 위치에 둡니다. 에이전트에 범용 셸 접근 권한이 있으면 이 MCP의 통제를 우회할 수 있습니다.

## 인증

로컬 조회에는 원격 로그인이 필요 없습니다. 네트워크 작업은 MCP 클라이언트와 같은 OS 계정으로 인증합니다. Push나 pull을 켜기 전에 원격 연결을 직접 확인하세요. 프로젝트 파일, URL, 도구 인자에 비밀번호, 토큰, 개인키, 인증 헤더를 넣지 마세요.

- **HTTPS** — 조직 환경에 맞게 [Git Credential Manager](https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git)를 설치하고 설정합니다. 원격 URL은 `https://github.example.com/team/project.git` 같은 형식을 사용합니다. 클론에서 `git ls-remote origin HEAD`를 직접 실행하고 브라우저 로그인과 필요한 SSO를 마친 뒤, 터미널 프롬프트 없이 연결되는지 확인합니다.
- **SSH** — 공개키를 원격 호스트에 등록하고 신뢰하는 로컬 SSH 에이전트에서 개인키를 잠금 해제합니다. `git@github.example.com:team/project.git` 또는 `ssh://git@github.example.com/team/project.git`을 사용합니다. 호스트 지문을 관리자에게 확인한 뒤 `ssh -T git@github.example.com`으로 연결을 테스트합니다. 클라이언트가 SSH 에이전트에 접근할 수 있는지도 확인합니다. Enterprise에서 다른 SSH 사용자 이름이나 사용자 지정 포트가 필요하면 가능한 경우 HTTPS를 사용합니다. [GitHub SSH 연결 테스트](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/testing-your-ssh-connection)

이름이 지정된 원격에 표준 `owner/repository` URL을 하나만 등록하세요. 저장된 URL과 Git이 실제로 해석한 URL이 일치해야 합니다. 별도 전송 대상, URL 재작성, 사용자 지정 전송 방식, 명시적 포트, 자격 증명이 든 URL, 쿼리 문자열, 구성된 프록시, 추가 HTTP 헤더는 지원 범위에서 제외됩니다. 일부 설정은 다른 원격에 적용되더라도 요청을 차단합니다. 조직의 보안 정책을 유지하고 호환되는 신뢰할 수 있는 Git 설정을 사용하세요.

## MCP 클라이언트에 등록

`~/.codex/config.toml`에 다음 항목을 추가하고 스크립트 경로를 바꿉니다. [Codex MCP 설정](https://developers.openai.com/codex/mcp)

```toml
[mcp_servers.local-github-mcp]
command = "node"
args = ["C:/tools/local-github-mcp/local-github-mcp.js"]
default_tools_approval_mode = "prompt"
```

`mcpServers` JSON 객체를 사용하는 클라이언트라면 기존 설정에 다음 항목을 합칩니다.

```json
{
  "mcpServers": {
    "local-github-mcp": {
      "command": "node",
      "args": ["/home/example/tools/local-github-mcp/local-github-mcp.js"]
    }
  }
}
```

클라이언트를 재시작한 뒤 `git_status`를 호출합니다. 쓰기를 허용하기 전에 반환된 브랜치와 HEAD가 의도한 저장소와 일치하는지 확인합니다. 데스크톱 클라이언트가 Node를 찾지 못하면 `command`에 Node 실행 파일의 절대 경로를 넣고, 클라이언트의 신뢰할 수 있는 PATH에 Git이 있는지 확인합니다.

## 도구 목록

예시는 `tools/call`의 `arguments` 객체입니다. 경로, 해시, 브랜치 이름을 직접 확인한 값으로 바꾸세요. 쓰기 예시는 호출별 승인을 전제로 합니다. Windows에서도 저장소 기준 상대 경로에 슬래시(`/`)를 사용합니다.

| 도구 | 인자 예시 | 동작 |
| --- | --- | --- |
| `git_status` | `{}` | 브랜치, HEAD, 조회 가능한 경로, 인덱스와 작업 트리 상태, 충돌과 보류 파일을 표시합니다. |
| `git_diff` | `{"path":"src/app.js","staged":false}` | `path`를 생략하면 조회 가능한 추적 파일의 전체 변경을 표시합니다. `staged: true`이면 인덱스를 조회합니다. 최대 256 KiB입니다. |
| `git_branch_list` | `{}` | 로컬 브랜치를 나열합니다. |
| `git_log` | `{"count":10,"keyword":"fix"}` | 최근 커밋을 표시합니다. 키워드를 주면 커밋 메시지에서 해당 문자열을 검색합니다. 개수는 1~100, 기본값은 20입니다. |
| `git_commit` | `{"message":"Fix search","files":["src/app.js"],"confirm":true}` | 명시적으로 선택한 추적 파일만 커밋합니다. 다른 파일의 스테이징 상태는 유지합니다. Cherry-pick으로 생긴 새 파일은 아래 절차를 참고하세요. |
| `git_push` | `{"remote":"origin","branch":"topic","confirm":true}` | 로컬 브랜치 하나를 이름이 같은 원격 브랜치에 강제 옵션 없이 push합니다. |
| `git_pull` | `{"remote":"origin","branch":"main","confirm":true}` | 지정한 원격 브랜치에서 가져와 현재 브랜치를 fast-forward합니다. 이력이 갈라졌거나 Git이 무시하는 로컬 파일을 덮어써야 하면 업데이트를 중단합니다. 이때 fetch가 이미 ref를 갱신했을 수 있습니다. |
| `git_checkout` | `{"branch":"topic","confirm":true}` | 기존 로컬 브랜치로 전환합니다. 브랜치 생성과 강제 전환은 지원 범위에서 제외됩니다. |
| `git_cherrypick` | `{"commit":"a1b2c3d","confirm":true}` | 부모가 하나인 로컬 커밋을 전체 객체 ID 또는 로컬에서 유일한 7자리 이상의 16진수 접두사로 지정해 적용합니다. |
| `git_conflict_hunks` | `{"path":"src/app.js","contextLines":6,"offset":0,"limit":5}` | hunk ID와 내용 해시를 페이지로 반환합니다. 문맥은 0~30줄, 페이지당 hunk는 1~10개입니다. 다음 페이지에는 `nextOffset`을 사용합니다. |
| `git_conflict_detail` | `{"path":"src/app.js"}` | 작은 충돌 파일의 작업 트리 내용과 해시, base, ours, theirs를 표시합니다. |
| `git_conflict_resolve` | `{"strategy":"theirs","confirm":true}` | 들어오는 변경을 우선 적용하거나 검증된 수동 교체 내용을 사용해 현재 충돌을 모두 해결합니다. |
| `git_cherrypick_abort` | `{"confirm":true}` | 서버가 시작했고 이후 상태가 바뀌지 않은 진행 중인 cherry-pick을 취소합니다. 충돌 해결 후에는 사용할 수 없습니다. |

원격과 브랜치를 생략하면 `origin`과 현재 브랜치를 사용합니다. 브랜치 이름에는 단순한 ASCII 문자를 사용하세요. 조회 가능한 충돌 파일이 하나일 때는 충돌 조회의 `path`를 생략할 수 있습니다. 알 수 없는 인자나 잘못된 자료형은 거부합니다.

## Cherry-pick 절차

1. `git_status`를 확인하고 추적 파일의 변경이나 스테이징 내용을 직접 정리합니다. 적용할 커밋을 로컬에서 확인한 뒤 `GIT_MCP_ALLOW_CHERRYPICK`을 켜고 서버를 재시작합니다. 검토한 해시로 `git_cherrypick`을 호출합니다.
2. **충돌이 없는 경우** — `committed`와 새 로컬 커밋 해시를 반환합니다. 같은 이벤트 핸들러처럼 반복되는 코드가 중복될 수 있는 경우를 감지하기 위해 겹치는 파일의 Git 병합 결과를 공통 base 기준으로 재구성한 결과와 비교합니다. `manual_review_required`이면 HEAD, 인덱스, 작업 트리를 그대로 두고 로컬 검토를 요청합니다. 미리보기나 제외 경로가 적용된 cherry-pick은 Git 객체를 남길 수 있습니다.
3. **충돌이 발생한 경우** — `conflict`를 반환하고 cherry-pick을 진행 중인 상태로 둡니다. `git_conflict_hunks`를 확인합니다. 해결을 승인했다면 `GIT_MCP_ALLOW_RESOLVE`를 켜고 `git_conflict_resolve`에 `{"strategy":"theirs","confirm":true}`를 전달합니다. 서버는 공통 base에서 양쪽으로 바뀐 줄을 비교해 겹치는 부분에는 들어오는 변경을 우선하고 독립적인 로컬 변경은 보존합니다. 재구성한 blob도 검사합니다. 줄 단위 휴리스틱이므로 결과를 검토하고 테스트하세요.
4. **복잡하게 겹친 경우** — `manual_required`는 확인 가능한 들어오는 변경을 크기가 제한된 요약으로 보여줍니다. hunk와 변경 내용을 확인하고 모든 충돌에 대한 해결안을 한 번에 제출합니다. 아래 예시는 충돌이 `h1` 하나이고 대상 커밋에서 선언이 추가된 경우입니다. `expectedHash`를 해당 파일의 `contentHash`로 바꾸고 추가된 선언을 교체 내용에 포함합니다.

```json
{
  "strategy": "manual",
  "confirm": true,
  "resolutions": [
    {
      "path": "src/app.js",
      "expectedHash": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      "action": "hunks",
      "hunks": [{"id":"h1","content":"const b = 3;\nshow(a + b);\n"}]
    }
  ]
}
```

`theirs_omitted`는 특정 hunk에서 들어오는 줄이 빠졌거나 대상 커밋이 삭제한 줄이 남았을 때 반환됩니다. `manual_validation_failed`는 제안한 변경을 검증할 수 없을 때 반환됩니다. 두 경우 모두 파일은 그대로 둡니다. 일반 텍스트 충돌에는 `hunks`가 필요합니다. base 또는 ours 스테이지가 없으면 들어오는 텍스트와 동일한 `content`를 전달하는 `write`만 허용합니다. 대상 커밋이 파일을 삭제했다면 `delete`만 허용합니다. 지원 범위 밖의 파일 형식, 바이너리 데이터, 수정된 충돌 스냅샷, 모호한 변경은 로컬 Git으로 처리합니다.

5. **커밋과 게시 전 검토** — `resolved_unstaged`는 HEAD를 유지합니다. 변경된 추적 파일은 unstaged, 새 파일은 untracked 상태로 남습니다. `git_diff`와 `git_status`로 확인하고 미추적 파일은 로컬에서 직접 검토합니다. 승인된 cherry-pick의 새 파일을 포함하려면 커밋 권한을 켜고 `git_commit`에 `{"message":"Apply reviewed fix","files":["src/app.js","src/new.js"],"includeCherryPickNewFiles":true,"confirm":true}`를 전달합니다. cherry-pick과 무관한 새 파일은 거부합니다. Push는 별도로 검토하고 승인받은 뒤 권한을 켜서 지정한 브랜치에 실행합니다.
6. **취소 또는 재시도** — 해결 전에는 승인된 abort로 진행 중인 cherry-pick을 취소할 수 있습니다. 해결 후에는 평소 로컬 검토 및 되돌리기 절차를 사용합니다. 서버는 Git 메타데이터 디렉터리에 브랜치, HEAD, 새 파일을 기록합니다. 추적 파일의 변경을 모두 되돌렸고 기록된 새 파일도 없다면 `stalePendingRecord`가 `true`가 됩니다. 다음 cherry-pick은 파일 목록이 비어 있는 경우를 포함해 이 오래된 기록만 정리합니다. 새 파일이 남아 있으면 보존을 위해 재시도를 차단합니다.

자동 처리는 로컬에서 수행됩니다. 충돌 파일은 최대 32 MiB, blob 패치는 최대 8 MiB, 충돌 페이지나 상세 응답은 약 96 KiB까지 지원합니다. 너무 큰 hunk는 요약합니다. 서버는 한 프로세스 내의 요청을 순차 처리합니다. 쓰기 중에는 다른 Git 클라이언트나 편집기로 저장소를 수정하지 마세요. 프로세스 종료, 시간 초과, 서명 실패, 디스크 오류가 발생하면 일부 파일 변경, intent-to-add 항목, 또는 완료되지 않은 Git 작업이 남을 수 있습니다. 재시도 전에 로컬에서 `git status`를 확인합니다. 서버는 hard reset을 실행하지 않습니다.

## 제외 경로와 보안 범위

- `GIT_MCP_EXCLUDED_FOLDERS=vault,config/private`를 설정하면 깊이와 관계없이 `vault`와 루트 기준 `config/private`가 일치합니다. 대소문자를 구분하지 않으며 경로 자체도 제외합니다. 절대 경로, 점 경로 구성 요소, 끝의 슬래시를 피하고 고유한 이름을 사용하세요. 링크, 일반 파일이나 디렉터리가 아닌 경로 구성 요소, 특수 pathspec, 제어 문자, Windows 장치 이름, 파일과 디렉터리 간 모호한 변경은 요청을 차단할 수 있습니다. 이름 안의 공백은 지원합니다.
- Status와 충돌 조회는 제외 항목을 숨깁니다. Diff는 NUL로 구분된 경로부터 확인하고 이름 변경 감지, 외부 diff, 텍스트 변환을 끈 뒤 허용 경로만 패치로 조회합니다. 커밋과 충돌 해결은 제외된 경로 선택을 거부합니다. 허용 경로와 제외 경로가 섞인 cherry-pick은 임시 인덱스에 허용 경로만 반영한 트리를 만듭니다. `skipped_excluded_only`는 적용할 수 있는 변경이 없다는 뜻입니다. 제외 경계를 넘는 이동이 의심되면 작업을 차단할 수 있습니다. 제외를 설정하면 pull과 checkout을 차단합니다.
- **제외 설정은 경로를 필터링합니다.** 이미 허용된 파일에 복사된 내용이나 커밋 제목, 브랜치 이름, 설정에 드러난 정보에는 적용되지 않습니다. Git은 내부적으로 저장소 메타데이터를 읽을 수 있고, push는 제외 경로의 내용이 담긴 기존 이력도 전송할 수 있습니다. 전송할 이력을 별도로 검토하고 비밀정보가 든 저장소는 AI 클라이언트에 연결하지 마세요.
- Git은 `execFile`로 실행하며 인자 배열, 허용된 OS 경로 변수, SSH를 쓸 때 사용할 수 있는 에이전트 소켓만 전달합니다. Git 터미널 프롬프트를 끄고 상속된 Git 설정 변수, askpass 프로그램, 토큰, 비밀번호는 전달하지 않습니다. 호출마다 `core.hooksPath=/dev/null`을 설정하고 파일 시스템 모니터와 재귀적 서브모듈 작업을 끕니다. 이 설정은 로컬 검토 훅도 건너뜁니다. 해당 검사가 의무라면 쓰기 권한을 끈 상태로 사용하세요. [Git 프로토콜 제어](https://git-scm.com/docs/git#Documentation/git.txt-GITALLOWPROTOCOL) · [Git 설정](https://git-scm.com/docs/git-config)
- 서버는 사용자의 OS 권한으로 실행됩니다. Git 실행 파일, PATH, 클론, Git 설정, 헬퍼, 필터, 서명 프로그램, SSH 설정, 에이전트, DNS를 신뢰할 수 있어야 합니다. 외부 프로그램은 별도로 실행되거나 통신 경로를 결정할 수 있습니다. 호스트 검사는 최종 네트워크 접속 대상을 보장하지 않습니다. Git의 원본 오류와 전송 출력은 숨기며, 일부 알려진 자격 증명 형식은 탐지해 가립니다. Diff 속 지시문을 포함한 저장소 텍스트는 신뢰할 수 없는 데이터로 취급하세요.
- 일반적인 Git 실패 메시지가 나오면 클라이언트 PATH, Git 버전, 브랜치, 사용자 정보, 원격, 인증 및 권한을 로컬에서 확인합니다. 쓰기를 다시 시도하기 전에 저장소 상태를 점검합니다. 비밀정보를 가리지 않은 진단 출력이나 자격 증명을 채팅에 붙여 넣지 마세요.

## 테스트와 공개 전 확인

개발 환경에서는 프로젝트에 `tests/server.test.js`를 두고 `node --test tests/server.test.js`를 실행합니다. 테스트는 임시 로컬 저장소를 만들고 프로세스 실행 지점에서 네트워크 명령을 모의 실행합니다. Pull 테스트의 fast-forward는 로컬 Git에서 실제로 실행합니다. 실제 인증, 네트워크 전송, Enterprise 정책은 테스트 범위에 포함되지 않습니다.

공개하기 전에 소스의 권리자와 파생 코드의 MIT 재배포 권한을 확인합니다. 필요하면 고용주나 조직의 승인을 받습니다. [LICENSE](LICENSE)의 저작권 표기를 확인하고 필요한 고지를 유지합니다. 공개할 파일과 이력에 비공개 정보가 있는지 확인하고, `.env.local`과 자격 증명은 게시 대상에서 제외합니다.

[MIT 라이선스](LICENSE)가 적용되며 보증과 GitHub 공식 지원은 제공되지 않습니다.
