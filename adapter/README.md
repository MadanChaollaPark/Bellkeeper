# Bellkeeper · 금강 3.0 기부내용

Offline file adapter for the four visible donation fields. Use synthetic test data only. This demonstrates the file boundary. Live desktop compatibility is unverified. It never opens Keumkang, reads the clipboard, connects to a database or assumes an Excel export.

금강 3.0 기부내용 화면의 네 열을 기준으로 만든 오프라인 변환기입니다. 합성 시험 데이터만 사용하세요. 실제 프로그램과의 호환성은 검증하지 않았습니다. 금강 실행, 클립보드 읽기, 데이터베이스 접속, 엑셀 내보내기 기능이 필요하지 않습니다.

## Try it · 실행하기

Run from the project root with Node.js 22. No package install or network access is needed.  
프로젝트 루트에서 Node.js 22로 실행하세요. 패키지 설치나 인터넷 연결이 필요하지 않습니다.

```sh
node adapter/keumkang.mjs adapter/example.tsv
node adapter/keumkang.mjs adapter/example.tsv --crosswalk adapter/crosswalk.tsv --out ledger-demo.csv
node --test adapter/keumkang.test.mjs
```

1. Print a UTF-8 ledger to stdout with blank references. All 12 ledger rows need review.
2. Create a new UTF-8 file with the synthetic reference assignments. Pair it with [the example bank statement](../fixtures/bank.csv) in Bellkeeper. The result matches [the example ledger](../fixtures/ledger.csv) with six matches and five review cases, including a possible duplicate. Existing files are never overwritten. Use `--out` to avoid shell redirection changing the encoding.
3. Run the tests, including CLI imports through the core's `minimize` and `reconcile` functions.

1. 거래번호를 비운 UTF-8 장부를 표준 출력으로 보냅니다. 12행 모두 확인 대상입니다.
2. 합성 거래번호를 연결한 UTF-8 파일을 새로 만듭니다. Bellkeeper에서 [예시 은행 내역](../fixtures/bank.csv)과 대조하면 [예시 장부](../fixtures/ledger.csv)와 동일하게 6건이 일치하고 중복 의심을 포함한 5건이 검토 대상으로 나옵니다. 기존 파일은 덮어쓰지 않습니다. 셸에서 인코딩이 바뀌지 않도록 파일 저장 시 `--out`을 사용하세요.
3. CLI 출력이 코어의 `minimize`와 `reconcile`을 거치는 과정까지 시험합니다.

## Selection · 원본 선택 영역

Prepare an explicit [synthetic TSV](example.tsv) with the exact header below. Copy the layout into a saved file yourself. The adapter reads only paths you supply.

아래 머리글과 순서를 그대로 사용해 [합성 TSV 예제](example.tsv)처럼 파일을 직접 준비하세요. 변환기는 지정한 입력 파일만 읽습니다.

```tsv
계정과목	날짜	내용	금액
가상 보시금	2026년 11월 1일	합성 기부 01	50,000
```

- Use UTF-8 with optional BOM, LF or CRLF, up to 16 MiB per input and 1–100,000 data rows. Use four unquoted fields per line separated by literal tabs. Omit blank lines, subtotals and embedded tabs or line breaks.
- Supply a valid calendar date such as `2026년 11월 1일`, `2026. 11. 1.`, `2026-11-01`, `2026/11/01` or `20261101`. Use positive whole won such as `50000`, `50,000` or `50,000원`. Each amount and the total must fit a JavaScript safe integer.
- The CSV header is `기장일자,금액,거래번호,신도명,비고`. The last two columns stay empty. Account and description are discarded inside the importer. No references are inferred from free text, amounts or dates. Validation failures report a problem on stderr and exit with status 1 before writing any CSV.

- UTF-8(BOM 선택), LF 또는 CRLF를 사용합니다. 파일당 최대 16 MiB, 데이터는 1~100,000행입니다. 각 행은 따옴표로 감싸지 않은 네 칸으로 구성하고 실제 탭으로 구분합니다. 빈 줄, 소계, 셀 안의 탭과 줄바꿈은 제외하세요.
- 날짜는 `2026년 11월 1일`, `2026. 11. 1.`, `2026-11-01`, `2026/11/01`, `20261101`처럼 유효한 날짜를 입력하세요. 금액은 `50000`, `50,000`, `50,000원`처럼 양의 정수로 적습니다. 개별 금액과 합계는 자바스크립트의 안전한 정수 범위 안에 있어야 합니다.
- CSV 머리글은 `기장일자,금액,거래번호,신도명,비고`입니다. 마지막 두 열은 항상 비웁니다. 계정과목과 내용은 가져오는 단계에서 버립니다. 문구나 금액, 날짜로 거래번호를 추측하지 않습니다. 검증에 실패하면 CSV를 쓰기 전에 표준 오류로 알리고 종료 코드 1을 반환합니다.

## Optional trusted crosswalk · 선택 사항인 거래번호 대응표

Only use a [crosswalk](crosswalk.tsv) from a trusted reviewer who independently verified the exact assignments. Keep it local. At review time, record the SHA-256 of the complete saved selection. This PowerShell command prints the digest.

별도로 각 거래번호를 확인한 신뢰할 수 있는 검토자가 작성한 [대응표](crosswalk.tsv)만 로컬에서 사용하세요. 검토할 때 저장된 원본 파일 전체의 SHA-256을 기록합니다. 아래 PowerShell 명령으로 해시를 확인할 수 있습니다.

```powershell
(Get-FileHash -Algorithm SHA256 -LiteralPath adapter/example.tsv).Hash
```

- Start with `sha256`, a tab and 64 hexadecimal digits on line one. Put `row`, a tab and `reference` on line two. Each following line maps one data row (1 = first row after the header) to `TX-` plus six digits, separated by a tab. Omit unknown rows. Duplicate row numbers fail. Repeated references on different rows are preserved for review.
- The hash checks exact bytes including account, description, ordering, BOM and line endings. It cannot authenticate the reviewer or prove a reference correct. If it fails, return to the reviewed file or verify the assignments again before creating a new crosswalk. Simply replacing the digest can attach references to the wrong rows.

- 첫 줄에는 `sha256`과 64자리 16진수 해시를, 둘째 줄에는 `row`와 `reference`를 탭으로 구분해 적습니다. 이후 각 줄에는 데이터 행 번호(머리글 다음 행이 1번)와 `TX-` 뒤에 숫자 여섯 자리가 붙은 거래번호를 탭으로 구분해 적습니다. 미확인 행은 생략합니다. 같은 행 번호를 두 번 쓰면 실패합니다. 서로 다른 행의 동일한 거래번호는 중복 검토를 위해 그대로 둡니다.
- 해시는 계정과목, 내용, 행 순서, BOM과 줄바꿈을 포함해 파일 전체가 같은지 확인합니다. 작성자의 신원이나 거래번호의 정확성은 보증하지 않습니다. 불일치 시 검토한 원본을 복원하거나 행별 연결을 다시 검증한 뒤 대응표를 새로 작성하세요. 해시만 바꾸면 거래번호가 엉뚱한 행에 연결될 수 있습니다.
