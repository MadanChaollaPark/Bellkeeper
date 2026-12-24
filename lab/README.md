# Offline OpenShell lab on Windows

This lab runs Bellkeeper's synthetic fixture through the official Linux
[OpenShell 0.0.116 release](https://github.com/ai-openshell/openshell/releases/tag/v0.0.116).
That release provides a standalone process supervisor with local policy files.
The guest runs the CLI version check and uses `openshell-sandbox --mode=process`
for enforcement. There is no gateway, inference service, Docker daemon or WSL dependency.

## Run from the repository root

Use Windows x64 with Node 22, Windows `curl.exe` and `tar.exe`, at least
2 GiB of free disk space and 2 GiB of available RAM. Setup needs HTTPS access
for about 290 MiB of public downloads. It may need an additional 366 MiB
if Alpine has rotated the standalone kernel. Only setup downloads files.
It extracts the Windows binaries locally without launching installers.

```powershell
node lab/setup.mjs
if ($LASTEXITCODE -ne 0) { throw 'Lab setup failed' }
$run = Join-Path (Get-Location) ('.lab/demo-' + [guid]::NewGuid())
foreach ($step in 'prepare', 'run', 'verify') {
    node bridge/cli.mjs $step --run-dir $run --mode openshell
    if ($LASTEXITCODE -ne 0) { throw "Bellkeeper failed at $step" }
}
(Get-Content -Raw (Join-Path $run 'evidence.json') | ConvertFrom-Json).proof
```

Skip setup on later runs. Use a fresh run directory each time. Verification
should return `verified: true` with both `donor-read` and `ledger-write` denials.
Check `proof.control` and `proof.worker` for the same UID, GID and file IDs.
The control reads the synthetic donor canary and appends one byte to the ledger
copy. The launcher restores the copy in place. The worker should get `EACCES`
on both operations while retaining access to its task and output directory.
The ledger digests before and after should agree.

## How it works

- [Setup](setup.mjs) checks pinned download hashes and extracts portable
  QEMU from the [Windows build archive](https://qemu.weilnetz.de/w64/2026/).
  [Image assembly](image.mjs) creates a deterministic Linux initramfs with
  Alpine BusyBox, Debian runtime libraries, Node 22.24.0 and OpenShell.
- The bridge invokes `node lab/adapter.mjs <absolute-exchange-directory>`.
  Only use the trusted, synthetic exchange that the bridge prepares.
  The adapter adds these files under `/bellkeeper` in a temporary copy of
  the initramfs. The VM has one emulated CPU, 896 MiB RAM, no disk,
  no shared folders, no network interface beyond loopback and no host port.
- [Guest init](init.sh) boots Linux 6.18.60-0-virt, prints the active security
  modules and versions, and starts the [trusted launcher](../bridge/guest.mjs)
  as guest root. The supervisor applies the [policy](../bridge/policy.yaml)
  to the unprivileged worker. The adapter accepts a single JSON result over
  serial after successful guest completion. It writes `result.json` to the
  exchange, then removes the temporary image. The bridge verifies the evidence.
- The proof covers these filesystem operations in this local lab. It assumes a
  trusted host, lab files and guest launcher. It provides no remote attestation,
  gateway audit or OpenShell network-policy test. Keep real records and secrets
  out of the lab.

## Troubleshooting and cleanup

View `.lab/last-serial.log` for the latest VM console, including synthetic
output. A VM run times out after three minutes. Run one lab at a time for
unambiguous logs. If a checksum fails, check the source version and rerun
setup with the pinned artifacts. Avoid running setup during a VM run.
Setup can reuse cached downloads. No daemon remains after the guest powers
off. To reclaim space after saving any evidence you need, delete the local
`.lab` directory. It holds the entire disposable lab and the example runs.
