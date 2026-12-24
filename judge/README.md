# Bellkeeper judge

From the project root with Node 22.13 or newer, choose one path.

**Replay the recorded example** with `node judge/run.mjs --replay`. This needs only the checkout. It checks the pinned tool transcript and verifies the six public files for each of `evidence/` and `evidence/recheck/` with the real bridge and checks the recorded ticket and verifier result. It downloads nothing, boots no guest and creates no review ticket.

**Start a fresh run** on the [Windows lab](../lab/README.md). Install the lab and [OpenClaw](../openclaw/README.md) once, then repeat just the last command for each new ticket.

```sh
node lab/setup.mjs
node openclaw/judge.mjs setup
node judge/doctor.mjs --require-live
node judge/run.mjs --agent
```

The doctor checks the recording, package metadata and lab files without starting a job. Use `--json` for structured results. The last command calls `node openclaw/judge.mjs --offline agent-demo`, checks one single-use dispatch, the refused repeat and the brief, asks OpenClaw to recheck E004, independently verifies both results and the relationship between the tickets and writes `.bellkeeper/<id>/index.html`. Replay uses a unique `replay-<id>-…` directory. Neither path starts a server, launches a browser, overwrites a report or falls back to a rehearsal.

Omit `--agent` to use the direct OpenClaw CLI start. Open the printed HTML path. Press **B** to separate offsetting differences from cases with zero difference. The example balances at ₩1,000,000 on both sides but leaves five cases for review. Press **E** to compare the control with OpenShell for the same user and device/inode pairs. The control reads a synthetic canary and appends one byte to a disposable ledger copy. The launcher restores it before the worker runs. Both worker opens must return `EACCES`, and the ledger digest must stay unchanged. These checks establish consistency under a trusted local launcher. They cannot authenticate the machine that made a recording.

Select **Trace E004** → **Swap pairs**. Either date-and-amount pairing balances. **Check receipts** uses the result of a second worker with separate synthetic slip references to link B009 → L010 and B010 → L009. Only four rows of 23 are in its input. **Inspect this run** opens the second proof. **Compare policies** uses the [separate one-gift trials](../controls/README.md). The HTML never starts a worker or changes permissions.

Use **Rehearsal** in the inspector to return to the original sample. Reload to restore the capture. Desk marks stay in memory unless saved. Use **Export handoff** to save or load marks on exactly the same packet. They never decide delivery. For fresh runs only, review the packet in a private terminal with `node openclaw/judge.mjs --offline status <id>`. Use the receipt there for [approval or rejection](../openclaw/README.md). That decision covers packet delivery alone. The judge omits the receipt from its output and the HTML.

Use `node judge/run.mjs --resume ID` to rebuild an intact pending or acknowledged protected report without another worker. Supply the child ID to see both linked tickets. Press **E** to see each packet’s delivery state at verification time. A rejected or held original blocks the linked view. `node judge/run.mjs --batch FORMAT FINGERPRINT` compares a [scanned inbox](../openclaw/README.md#use-another-synthetic-batch) through the dispatch tool.

For your own small **synthetic** example, prepare both inbox CSVs per the OpenClaw guide and run `node judge/run.mjs --inbox`. This starts one guest. To follow up, complete the [receipt form](../openclaw/README.md#check-receipts-for-one-group) and run `node judge/run.mjs --recheck ID E004` with the original ID and eligible case. Protected runs accept at most 4,096 combined rows and 512 KiB of compact report JSON. Keep the report private. It embeds minimized transaction details and the checked proof.

Run `node --test judge/run.test.mjs` for offline checks. A replacement public recording requires reviewing and updating all three SHA-256 pins in `run.mjs`. The tool pin covers the exact agent JSON. Each run pin covers the concatenated original bytes of input, report, prepare, evidence, verify and status JSON in that order, binding the published ticket ID to that particular challenge.
