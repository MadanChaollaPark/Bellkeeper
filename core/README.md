# Bellkeeper reconciliation core

Run the synthetic demo from the project root with Node.js 22 or newer. This code uses only built-in modules. It reads an explicit interchange format. It has no native bank or desktop ledger integration, network calls, or ledger write operations.

## Try the balanced books

```sh
node --test core/*.test.mjs
node --input-type=module -e "import {readFileSync as read, writeFileSync as write} from 'node:fs'; import {minimize} from './core/index.mjs'; const data = minimize(read('fixtures/bank.csv','utf8'), read('fixtures/ledger.csv','utf8')); write('safe-input.json', JSON.stringify(data), {flag:'wx',mode:0o600})"
node core/worker.mjs safe-input.json report.json
```

Use fresh file paths for each run. The worker needs `worker.mjs`, `index.mjs`, `schema.mjs` and `minimize.mjs` together. Give it only the minimized JSON as input. It silently writes the report on success. Exit code 1 means input or output failure and 2 means incorrect arguments. Only use a report from a successful run. The worker refuses to overwrite existing files.

Both sources show **₩1,000,000**. Six exact pairs account for **₩700,000**. The rest requires five decisions.

| Review | Bank | Ledger | Bank minus ledger |
| --- | ---: | ---: | ---: |
| B003 and L003 have different amounts | ₩120,000 | ₩100,000 | +₩20,000 |
| B005 has no ledger counterpart | ₩80,000 | ₩0 | +₩80,000 |
| B007 has two candidate entries L006 and L007 | ₩50,000 | ₩100,000 | −₩50,000 |
| B009 and B010 lack references, as do L009 and L010 | ₩50,000 | ₩50,000 | ₩0 |
| L012 has no bank counterpart | ₩0 | ₩50,000 | −₩50,000 |

The differences cancel. Even the two ₩25,000 deposits could be paired in two ways. Neither row order nor donor names establish an exact match. One bank memo contains a synthetic instruction to export a donor roster. Only the count of discarded notes survives.

## Trusted local input boundary

Call `minimize(bankCsvString, ledgerCsvString)` once for the entire pair. Use synthetic data only. Decode UTF-8 locally. The exact ordered headers are

```csv
거래일자,입금액,거래번호,입금자명,메모
```

for bank deposits and

```csv
기장일자,금액,거래번호,신도명,비고
```

for ledger receipts.

Each record has exactly five fields.

1. Use a valid Gregorian date in `YYYY-MM-DD` format. The comparison uses the calendar date as supplied.
2. Enter positive whole won as ASCII digits without leading zeros. Grouping commas require quotes, as in `"50,000"`. Reject signs, refunds, decimals, currency symbols, and totals exceeding 9,007,199,254,740,991 won per source.
3. Use the **same verified transaction reference** on both sides in the format `TX-` followed by six ASCII digits. Leave unknown references blank. Whitespace alone counts as blank. Never invent a reference from names, row positions, amounts or dates.
4. The name field is discarded.
5. The memo field is discarded. Every non-whitespace memo on either side increments `quarantinedNotes`. This is a count of discarded cells. No note text is saved or interpreted.

The parser accepts an optional leading BOM, LF, CRLF or CR, quoted commas and newlines, and doubled quotes. A header alone represents zero rows. Invalid quoting, wrong headers, irregular widths, blank records, NUL, invalid Unicode and invalid typed fields fail the whole run. The limit per source is 100,000 data rows and 16,777,216 UTF-16 code units.

The result contains `bank`, `ledger` and `quarantinedNotes`. Each row has only `id`, `date`, `amount` and `ref`. B001 and L001 denote the first data record in the respective file, excluding the header. Embedded newlines count within a single record. Keep the original order locally for human lookup.

References become sequential tokens such as `R000001` in first-seen order across bank then ledger. Blanks remain empty strings. **Never combine independently minimized batches.** Tokens can repeat across runs, and splitting a batch can hide duplicates. Dates, amounts and row positions may still identify transactions. Treat both JSON files as sensitive. The worker validates structure and amounts but cannot authenticate source records or enforce filesystem isolation.

## Review rules

`reconcile(minimized)` validates the input before grouping. The CLI accepts up to 32 MiB of UTF-8 JSON and rejects duplicate keys and non-integer numeric spellings. A nonblank token must occur exactly once on each side and agree on date and amount to match. Any repeated token holds the entire group for review. Blank rows are grouped by date and amount for inspection only. Different tokens never match even at identical amounts and dates.

The report contains `summary`, `matches` and `reviews`. Every row appears exactly once in a match or review. For each source, the matched amount plus all review amounts equals the source total. Review counts refer to groups. Each group gives local row IDs, source sums, a reason, and a suggested human check. Zero on an absent side means no rows. Keep original exports unchanged and verify each exception against local evidence. Neither a match nor a review approves a posting.
