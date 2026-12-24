# Bellkeeper Secretary for Keumkang Desk

For incoming messages use [Haeju Direct](../windows/README.md). The instructions below describe the standalone Secretary edition and its shared approval screen. Both can build with the included offline examples. The presentation movie is optional.

Open **Bellkeeper Secretary** on this Windows desktop. The app uses Keumkang's native SQLite practice book. It is separate from both earlier demo editions. Use fictional details throughout. A full tray exit and restart preserves this book under `%LOCALAPPDATA%\Bellkeeper\SecretaryPractice\main`.

## Show the change

1. Leave the family booking in the command box or edit the names. Click **Prepare plan**. If you write “and his wife”, supply her name when asked.
2. A protected plan takes roughly a minute on this PC. Review who will be added, who will be reused, the numbered places, cash received and remaining balance. Expand the green section for the three access checks.
3. Check the confirmation box and click **Approve & save**. The first example saves two members, two reservations, two linked payments and one receipt. On a fresh book, the daily amount received rises from ₩630,000 to ₩830,000. You can also cancel without saving.
4. Click **Print receipt** to print or save a PDF. Open **Members**, **Requests** or **Cashbook** to inspect the native rows. **Secretary** returns to the command box. Look up an earlier receipt under **Receipts**.
5. Repeat with another household. The first six examples automatically switch to unused names. After that, edit the names yourself. A second Lotus booking for the same household is held for manual review.

## Instructions this edition understands

| Try typing | Result |
| --- | --- |
| Register John Kim and Mina Park, reserve two lanterns, record their ₩200,000 cash donation, and generate a receipt. | Register a couple, reserve numbered places, post cash already received and issue one practice receipt. |
| Add Hannah Lee | Register a member. |
| Book a lantern for Seo-yun Kim | Use an existing member and create an unpaid reservation. |
| Register 김민수 and 박서윤, book two lanterns, record ₩150,000 cash | Pay the first lantern in full. Apply ₩50,000 to the second. |
| Record a ₩50,000 cash donation from Seo-yun Kim | Enter a standalone gift with a practice receipt. |
| Record ₩30,000 cash for R000002 | Apply cash to an existing open request and issue a receipt. |
| Who hasn't paid this month? | List remaining balances by request date. Offer a payment command and show a reminder draft if contact consent is available. |
| Prepare tomorrow's ceremonies | List timed plans and active events with their registered participants. |
| Prepare the monthly financial report | Calculate recorded income, expenses, net and open charges. Print or save as PDF. |
| Reconcile today's deposits | Compare a local CSV with today's bank-transfer entries. Require a unique exact reference and matching amount. |
| Prepare Lunar New Year greetings | Show drafts for consenting households only. Practice members initially have no consent. Grant postal consent from an addressed member profile to try it. |
| Find duplicate members | Group normalized identical phone numbers or names. Leave merges to the operator. |

The command grammar is explicit and runs locally. No language model, cloud API or general-purpose agent reads the book. Unsupported instructions are rejected. Cash entries always produce a practice receipt. An amount tied to a reservation is applied to that charge once. It is never added again as a separate donation. New lantern reservations are limited to 1–8 per household at the seeded Lotus lanterns event, whose 108 places cost ₩100,000 each. This practice event runs for one year from first launch.

For the bank comparison, choose a CSV or paste the following format. The second column uses positive whole won. The first must match a Keumkang cashbook code. **Load example** creates one difference from the second transfer when at least two are available.

```csv
reference,amount
A000002,50000
A000004,150000
```

The check is read-only. No connection to a bank, payment processor, mail service or SMS gateway is configured. A practice receipt is not a tax document.

## Authorization and limits

- The trusted native host resolves identities and reads current inventory. An exact existing name is explicitly shown for reuse. Ambiguity and incompatible family relationships block the workflow. Name matching alone is unsuitable for live records.
- Every proposed write requires the registered runtime. A real OpenClaw 2026.12.13 CLI plugin runs a single work order through NVIDIA OpenShell 0.0.116 in an offline guest. Only the action, counts, slot numbers, fee, amount and random run identifier cross the planning boundary. Counts and amounts can still be sensitive.
- OpenShell permits the planning task to read its own input and write its result. Its same-user control checks use synthetic directory, ledger and outbox files in that guest. The host verifies their identities, unchanged hashes, denials, policy and the allocation. This assumes a trusted PC, runtime, browser and launcher. The checks are local and unsigned.
- A single-use plan expires after five minutes. Keumkang checks session, book, version and working day again at approval. All rows are saved in one native commit with references, receipt lines, audit history and checksums. An interrupted response should be followed by checking the cashbook and receipts before retrying.
- Read-only reports and drafts are calculated on the local desk. Native Keumkang forms retain their own controls. OpenShell confines the planner, not the whole Windows application. Use only this separate practice profile.

## Build and check

From the Bellkeeper workspace root, use a Windows x64 .NET 10 SDK, Node 22+, the matching Keumkang-Desk checkout with the English presentation files, and the existing presentation assets in dist/Bellkeeper. The builder copies native sources to a fresh staging directory and applies Secretary-only hooks there. It does not change the main checkout. Set DOTNET_EXE if the SDK executable is outside PATH. The planner needs the existing registered Bellkeeper Live runtime described in the Keumkang-Desk Bellkeeper guide. No live registration means no changes via the secretary.

```powershell
node secretary/build.mjs
node --test secretary/test/commands.test.mjs
$env:EXTENDED = '1'
node secretary/test/integration.mjs
$env:BROWSER = 'msedge'
node secretary/test/presentation.mjs
```

The presentation script uses the local Playwright directory or a supplied PLAYWRIGHT entry file. Tests launch separate temporary books under .secretary. To run an exact binary, set EXE to its absolute path. The optional install script copies the build and its notices to a versioned per-user directory and creates the Desktop shortcut where script execution is permitted. Launching the built EXE directly works as well.
