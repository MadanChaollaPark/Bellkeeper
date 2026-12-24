# Bellkeeper desk

Double-click **index.html** in a current browser. It is the whole desk. Copying just that file works offline. There is no server, external font, telemetry or persistent browser storage. The initial **Local rehearsal** uses the project's fictional CSV fixtures. It has no execution evidence.

## Rebuild

From the project root with Node 22.13+ run `node desk/build.mjs`. No package installation is needed. The script calls `minimize` and `reconcile` from the core, embeds their output and includes the core validator and reconciliation logic for bundle checks. Rebuild after changing core code, fixtures, the HTML template, styles, SVG or app script. Keep real data out of the fixture directory and distributed HTML.

## Review and handoff

- Press **B** for **Explain totals**. See differences in each direction, find cases with zero difference and jump to a case. The slip filter shows groups eligible for follow-up. In a verified protected inbox report, use **Request slip references** for a blank form bound to the case. Keep its contents local. See the [operator procedure](../openclaw/README.md#check-receipts-for-one-group).

- The bar measures matched won as a share of bank deposits. The striped amount is the remaining bank amount. It excludes ledger-only entries. Positive differences point right and negative differences left. Select the difference header to sort.
- Select a row to compare its source records. A reference token only identifies equivalent references within this run. The Matched tab shows exact pairs. Use the magnifying glass to search either list.
- Use **J / K** for next or previous, **F** to flag, **R** to mark reviewed, **/** to search, **E** for evidence and **?** for shortcuts. The language button toggles Korean and English.
- Flags and reviewed marks are mutually exclusive, reversible and held in memory. They change neither totals nor records. Save the handoff before reloading, closing or changing runs.
- **Export handoff** downloads all exceptions, including those outside the current filter, as UTF-8 CSV with a BOM. The language follows the desk. It includes source mode, report hash when available, case and row IDs, amounts, review status and suggested checks. Store it privately. It cannot restore a session.

### Resume the same review

Select **Export handoff → Save marks**. Give the next reviewer the same private HTML and the marks JSON. They can use **Load marks** to restore it. This file contains case IDs, flags, review states and checksums. The desk rejects accidental edits and, for embedded runs, a different ticket even when its totals are identical. The checksum cannot authenticate the sender. Import only from trusted reviewers.

The [judge report](../judge/README.md) adds a receipt trace and policy comparison. When a separate receipt run exists, the CSV also includes the run IDs, additional pairs for the selected case and their report hash. These are extra review columns. The original five exceptions remain visible. A normal imported bundle has no ticket history.

## Inspect a verified run

Use the bridge's **verify** result. The larger raw evidence file in the run directory serves a different purpose. Keep that file with the run for separate host verification.

For a fresh local rehearsal with verification, run the following PowerShell commands from the project root. Set `$mode` to `'openshell'` only with a working OpenShell backend. Use a new run directory each time.

```powershell
$mode = 'local'
$run = Join-Path $env:TEMP ('bellkeeper-' + [guid]::NewGuid())
node bridge/cli.mjs prepare --run-dir $run --mode $mode
if ($LASTEXITCODE) { throw 'Prepare failed' }
node bridge/cli.mjs run --run-dir $run --mode $mode
if ($LASTEXITCODE) { throw 'Run failed' }
$verify = node bridge/cli.mjs verify --run-dir $run --mode $mode
if ($LASTEXITCODE) { throw 'Verification failed' }
$verify | Set-Content -Encoding utf8 -LiteralPath "$run/verify.json"
node desk/bundle.mjs "$run/input.json" "$run/report.json" "$run/verify.json" "$run/bundle.json"
$run
```

Use **Open bundle** to select the resulting UTF-8 `bundle.json` (up to 64 MiB). The evidence inspector opens after import. For an existing verified run, use its directory and repeat only the verify and packaging steps with its original mode. The packager requires a new output path.

For integrations, import `{ bundle }` from `desk/bundle.mjs` in Node and call `bundle(input, report, evidence)` with parsed objects. In the browser call `await window.Bellkeeper.loadBundle(value)` with the resulting plain object. The promise resolves to true on success or false if the operator cancels replacement. Invalid data rejects the promise. Press **E** after a programmatic import.

The desk validates minimized input, recomputes the report, and compares SHA-256 of the bridge's report serialization (two-space indentation, trailing LF). It requires a successful verifier summary with the exact mode and denial list. Local runs have no denials. OpenShell bundles report `donor-read` and `ledger-write` denials. A file can be fabricated. These checks establish consistency only. Authenticate the run independently using the host verifier and original run directory.

## QA

Run `node desk/qa.mjs "PATH_TO_CHROMIUM"` or supply another installed Chromium executable. An optional second argument names an existing folder for three screenshots. The script uses a temporary profile, a fresh **local** fixture run, and a loopback DevTools connection. It checks both languages at eight widths from 320 to 1440 pixels, review shortcuts, search, CSV output, file import, rejection of a changed report and absence of web requests. It needs the repository's bridge and adapter alongside core. It does not exercise the OpenShell runtime.

For a manual check, disconnect the network and reopen the file. The fixture has ₩1,000,000 on each side, ₩700,000 matched in six pairs, five cases and one quarantined memo. E004 still requires review at zero difference. Check that its four rows lack references. Import a separately verified OpenShell bundle, inspect the two reported denials and compare its displayed hash with the verifier's stdout. Return to the rehearsal from the evidence inspector.
