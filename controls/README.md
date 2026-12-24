# Does changing one file grant change the outcome?

On Windows x64 with Node 22 and the [offline lab](../lab/README.md) already
installed, run this test from the project root. Allow about 600 MiB of scratch space.

```powershell
node controls/run.mjs
```

The test accepts no arguments. It runs an unchanged copy of the lab adapter in
private scratch space so its serial log stays separate. Each row boots a fresh
offline QEMU guest with NVIDIA OpenShell 0.0.116. The same Bellkeeper worker,
probe, UID/GID 1000 and single synthetic match run in all three guests.

| Test policy | Roster grant | Ledger grant | Roster read | Ledger append |
|---|---|---|---|---|
| Restricted | None | Read only | EACCES | EACCES |
| Roster read | Read only | Read only | ALLOW | EACCES |
| Ledger write | None | Read/write | EACCES | ALLOW (1 byte) |

These test grants apply only to the guest-created files `donors.txt` and
`ledger.json` under `/bellkeeper/vault/`. All other grants stay fixed. Only
an `EACCES` on open counts as denial. The host checks the roster digest,
the exact ledger contents after each probe and the full recomputed report.
Any mismatch fails the command. [Recorded output](results.json) contains
only the decisions and SHA-256 digests for each policy and report.
