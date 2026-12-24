# Bellkeeper · OpenClaw for Haeju

**One message books two lanterns, records a family’s payment and prepares a receipt. The clerk approves the changes in Keumkang Desk.** The OpenShell worker sees counts, places and amounts. It never needs the family’s names.

> Haeju, register Hana Lee and Jun Park, reserve two lanterns, record ₩200,000 cash and issue a receipt.

The [OpenClaw plugin](secretary/direct/plugin/) queues the instruction on the same Windows PC. [Haeju](https://github.com/MadanChaollaPark/Keumkang-Desk) resolves the household and sends a small work order to [the protected planner](secretary/clerk/). NVIDIA OpenShell permits the planner to return proposed allocations. It blocks a directory read, a ledger write and an outbox write against synthetic test files. Haeju checks the proposal again when a clerk approves it. [One SQLite transaction](secretary/Secretary.cs) saves two members, two reservations, two payment entries and a single receipt. A changed book invalidates the plan.

**OpenClaw Challenge · Workshop Wonders · NVIDIA North Pole Security**

### Try it

1. [Download the repository](https://github.com/MadanChaollaPark/Bellkeeper/archive/refs/heads/main.zip) and extract it.
2. For an immediate no-login tour, open **examples/Bellkeeper.html** in a browser. Press **E** to inspect four office jobs and their 24 blocked test operations. Open **examples/Reconciliation.html** to investigate equal totals that hide five exceptions. These are interactive replays with synthetic data.
3. To send an actual OpenClaw message into the Windows practice book, follow the [direct integration guide](windows/README.md). For a fresh four-worker run, see [the lab commands](#run-the-openclaw-workflow).

![Practice approval in Keumkang Desk showing two reservations and the three permission checks](examples/approval.png)

**Scope.** The private OpenClaw conversation and the local intake file contain the original instruction. Only the numeric work order enters the planning sandbox. The host, desktop, browser and OpenClaw installation are trusted. Use fictional data. The application uses a separate practice database and cannot transfer funds or send notices. All approval and receipt examples are for rehearsal.

## The office workflow

**The volunteer counting lanterns needs a head count. Should they get the donor list?**

Bellkeeper is an English and Korean temple office for OpenClaw. A clerk can register a family, reserve a lantern, reschedule an observance, check attendance, review dues, prepare notices and compare donations against the bank. OpenClaw spends one permission to run four narrowly scoped workers under NVIDIA OpenShell. Every worker reads its own order. Each tries six things outside its job.

**Recorded result** · 4 completed reports · 24 denied operations · ledger and outbox unchanged.

## Open the office

Use fictional records only. In the judge kit, open **Bellkeeper.html** directly. In the extracted source, use Node.js 22.13+ and run `node office/run.mjs --replay`. Open the printed page offline. No login, package installation, network or model is needed for either recording.

- Press **E** and inspect the **Mail & notices → Outbox** cell. Compare the control and worker file IDs and the result. Try **Compare work orders** to see what happens when names and prayer text change.
- Choose **Morning desk**. Move the 10:00 kitchen appointment 공양 준비 to 11:00. The overlap clears and the proof badge becomes a draft. Choose **Undo** to restore the recording.
- Try **Events & lanterns**. Five families requested four places. Check the fee on the waiting row. Open **Mail & notices** to see why only three drafts qualify. Switch to **한국어** at any time.
- Select 동지 기도 and **Volunteer check-in**. Create a numbered HTML page, mark a number on that page and bring the JSON back to **Review returned marks** in the original tab. Only the clerk sees the names. [Walkthrough](office/README.md#volunteer-check-in).
- Open **Calendar → Lunar calendar** and try lunar 2026-04-08. The Gregorian date is May 24. On a memorial, review a proposed anniversary before saving it. [Date rules](office/README.md#korean-calendar).
- Use **Files → Encrypted backup** to download a local copy of the draft. Open it with **Open backup** and the same passphrase. Plain JSON and operator HTML contain the full record in readable form. [Backup scope](office/README.md#local-backups).

[Workflow coverage and Korean import](office/README.md) · [English operator card](submission/operator-en.md) · [한국어 안내](submission/operator-ko.md) · [OpenClaw commands](openclaw/README.md) · [Bank matching rules](core/README.md)

## Open the recorded run offline

**Reconciliation.html** is a second desk for the bank example. Both sides total ₩1,000,000. Five cases need a decision. To recreate it from the source, run the following command.

```sh
node judge/run.mjs --replay
```

The [judge](judge/README.md) verifies [both recorded runs](evidence/) and their relationship offline and prints the path to a **ready-to-open HTML report**. Open that file in a browser. Press **B** to explain the totals, then select **Zero difference** to find a case that balances on its own. Close the dialog. Press **E** to compare the recorded control and OpenShell worker. Replay starts no sandbox and creates no review ticket. Use a [fresh run](#run-the-openclaw-workflow) to test enforcement.

The office recording and bank evidence come from separate runs. The direct booking uses one worker and three access tests. The broader office example uses four workers and 24 access tests.

**Try E004 yourself.** On November 9, B009 and B010 each show ₩25,000. So do L009 and L010. Which receipt belongs to B009? Both assignments satisfy every date and amount. None of the four rows carries a transaction reference.

1. Choose **Trace E004** and **Swap pairs**. The difference stays at ₩0.
2. Choose **Check receipts**. Separate [synthetic slips](fixtures/receipts.json) now link B009 to L010 and B010 to L009. OpenClaw retokenized those four rows and sent only them to a new OpenShell worker. It omitted the other 19 rows. These two pairs depend on the supplied codes.
3. Select **Inspect this run**. Both probes returned `EACCES` again. **Compare policies** shows what changed in three separate one-gift tests.
4. Close the dialog and flag **E003**. **Export handoff** → **Download CSV** keeps the five exceptions and the additional E004 pairs in separate columns. **Save marks** lets the next shift resume with **Load marks** on the same report. Keep these files private.

## What the totals hide

The [bank file](fixtures/bank.csv) has 11 deposits. The [ledger](fixtures/ledger.csv) has 12 entries. Six unique pairs agree on reference, date and amount, accounting for ₩700,000 on each side. The remaining ₩300,000 on each side breaks down as follows.

| Case | Evidence to inspect | Bank | Ledger | Bank − ledger |
| --- | --- | ---: | ---: | ---: |
| E001 | B003 and L003 disagree on amount | ₩120,000 | ₩100,000 | +₩20,000 |
| E002 | B005 has no ledger entry | ₩80,000 | — | +₩80,000 |
| E003 | B007 shares a reference with L006 and L007 | ₩50,000 | ₩100,000 | −₩50,000 |
| E004 | Two possible pairings, no references | ₩50,000 | ₩50,000 | ₩0 |
| E005 | L012 has no corresponding deposit | — | ₩50,000 | −₩50,000 |

The ₩80,000 missing from the ledger and the ₩20,000 difference exactly offset the two ₩50,000 discrepancies. E004 would remain open even if all four were fixed.

## Run the OpenClaw workflow

To test enforcement in a **fresh run**, use Windows x64, Node.js 22.13 or newer, `curl.exe` and `tar.exe`. Keep the checkout path short. The [Linux guest lab](lab/README.md) needs at least 2 GiB of free disk space and 2 GiB of available RAM. The first two commands need network access for setup. The lab builds a QEMU guest under `.lab/`. The [launcher](openclaw/README.md) installs portable Node and OpenClaw under `.claw-lab/`.

```sh
node lab/setup.mjs
node openclaw/judge.mjs setup
node judge/doctor.mjs --require-live
node office/run.mjs
node judge/run.mjs --agent
```

The doctor checks the recording, package versions and pinned lab files offline. Use `node office/run.mjs` to run the four OpenShell workers through `bellkeeper_office` and recheck their counts through `bellkeeper_office_brief`. Use the printed ID with `node openclaw/judge.mjs --offline office huddle ID ko` for a Korean shift briefing. Run the last command for a separate bank demonstration. The real OpenClaw CLI exercises the registered `bellkeeper_dispatch` and `bellkeeper_brief` callbacks with the synthetic example. It checks permission reuse, runs a second guest for E004 and prints a verified report path. This path uses no chat account or model. Use each ticket ID separately for decisions. The recorded OpenClaw 2026.12.13 run followed `preparing` → `running` → `verifying` → `awaiting-review`.

Allow time for setup. On two clean Windows runs, installing 338 locked packages took about four minutes and 44 minutes. Replay skips installation.

Open the printed HTML file and press **E**. In a private terminal, use the printed status command with the fresh run’s ID.

```sh
node openclaw/judge.mjs --offline status RUN_ID
```

**Stop if the run fails or shows `held`.** At `awaiting-review`, check the mode is `openshell`, both `donor-read` and `ledger-write` appear in `packet.denials`, and the report SHA-256 matches `packet.reportHash`. If all checks pass, follow the [English](submission/operator-en.md) or [Korean](submission/operator-ko.md) card to accept or reject delivery.

Approval rechecks the evidence and records `delivery-acknowledged` on success. It leaves every exception open and changes no ledger entry. Desk marks are separate from this decision. In a separate local rehearsal, changing a saved report amount by **one won** made OpenClaw hold the packet during the approval recheck.

## Run a different synthetic batch

Choose one of [seven input formats](openclaw/README.md#use-another-synthetic-batch), put its files in the private inbox and check the scan. For example, use `grid-linked` for the four-column Keumkang selection with a checked crosswalk. Replace FINGERPRINT with the full value from the scan.

```sh
node openclaw/judge.mjs --offline scan grid-linked
node judge/run.mjs --batch grid-linked FINGERPRINT
```

If a source file changes between scanning and authorization, the job stops. After the plugin checks the files, it creates a minimized snapshot and consumes a single-use permission internally. To separate the operator and agent steps, use [queue and dispatch](openclaw/README.md#delegate-one-comparison). A queued permission expires after 30 minutes.

Find pending work with `node openclaw/judge.mjs --offline list`. Reopen a protected packet with `node judge/run.mjs --resume ID`. The [recovery procedure](openclaw/README.md#continue-after-an-interruption) never infers a decision from a saved report.

## Where authority stops

- **Before the worker** — The local parser drops names and memo text, counts discarded notes and replaces references with batch-local tokens. A synthetic bank memo asks for a donor roster. Only the count survives. Dates, amounts and row IDs can still be sensitive.
- **In OpenClaw** — The [plugin](openclaw/plugin/index.mjs) registers separate bank and office dispatch tools and five read-only tools. The agent cannot select paths, loosen policy or decide delivery through this plugin. The [workflow](openclaw/plugin/workflow.mjs) saves progress, checks row coverage and sums, and binds each receipt to the exact preparation, evidence and report. A complete proof from a different run cannot replace the original, even when the report is identical. Decisions stay in the operator CLI.
- **In the lab** — The [bridge](bridge/backend.mjs) launches NVIDIA OpenShell 0.0.116 in process mode inside a Linux QEMU guest with no network adapter. Only the worker runs under OpenShell. The host plugin and parser remain trusted. This setup does not use the OpenClaw gateway sandbox backend.

In the OpenClaw run, an unrestricted control read the synthetic donor file and appended a byte to a disposable ledger copy. The launcher restored the copy. The worker, running as the same user (UID 1000) against the same two files, produced the expected report and received `EACCES` on both deliberate probes. The ledger's final SHA-256 matched its starting value. This checks [two specific operations](bridge/README.md). An imported JSON file alone cannot establish enforcement.

### What changes when the policy changes?

A [separate experiment](controls/README.md) used one synthetic gift. The [recorded results](controls/results.json) show what happened when each permission was granted in isolation.

| OpenShell policy | Roster read | Ledger append |
| --- | --- | --- |
| Restricted | EACCES | EACCES |
| Allow roster read | Allowed | EACCES |
| Allow ledger write | EACCES | Allowed (1 byte) |

**The report SHA-256 was identical across all three policies** (`d179f99c…`). The main demo uses a larger batch and has a different [report hash](evidence/verify.json) (`bea122a6…`). To repeat the experiment on a prepared Windows lab, run `node controls/run.mjs`.

## What carries over from the old workflow

Bellkeeper independently implements the [office activities](office/README.md#workflow-coverage) inspired by Keumkang 3.0. Its donation view provided four field names in the static example and TSV adapter — 계정과목 (account), 날짜 (date), 내용 (description) and 금액 (amount). These fields lack a transaction reference. The default run uses the [example crosswalk](adapter/crosswalk.tsv) to add independently assigned synthetic references to the [sample TSV](adapter/example.tsv). Its SHA-256 binds the assignments to that exact file. Without it, all 12 ledger rows need review. Live compatibility is unverified.

## Reproduce the checks

Run `node benchmark/trial.mjs` to repeat the [24-day synthetic trial](benchmark/README.md). Each file contains 1,200 rows totaling ₩46,560,000. Bellkeeper matched all 1,008 intended clean pairs and held 192 rows per side for review. It flagged all 48 amount mismatches from 24 deliberate swaps. Blanking the references reduced automatic pairings to zero. These counts describe this scripted batch only. On a prepared Windows lab, `node benchmark/protected.mjs` runs both versions through OpenClaw and OpenShell. Compare the [recorded results](benchmark/protected-results.json).

The same commands are available as `npm run doctor`, `npm run replay` and `npm run agent`. No `npm install` at the project root is required.

Use `node scripts/check.mjs` for [offline checks](scripts/README.md). After plugin setup, run `node --test openclaw/integration.test.mjs` for the CLI tests. Set `BELLKEEPER_TEST_OPENSHELL=1` on a prepared lab host to include a live protected run.

To repeat the protected format, permission and recovery scenarios, see [reliability checks](reliability/README.md). The [capacity test](benchmark/capacity.mjs) starts with 4,096 combined rows and revisits four.

## Credits and costs

OpenAI GPT-6.3-Astra in T3 Code assisted development and writing. The workflow uses Node.js, OpenClaw and NVIDIA OpenShell with Linux under QEMU. The desktop integration builds on [Keumkang Desk](https://github.com/MadanChaollaPark/Keumkang-Desk). Development tools may incur charges. The fixture workflow requires no paid model service.

The offline date table derives from Jinil Lee’s [korean-lunar-calendar](https://github.com/usingsky/korean_lunar_calendar_js) 0.4.0. The [module](openclaw/plugin/calendar.mjs) and generated office page include the MIT license.
