# Reliability checks with the installed plugin

These Windows x64 tests use a [prepared lab](../README.md#run-the-openclaw-workflow), synthetic records and a new private workspace per invocation. Choose a new output filename for each delayed test. The commands run immediately without their optional final argument. The number of minutes spaces the **starts** of the checkpoints. The last checkpoint adds execution time. Keep the machine awake.

```sh
node reliability/formats.mjs
node reliability/dispatch.mjs dispatch.json 510
node reliability/overnight.mjs overnight.json 555
```

- **Formats** runs six bank inbox formats using the scan fingerprint and the restricted dispatch tool. It checks changed input, empty ledger, Korean legacy bytes, UTF-8 tabs, grid without references, linked grid and a four-row follow-up. Seven successful guests should produce fourteen denials. Reopening a packet must create no extra ticket. The workspace is removed on exit.
- **Dispatch** tests expiry, replacing the files after authorization, racing two attempts to claim one permission, private tool output, both languages and the linked desk. To observe real expiry choose a duration over 300 minutes. A shorter interval uses explicit cancellation when the permission is still valid.
- **Overnight** simulates process exit during a decision, checks lock release, rotates the receipt, tries two alternative supplements, rejects a substituted proof and checks withdrawal of an original. The harness exercises a real SQLite writer lock.

The delayed harnesses retain isolated working files in `.live-lab/`. They write a small result after each checkpoint. Keep working files private. A failed checkpoint stops the test. Counts in different harnesses may overlap. Delivery decisions use disposable test tickets only.

## Office scenarios

```sh
node reliability/office.mjs permits.json 552
node reliability/day.mjs day.json 560
node benchmark/office.mjs
```

Use new output names. The first command spreads 13 checks across a shift. It checks expiry, changed input, a concurrent claim, consent withdrawal, a changed denial witness, a second day and decisions. For runs of 180 minutes or more, the schedule leaves at least 35 minutes before the expiry and concurrency checks. The expiry check uses the earlier permission. The concurrency check creates its own permission immediately before two processes try to use it. Shorter runs cancel a still-valid permission and check that it cannot be used. The second command follows a clerk through a private text change, payment, preference and enrollment corrections and a separate bank comparison. It verifies exactly which worker inputs and results changed. Both use real OpenClaw and OpenShell in isolated disposable test workspaces. Each guest uses the same pinned base image.

The benchmark fills all six tables in one synthetic snapshot, boots one guest, verifies the four reports and checks that private text is absent from the case file. It prints counts and elapsed time. This is a capacity check for the supplied mix, not a production performance guarantee.

## Earlier shift scenario

Run `node reliability/shift.mjs new-results.json` for ten checks without a scheduled delay. Add a final argument such as `460` to spread the start of those checks over that many minutes. Completion time also includes the last check. Choose an unused JSON path.

This restarts the real OpenClaw CLI at each step, using its own disposable workspace and installed runtime. Only synthetic fixtures are used. It opens a protected packet, restarts to request a form, declines a duplicate-ledger recheck and tests a second run with the same report. Substituting a complete proof from that run must put the decision on hold. Later it tests a four-row recheck, withdrawal of an original, blocking a pending follow-up and acknowledgement of linked packets in separate commands.

The output includes elapsed checkpoints and counts, without decision receipts or original paths. Work tickets under the ignored `.live-lab/` remain private. A passing run shows behavior for these cases and this machine. It cannot guarantee production reliability or authenticate a host.
