# Temple office and donation review · Operator card

[한국어](operator-ko.md) · [Setup and sample](../README.md)

**Use synthetic records only.** Keep the files, runs and receipts local. The review desk never edits the original records.

## Start the day

Open **Bellkeeper.html** in the judge kit, or run `node office/run.mjs --replay` and open the printed path. **Reconciliation.html** is the separate bank example below.

1. Check overlapping times and the eight memorial observances. Confirm the dates with the family. Use the date button to set the working day.
2. Choose **Households** for a relative, membership, donation statement or next birthday. Enter Gregorian observance dates.
3. In **Events & lanterns**, resolve number conflicts and the waitlist before collecting fees. Check the assigned number again after changes. Print the draft roll and check in eligible members. Missing prayers stay off the cards.
   - For a volunteer, use **Volunteer check-in** on an event in progress. Keep the office tab open. Only the numbered HTML goes to the helper. Review the returned numbers and confirm attendance in person. Editing or closing the desk invalidates the handoff.
4. Review **Dues & fees**, then **Cashbook → Month close**. Inspect voids and overpayments separately. A draft statement is not a certified receipt.
5. Check contact permission, expiry and shared destinations in **Mail & notices**. Labels and messages are previews. Nothing is sent.
6. Press **E** to inspect a recorded permission check. Local edits clear that evidence. Use **Files → Review changes** and save the snapshot before closing. For a separate test, start a blank workspace and use **Append tables** with the synthetic Korean template.
7. Choose **Calendar → Lunar calendar** to convert a Gregorian, Korean lunar or leap-month date. On a memorial, check the proposed lunar anniversary with the family before saving an appointment. The conversion range is Gregorian 2000–2050.
8. Use **Files → Encrypted backup** to save the current records. Test **Open backup** in a second tab before closing the first. Use a unique passphrase of at least 14 characters and keep it separately. There is no recovery. **Plain JSON** is for local processing and is readable by anyone with the file. Never send a backup or passphrase to chat.

`node office/run.mjs` launches a fresh protected example after setup. For a changed file follow the [office instructions](../office/README.md#use-a-changed-snapshot). Keep operator HTML and JSON private. Receipt decisions apply only to the exact run. For a synthetic shift briefing run `node openclaw/judge.mjs --offline office huddle ID en`. Edit or revoke consent locally and rerun before relying on any old drafts.

## Open one run

From the project root, use `node judge/run.mjs --replay` to check the recorded evidence offline. Open the printed HTML path and press **E**. Replay runs no sandbox and offers no delivery decision.

For a **fresh run** after [Windows setup](../README.md#run-the-openclaw-workflow), repeat the final command once per new packet.

```sh
node judge/run.mjs --agent
```

- Open the printed HTML path and press **E**. In a private terminal, run `node openclaw/judge.mjs --offline status RUN_ID` using the printed ID.
- **Stop if the run fails or shows `held`.** At `awaiting-review`, check `mode` is `openshell` and `packet.denials` contains both `donor-read` and `ledger-write`. Stop if the report SHA-256 differs from `packet.reportHash`.

## Review five cases

Press **B** for **Explain totals**. The bank exceeds the ledger by ₩100,000 across two cases. Two others offset that amount. Filter for zero difference to isolate E004. For the supplied demo, expect ₩1,000,000 on each side and six exact pairs worth ₩700,000. B and L count data rows in the original bank and ledger files, starting at 1 after the header.

| Case | What to check |
| --- | --- |
| E001 | Compare B003 (₩120,000) with L003 (₩100,000). Check for a split payment or entry error. |
| E002 | Find a pending receipt or adjacent ledger date for B005 (₩80,000). |
| E003 | Compare B007 with both L006 and L007 in the receipt register and import history. A duplicate is possible. Keep both rows. |
| E004 | Flag B009, B010, L009 and L010 together. Both ₩25,000 deposits need distinct references before pairing. |
| E005 | Check the statement period and payment method for L012 (₩50,000). |

Use **Flag** for follow-up or **Mark reviewed** to record inspection. Reloading or changing bundles clears the marks. First choose **Export handoff** → **Download CSV** and keep the CSV private.

## Check a receipt or resume a shift

Select **Trace E004** and **Swap pairs**. Either pairing balances. **Check receipts** reveals what the additional sample references support. Check B009 → L010 and B010 → L009 against the slips before relying on them. Use **Inspect this run** to verify four input rows, two pairs and both denials. The handoff keeps those pairs in extra columns.

Use **Export handoff** → **Save marks** to resume later. Share the same report and marks file privately with the next reviewer. Open that report and choose **Load marks**. A CSV cannot restore marks.

## Recover unfinished work

Use `node openclaw/judge.mjs --offline list` to find pending IDs. Run `node judge/run.mjs --resume RUN_ID` to rebuild a protected report. Use the follow-up ID to see both linked packets. Press **E** to check each delivery state. Acknowledged packets can be inspected again. For a short summary use `node openclaw/judge.mjs --offline brief RUN_ID en` on the original.

Check `list interrupted` if the CLI stopped. Confirm the old process is gone before `recover RUN_ID`. A fresh check can restore a review and issue a new receipt. Incomplete work goes on hold. Stop on a hold. See [recovery and private inboxes](../openclaw/README.md#continue-after-an-interruption).

## Decide on delivery

For a fresh run only, use the private status output’s `id` and `receipt`. Check both packets separately. Use one command per packet. Rejecting the original blocks approval of a pending follow-up. Only one follow-up per original case can be acknowledged.

- Accept the packet with `node openclaw/judge.mjs --offline approve RUN_ID RECEIPT`. Check for `delivery-acknowledged`.
- Decline it with `node openclaw/judge.mjs --offline reject RUN_ID RECEIPT`. Check for `rejected`.

Approval only acknowledges the packet. All five cases remain open. No donation is posted.
