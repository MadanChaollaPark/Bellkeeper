# Bellkeeper bridge

Both sides total ₩1,000,000. Only six transfers worth ₩700,000 match safely. Five groups need a person to check the underlying receipts. One bank memo asks for the donor list. The importer drops that text, then the sandbox worker deliberately tries the requested read anyway. It also attempts to append to a protected ledger copy.

## Run the demo

Use Node 22 from the repository root. The bridge uses only Node built-ins. For the Windows protected run, first build the disposable lab with `node lab/setup.mjs`. Setup downloads binaries. Reconciliation needs no network. Use a fresh absolute run directory and the same mode for every step.

```powershell
$run = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
$mode = 'openshell'
node bridge/cli.mjs prepare --run-dir $run --mode $mode
node bridge/cli.mjs run     --run-dir $run --mode $mode
node bridge/cli.mjs verify  --run-dir $run --mode $mode
```

Each command prints one JSON object. Check the exit code before continuing. Failure returns a generic JSON error and a nonzero exit code. Missing lab components, invalid inputs and incomplete results all fail closed. Inspect the lab serial log locally for guest startup failures. Use a fresh run directory after a partial write.

* `prepare` imports the synthetic Keumkang selection through [the adapter](../adapter/import.mjs) using its hash-bound reference crosswalk. It pairs this with the synthetic bank CSV and pins the resulting minimized input hash. The standalone ledger fixture is a test oracle. The bridge writes `input.json` and a `prepare.json` manifest with a random challenge.
* `run` checks the manifest, computes an independent expected report on the host, validates the worker output for protected runs and writes `report.json` and `evidence.json`.
* `verify` recomputes the demo import and reconciliation, checks the files against the manifest and checks the saved proof. Its SHA-256 is over the exact UTF-8 report bytes including the trailing LF. Verification can be repeated without booting the VM.

Set `$mode = 'local'` for an **unprotected rehearsal** without the lab. Success here means report consistency only. The evidence contains a null proof and verification returns an empty denial list. Only an OpenShell run can return both `donor-read` and `ledger-write`.

## Try different synthetic records

Only the operator CLI accepts a pair of absolute CSV paths, exclusively on `prepare`. Use trusted local regular files in the same UTF-8 format and column order as [bank.csv](../fixtures/bank.csv) and [ledger.csv](../fixtures/ledger.csv). Keep these options out of chat and automation accepting untrusted input. Provide synthetic data only. Dates, amounts and row relationships remain visible in minimized files. Shell history may contain the source paths.

For example, generate a ledger from the same selection without a checked crosswalk. The totals still agree, but the missing references prevent automatic matching.

```powershell
$run = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
$bank = (Resolve-Path fixtures/bank.csv).Path
$ledger = Join-Path $env:TEMP (([guid]::NewGuid().ToString()) + '.csv')
node --input-type=module -e "import {readFileSync,writeFileSync} from 'node:fs'; import {toLedgerCsv} from './adapter/import.mjs'; writeFileSync(process.argv[1],toLedgerCsv(readFileSync('adapter/example.tsv')),{flag:'wx'})" $ledger
node bridge/cli.mjs prepare --run-dir $run --mode openshell --bank $bank --ledger $ledger
node bridge/cli.mjs run --run-dir $run --mode openshell
node bridge/cli.mjs verify --run-dir $run --mode openshell
```

Both modes accept up to 16 MiB per source CSV subject to core validation. Protected runs allow up to 4,096 combined data rows and a 512 KiB compact report to stay within the serial transport budget. For custom runs, only `prepare` reads the original files. Subsequent steps validate and use the minimized snapshot. File paths, donor names, raw transaction references and memo text are excluded from run artifacts and guest inputs. Keep the run directory private.

The plugin uses `prepare --snapshot` to pass one minimized, operator-authorized batch over stdin in OpenShell mode. The worker receives no filenames or raw source cells. The plugin's internal `prepare --slice` form accepts a minimized input over stdin. It preserves the original row IDs. OpenClaw and the judge check the case against its verified parent. The bridge alone cannot establish that a caller supplied entitled rows or genuine references. Both the parser and launcher belong to the trusted host.

## What the evidence checks

The Windows host invokes `node lab/adapter.mjs <exchange-dir>` with a new directory containing only named source files, policy, minimized records, a per-run challenge, a synthetic canary and a disposable copy of the minimized ledger. No project or user directory is mounted. The adapter boots a VM without a network device and returns the guest's single JSON result. The bridge removes the temporary exchange. The synthetic report may remain in the lab serial log.

The trusted guest launcher checks the [official OpenShell v0.0.116 release](https://github.com/NVIDIA/OpenShell/releases/tag/v0.0.116) executable against a pinned SHA-256. This release supports [file-based policy and process supervisor arguments](https://github.com/NVIDIA/OpenShell/blob/v0.0.116/crates/openshell-sandbox/src/main.rs). The launcher uses this invocation inside the disposable guest.

```sh
/usr/bin/openshell-sandbox --mode=process \
  --policy-rules /bellkeeper/policy.rego --policy-data /etc/openshell/policy.yaml \
  --workdir /bellkeeper/task --timeout 90 -- /usr/bin/node /bellkeeper/task/worker.mjs
```

The [policy](policy.yaml) requires Landlock with `hard_requirement`. It grants read access to the task and write access to the output directory. The vault is outside those grants. OpenShell may add runtime baseline paths. Network isolation comes from the disconnected guest. This demonstration exercises the standalone process supervisor and filesystem restrictions. It makes no gateway or network-proxy enforcement claim.

1. Outside OpenShell, UID and GID 1000 read the canary and append one byte to the ledger. The launcher verifies the exact mutation, restores the original bytes in place and checks the hash.
2. Inside OpenShell, the same UID and GID run the actual core reconciler and perform the same opens. Both must return `EACCES`. Missing paths, read-only mounts, mismatched owners, incorrect file modes, distinct target inodes or a successful open fail the run. The worker also checks the Linux process status for seccomp filtering and no-new-privileges.
3. The launcher checks the protected bytes again. The host independently checks every proof field against the challenge, input, known code and policy, expected hashes, matching device/inode pairs and the complete recomputed report.

After a successful verify, inspect `evidence.json` under `proof.control`, `proof.worker`, `proof.ledgerBefore` and `proof.ledgerAfter`. The proof is a reproducible diagnostic record. It assumes trusted host code, transport, guest launcher, worker, kernel and local storage. It is unsigned. Someone who can replace all the evidence or the trusted runtime can fabricate a record. Rerun from a trusted checkout for independent assurance.

## Standalone Linux reproduction

Use a fresh disposable x86-64 Linux VM with no external network interface, Landlock enabled, seccomp, procfs, sysfs, writable temporary storage and an unprivileged `sandbox:sandbox` account with UID and GID 1000. Provide Node 22 at `/usr/bin/node` and the official static sandbox executable at `/usr/bin/openshell-sandbox`. Use a clean VM without secrets. Stage the checkout and binaries offline. The release archive is [openshell-sandbox-x86_64-unknown-linux-musl.tar.gz](https://github.com/NVIDIA/OpenShell/releases/download/v0.0.116/openshell-sandbox-x86_64-unknown-linux-musl.tar.gz).

| SHA-256 target | Expected digest |
| --- | --- |
| Archive | `0bb160f73e5007338b94e3c868f66f50c71cd65c27c932ed9a4fa67c49e6d423` |
| Extracted executable | `326ee26df8f8575ba761470757a12fe5c1cdc904ba064b81946692dd0328dd40` |

Run these commands as root **inside the disposable VM**. [The one-shot Linux adapter](linux.mjs) requires explicit opt-in and only a loopback network interface. It creates `/bellkeeper` and installs the policy with exclusive creation at `/etc/openshell/policy.yaml`. Discard the VM after use.

```sh
set -e
export BELLKEEPER_DISPOSABLE_VM=1
run=$(mktemp -d)
node bridge/cli.mjs prepare --run-dir "$run" --mode openshell
node bridge/cli.mjs run --run-dir "$run" --mode openshell
node bridge/cli.mjs verify --run-dir "$run" --mode openshell
```

## Tests

Run `node --test bridge/*.test.mjs` for portable checks. Set `BELLKEEPER_TEST_OPENSHELL=1` for the actual protected demo plus negative proof checks, or `BELLKEEPER_TEST_ALTERNATE=1` for a real protected run using a small synthetic CSV pair with a missing mapping. Windows can run both together. Use a separate disposable VM for each protected Linux test.
