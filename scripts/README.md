# Running Bellkeeper

Use Node.js 22 or newer from the project root. The offline commands need no install, account or network.

```sh
node scripts/demo.mjs
node scripts/check.mjs
```

The demo checks the example TSV and crosswalk against the synthetic CSVs, runs the bridge locally and verifies the saved report. Open `desk/index.html` and load the printed `runs/<id>/bundle.json`. The rehearsal provides no isolation evidence and does not invoke OpenClaw. The optional `--mode openshell` requires a separately prepared lab and fails if verification fails.

For a named destination, use a new directory and a new file. Paths supplied on the command line are relative to your current directory unless absolute.

```sh
node scripts/demo.mjs --run-dir runs/example --out review.json
node scripts/export.mjs --run-dir runs/example --mode local --out second-copy.json
```

For an existing synthetic judge run, replace RUN_ID with the 16-character ID from the OpenClaw workflow.

```sh
node scripts/export.mjs --id RUN_ID --out judge-review.json
```

Only packets awaiting review or acknowledged for delivery can be exported by ID. Export verifies the run again and checks the report against the workflow hash. The JSON includes minimized synthetic input, the recomputed report and a verification summary. Keep the original run under local control for rechecking. The summary itself cannot establish where a run happened. Export changes no review decision.

The offline checks discover Node test files under the project source directories. They omit the installed OpenClaw integration suite and leave the optional live OpenShell test disabled. To exercise the installed CLI after setup, run `node --test openclaw/integration.test.mjs` separately.

The office check uses the same offline test runner. Run `node office/run.mjs --replay` for the bilingual operator page or `node office/run.mjs` after [live setup](../README.md#run-the-openclaw-workflow). The packager requires a verified [office capture](../office/example.json) and pins all three published office samples.

## Source release

```sh
node scripts/package.mjs
```

This writes `dist/bellkeeper.zip` and prints its SHA-256. Use `--out another.zip` for a new destination. The file list in `scripts/package.mjs` is explicit. The release includes source, pinned installer metadata and synthetic examples. If a public capture is present under `evidence/`, the packager rechecks thirteen JSON files covering both linked runs and the tool responses against the synthetic case and the bridge before including them. It excludes installed runtimes, private tickets, working run directories and lab images. The packager rejects links, changed sample hashes and common private path and credential patterns. Review source changes before sharing a release.
