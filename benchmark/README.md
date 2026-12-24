# Bellkeeper synthetic trial

From the project root, run `node benchmark/trial.mjs` with Node.js 22. The script builds two Korean CSVs in memory, calls the real `minimize` and `reconcile` functions, and prints JSON only after both runs pass. [metrics.json](./metrics.json) records the output. No packages, network access, real records or random seed are needed.

## Result for the DEV article

Both synthetic files totaled **₩46,560,000**. A totals check missed 24 swaps of ₩70,000 and ₩80,000. Bellkeeper flagged both sides of each swap as 48 amount mismatches. It matched 1,008 of 1,200 deposits (84%) to the intended ledger rows, covering ₩35,280,000. Removing only the references reduced the match count to zero.

| Run | Verified pairs | Rows in review per file | Review groups |
| --- | ---: | ---: | ---: |
| As generated | 1,008 | 192 | 168 |
| All references blank | 0 | 1,200 | 312 |

**Assumption.** Both exports can carry the same verified, opaque transaction reference. The synthetic `TX-` codes stand in for that upstream identifier. Neither a name nor a date and amount establishes identity. The trial cannot detect a consistently wrong identifier on otherwise identical gifts. The 84% reflects the chosen mix. It estimates neither real-world accuracy nor staff time saved.

## How the checks work

Each of 24 dates has 50 rows per file. The generator labels 42 intended pairs across six denominations, each repeated seven times. The other eight rows on each side include the two swapped amounts, two gifts sharing a reused reference, two indistinguishable ₩25,000 gifts without references, one single unreferenced gift and one transaction with no counterpart. The last two one-sided transactions have the same date and amount but distinct references.

The generator retains the original pair links and expected review groups outside the CSVs. It permutes ledger order before assigning local IDs. Assertions check every matched ID pair and amount, all original review groups and reasons, per-group sums, summary totals and exactly one use of each input row. With all references blank, the script checks for zero matches and the expected counts of ambiguous and single date-and-amount groups. A group can contain many rows, so group counts alone cannot measure workload.

## Repeat through OpenClaw and OpenShell

After the [Windows setup](../README.md#run-the-openclaw-workflow), run `node benchmark/protected.mjs`. Both experiments run in disposable workspaces using installed binaries. No operator inbox or live bank connection is needed. The script compares every report to the core and checks the generation oracle, evidence hash, both file identities, denials and unchanged ledger for each batch.

The [measured output](protected-results.json) records 1,008 pairs with references and zero without. In the second test, removing references makes it impossible to diagnose the specific amount swaps. The zero in its mismatch field means those rows require other forms of review. Each batch includes 2,400 rows across both files. Both fit under the 4,096-row and 512 KiB compact-report limits.

## Test the row limit

On the same prepared Windows host, `node benchmark/capacity.mjs` exercises both the custom inbox and the private receipt form in a disposable workspace. The test creates 2,048 records per side with 1,047 exact pairs, 999 amount mismatches and one ambiguous group. The last two rows of each file form **E1000**. The test opens this case, fills the requested form from synthetic slip data and runs the judge again. Only four rows enter the second guest. Both jobs must return both denials. The test also checks that the parent stays unchanged and the rendered file omits the test names, memo, transfer references, slip codes and decision receipt.

This is a row-limit test. An exception-heavy report can hit the independent 512 KiB compact JSON limit earlier. `node --test test/limits.test.mjs` checks both rejection paths offline.
