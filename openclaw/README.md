# Bellkeeper for OpenClaw

This native plugin puts a human review gate between a reconciliation and
acknowledgment of its delivery. The **only** thing `approve` does is record that
the reviewed packet was received. No posting, corrections, auto-matching of
exceptions, ledger edits, or messages are available. No model, account, API key,
Gateway, external channel or paid API is involved.

## Temple office

With the [prepared Windows lab](../README.md#run-the-openclaw-workflow), run `node office/run.mjs`. This starts an official OpenClaw CLI process with the local plugin. It invokes `bellkeeper_office` for one internally minted sample permission, rechecks the result through `bellkeeper_office_brief` and confirms that permission reuse fails. The printed path holds a local office HTML file. The page includes complete synthetic records and uses no external scripts.

For all actions below, prefix the arguments with `node openclaw/judge.mjs --offline office`. Replace uppercase names with local values. Keep the CLI private. Command arguments can be visible in history and process listings.

| Arguments | Effect |
| --- | --- |
| `demo` | Run the synthetic day and return review counts without a receipt |
| `huddle ID en` or `huddle ID ko` | Generate an ordered shift briefing for a verified demonstration only |
| `date solar 2026-05-24`, `date lunar 2026-04-08` or `date leap 2025-06-01` | Read a Korean calendar date locally. The first two examples give the same pair. The third is Gregorian July 25, 2025. |
| `scan` | Check `.claw-lab/inbox/office.json` and return counts and a fingerprint |
| `compare FINGERPRINT` | Issue and consume one permission for that snapshot |
| `queue FINGERPRINT` | Issue a private 30-minute, one-use permission for later dispatch |
| `dispatch PERMIT` or `cancel PERMIT` | Consume or withdraw it. A failed run needs a new permission |
| `status ID` | Recheck a pending or acknowledged report. A pending local report includes a decision receipt |
| `accept ID RECEIPT` or `reject ID RECEIPT` | Acknowledge receipt or decline. An invalid proof or edited source stops acceptance |
| `recover ID` | Place an interrupted, unlocked working case on hold. Review and start over |
| `list` or `prune` | Enumerate local case phases or remove expired unused permissions |

The read-only `bellkeeper_calendar` tool takes exactly `basis` (solar, lunar or leap) and `date` (YYYY-MM-DD). It reads no case files and issues no permissions. Use public dates only in a chat. The [local calendar](../office/README.md#korean-calendar) works offline for family dates. Encrypted backups and their passphrases belong in the operator browser.

A registered authenticated command handler accepts `/bellkeeper office ID ko` or `/bellkeeper office ID en` for demonstration counts only. The integration test calls the handler directly. No messaging service was connected. Use the CLI for inbox details. No agent tool grants authority or changes a delivery decision.

Only the trusted local operator can rejoin work results with names. [Office documentation](../office/README.md) describes field limits, the TSV template and the actual file probes. Office permissions and decisions are separate from all bank commands below. Neither path sends notices, certifies a donation or moves funds.

## Reproduce from the repository root

Start with Node 22.13+ and system `tar` on Windows x64 or Linux x64/arm64.
The first setup downloads a SHA-256 checked Node 24.24.0 distribution, runs
its npm against the committed lockfile with dependency scripts disabled, and
runs the pinned OpenClaw package's own postinstall. Allow several minutes and
space for dependencies. Keep the checkout path short on Windows.

```sh
node openclaw/judge.mjs setup
node openclaw/judge.mjs --offline --help
node openclaw/judge.mjs --offline start local
```

Setup is automatic on the first command unless `--offline` is specified. The
offline switch forbids bootstrap downloads. It is not a network sandbox.
The wrapper launches the real `openclaw.mjs bellkeeper` command with a private
home, state directory, config, cache and explicit plugin allowlist under
`.claw-lab/`. Only the plugin implements the workflow. Use a trusted checkout
and keep this directory private. No global install or edits to existing
OpenClaw profiles are needed.

**Local is an unprotected rehearsal.** For the protected demonstration, first
prepare the separate OpenShell lab as described in the repository instructions,
then run the following on a supported lab host.

```sh
node openclaw/judge.mjs --offline start openshell
```

A failed protected run stops on `held` with a nonzero exit. There is no fallback
to local. The plugin requires the bridge to verify both the donor-read and
ledger-write denials for the protected mode. The local mode requires an empty
list. A negative probe checks the tested operation only.

Read the JSON response. The example totals agree at ₩1,000,000 on each side,
but only ₩700,000 in six pairs matched. Review the five exceptions, including
the duplicate and ambiguous deposits. Each entry lists the affected IDs, both
amounts and a recommended next action. One note was quarantined. The two
16-character values `id` and `receipt` identify this run and the exact packet.
Substitute the actual printed values for ID and RECEIPT below.

```sh
node openclaw/judge.mjs --offline status ID
node openclaw/judge.mjs --offline approve ID RECEIPT
```

To decline delivery, use `node openclaw/judge.mjs --offline reject ID RECEIPT`
instead of approval. Either decision closes this run. Exceptions stay open.
No decision is possible while held. Use a fresh run if a batch changes. See [recovery](#continue-after-an-interruption) for an unfinished ticket. Never reuse a run directory.

## Exercise the agent tools

On a prepared Windows x64 host, `node judge/run.mjs --agent` launches the installed OpenClaw CLI. Its `agent-demo` command issues a sample permission internally, invokes the registered dispatch and brief handlers, then checks that a second dispatch is refused. The judge checks both results, starts a separate four-row worker and prepares one HTML report. It exercises the callbacks directly without connecting an external chat or asking a model to choose tools.

| Interface | Input | What it can do |
| --- | --- | --- |
| `bellkeeper_dispatch` | A single-use `permit` | Start one previously authorized OpenShell comparison and return an ID, phase and probe results. No unprotected mode or arbitrary paths. |
| `bellkeeper_status` and authenticated `/bellkeeper ID` | Sample ID | Show saved status and counts for the bundled sample. |
| `bellkeeper_reviews` | Sample ID | Show sample exception IDs and reasons. |
| `bellkeeper_brief` | Sample ID, optional `language` of `en` or `ko` | Reverify the packet and explain offsetting differences, zero-difference cases and the next checks. |

For the private CLI use `node openclaw/judge.mjs --offline brief ID ko` on a verified original. It shows up to 25 cases ordered by absolute difference. The desk covers the full queue. Suggestions about duplicates or split payments require human investigation. No agent tool can approve, reject, request slips or return an inbox packet.

## Use another synthetic batch

Work with synthetic data in a trusted local directory. Never use real donor or bank records. Place the files below in `.claw-lab/inbox/`. Files must be regular, unlinked files up to 16 MiB each. The combined limit is 4,096 data rows and a 512 KiB compact worker report. Keep related transfers together. Splitting a reference across batches can hide a duplicate.

| Format | Inbox files | Schema |
| --- | --- | --- |
| `strict` | `bank.csv` and `ledger.csv` | UTF-8 Korean, exactly as in the [bank](../fixtures/bank.csv) and [ledger](../fixtures/ledger.csv) samples. |
| `exchange` | Same CSV names | UTF-8 with the flexible headings below. |
| `tabs` | `bank.tsv` and `ledger.tsv` | Same flexible headings with tab separators, UTF-8. |
| `korean-legacy` | Both CSVs | Flexible headings, explicit WHATWG `euc-kr` decoding for both files. |
| `grid` | `bank.csv` and `ledger.tsv` | Strict bank plus the [Keumkang grid](../adapter/example.tsv). All ledger references are blank. |
| `grid-linked` | Grid files plus `crosswalk.tsv` | Same as grid with an [independent reference table](../adapter/crosswalk.tsv) bound to the exact TSV bytes. |
| `office` | `bank.csv` and `office.json` | Strict bank plus active gifts from the [office snapshot](../office/README.md). Only confirmed TX- references with six digits are retained. |

For flexible files, include date and amount. The three remaining headings are optional. Use one vocabulary per file in any column order. Surrounding heading spaces and English case are ignored. Duplicate and unknown columns stop the scan.

| English | Bank | Ledger |
| --- | --- | --- |
| date | 거래일자 | 기장일자 |
| amount | 입금액 | 금액 |
| reference | 거래번호 | 거래번호 |
| name | 입금자명 | 신도명 |
| memo | 메모 | 비고 |

Use year-first dates such as `20261203`, `2026-12-3`, `2026/12/03` or `2026.12.03`. Enter positive whole won, optionally grouped with commas and prefixed with ₩ or suffixed with 원. Quote CSV cells containing commas. References are blank or 4–48 ASCII letters, digits, periods, underscores and hyphens, starting with a letter or digit and containing a nonzero digit. Case and leading zeros matter. Preserve them when exporting. Missing references force review. Names and memo bodies are discarded. One side can have only headings. Two empty sides stop the scan.

For a first example, copy `fixtures/bank.csv`, `adapter/example.tsv` and `adapter/crosswalk.tsv` into a new inbox as `bank.csv`, `ledger.tsv` and `crosswalk.tsv`. Preserve their exact bytes. Scan locally and inspect both row counts and missing-reference counts. Supply the complete printed fingerprint in the next command.

```sh
node openclaw/judge.mjs --offline scan grid-linked
node judge/run.mjs --batch grid-linked FINGERPRINT
```

The fingerprint binds the format and every source byte, including discarded cells. If files changed, scan and inspect again. The second command runs the plugin's `compare` command and writes the checked packet as a private HTML file. It keeps the permission inside the local workflow. For strict files only, the direct `inbox openshell` command also works without a scan. `inbox local` is an unprotected rehearsal. `start` always uses the supplied demo.

## Delegate one comparison

A trusted operator can separate authorization from execution. After inspecting the scan use `node openclaw/judge.mjs --offline queue FORMAT FINGERPRINT`. For the bundled demonstration use `node openclaw/judge.mjs --offline queue demo`. Give only the returned permission to the local dispatch tool through an authorized private context. Treat the permission as a bearer capability. Never paste it into public chat or logs. For a local rehearsal of this step `node openclaw/judge.mjs --offline dispatch PERMIT` invokes the same job. Arguments can appear in history and process listings. Prefer `--batch` for a single terminal session.

Each permission expires after 30 minutes. A private queued job holds the minimized input so replacing files after queueing cannot change what runs. Dispatch claims the permission under a local lock and removes it before starting the worker. A held or interrupted job consumes the permission too. Check `list` before issuing another. Use `cancel PERMIT` to withdraw an unused permission and `prune` to discard expired unused jobs. Neither command removes a review ticket. The operator can use `node judge/run.mjs --resume ID` to open a pending or acknowledged protected result without starting another worker.

## Continue after an interruption

1. Use `node openclaw/judge.mjs --offline list` to find pending tickets. Filters are `pending`, `interrupted`, `held`, `closed` and `all`. To see another page, supply the returned `next` value after the filter. Pages contain up to 50 IDs. Unreadable entries are counted and skipped. No receipt or donation amount appears.
2. Run `node openclaw/judge.mjs --offline list interrupted`. An active job can appear here. First check that the original process stopped. Use `node openclaw/judge.mjs --offline recover ID` once for an abandoned job. An active lock may return busy. Check status before retrying.
3. Incomplete preparation or execution goes on hold. Verified work can return to `awaiting-review` after fresh checks. An interrupted delivery check rotates the receipt and requires a new human decision. Never reuse an old receipt. A hold requires investigation and a fresh job.
4. Use `node judge/run.mjs --resume ID` for a verified protected original or follow-up. Acknowledged packets reopen for inspection. The desk identifies the state of each linked packet at verification time. A reopened page cannot repeat a decision. A rejected or held original blocks the combined view. Load saved desk marks only into the same report. Use the private status command for any later decision.

The original and all supplements share an OS-released SQLite writer lock. Keep the lab on one trusted local filesystem. Only one supplement per original case can be acknowledged. If a process dies after reserving a case, only that exact supplement can complete the reservation. Treat the files in `.claw-lab/` as a unit. Never delete guards or reservations to force a decision.

## Check receipts for one group

The local operator can ask for more evidence on an unresolved group without sending the full batch back to a worker. Only cases with no references, equal counts of 1–32 rows per side and reason `Ambiguous deposits` or `Missing reference` qualify. A reference supplied for a row is a claim by the reviewer. Bellkeeper can check its structure and uniqueness, but cannot authenticate a slip.

1. Use `node openclaw/judge.mjs --offline request ID E004` with the original ticket ID and case ID. The output is a blank JSON form bound to the ticket, case and original evidence. On a pending protected inbox packet you can also download a blank form from the desk.
2. For the bundled fixture, `node openclaw/judge.mjs --offline recheck ID E004` uses the independent synthetic codes in `fixtures/receipts.json`. The [judge command](../judge/README.md) does this automatically in a fresh demo.
3. For a synthetic **inbox** ticket, create `.claw-lab/receipts/` locally. Save the request as UTF-8 JSON at `.claw-lab/receipts/ID-E004.json` using the actual ID and case. Replace only the empty strings with codes like `SLIP-123456` from independent test slips. Each code must appear once on each side. Never guess a reference or reuse the demo's file. Keep the form private.
4. For the inbox, run `node judge/run.mjs --recheck ID E004` to create an offline HTML comparison or use the OpenClaw `recheck` command for JSON. The judge requires a pending or acknowledged original OpenShell ticket. In both paths the CLI revalidates the parent, replaces slip codes with fresh tokens and starts a new worker on just the requested rows.
5. Check the new ticket and the unchanged original separately. Decide on each packet with its own receipt. Rejecting the original prevents a pending recheck from being acknowledged. A decision never adjusts either ledger or removes any case.

## What the plugin checks

1. `prepare` invokes the bridge with a fresh random run directory, recording
   counts and the minimized input hash.
2. `run` invokes the selected worker. `verify` independently checks the
   evidence. The plugin checks the mode and probes, hashes the report bytes,
   compares the returned report, checks totals and row coverage, then queues
   exceptions in a durable ticket at `.claw-lab/tickets/ID.json`.
3. `awaiting-review` survives CLI exit. Approval acquires an exclusive decision
   lock, binds the receipt to the packet, runs `verify` again and rechecks
   the saved report before recording `delivery-acknowledged`. A changed report or a substituted proof from another run
   puts delivery on hold. Preparation and evidence digests are part of the receipt. Each invocation writes only local state. The receipt detects
   mistakes and stale packets. It is neither a secret nor a digital signature.
   Host files, the operator, and the local application installation must be trusted.
4. The authenticated `/bellkeeper ID` command and `bellkeeper_status` and
   `bellkeeper_reviews` tools are read-only. They expose summary or exception
   IDs and reasons for fixture runs. Inbox packets, rechecks and decision receipts are
   excluded. The skill describes safe use in an existing agent environment.
   The judge launcher does not connect any channel or start an agent.

## Tests and captured runs

After setup, run `node --test openclaw/integration.test.mjs`. Set
`BELLKEEPER_TEST_OPENSHELL=1` to include a protected original and recheck on a prepared
host. The suite invokes the official CLI, resumes a ticket, simulates a human
decision, changes a fresh test report by one byte and confirms a hold. It
also tests plugin registrations and read-only handlers directly. No real chat
message is sent. Set `BELLKEEPER_CAPTURE=1` to save each CLI invocation's
arguments, exit status and parsed JSON output in `.claw-lab/captures/cli.json`.
Keep these logs private. See the [sanitized tool response](../evidence/agent.json) from the recorded run.
