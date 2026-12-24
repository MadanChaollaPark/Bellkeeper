# Bellkeeper temple office · 종무소

Start with a fictional day at a Korean temple. One person needs a lantern number, a second needs to confirm a memorial time, and a third has withdrawn consent. Only the operator can see the whole file. The guest runs four separate programs with distinct file permissions. The offline page lets a reviewer check the result, try a correction and see when the evidence goes stale.

## Try this in three minutes

1. From the extracted project root, run `node office/run.mjs --replay` with Node.js 22.13+. Open the printed file locally. The judge kit also includes that page as **Bellkeeper.html**. Choose **한국어** to switch languages.
2. Open the 10:00 kitchen appointment **공양 준비**, change it to 11:00 and save. Both overlap markers disappear. The badge changes to a local draft. Choose **Files → Review changes**. Only appointment A0001 and its time field changed. Undo restores the original evidence.
3. In **Events & lanterns**, select 새해 연등. Compare the missing prayer, the waitlist and the ₩0 charge. Open 동지 기도 and check somebody in. Attendance stays in the local snapshot. Print the draft roll. Undo to return to the recording.
4. Press **E**. Choose the mail worker's outbox cell. Compare the user, file ID, before and after hashes with the control above it. The control wrote a byte and the launcher restored the file. The worker got `EACCES`. Under **Compare work orders**, a local second copy replaces names, titles, nonempty prayers and receipt references. All four inputs and results stay identical. The comparison itself runs locally.
5. In **Dues & fees**, receive the remaining ₩10,000 for P0002. Use **Cashbook → Month close** to check the balance. Void that new row through Details. The row remains visible and the original total returns. These are draft changes only.
6. For a fresh office report, complete [setup](../README.md#run-the-openclaw-workflow) and run `node office/run.mjs`. It invokes the installed OpenClaw CLI, demonstrates one-use permission, validates the returned evidence and writes a new standalone page under `.bellkeeper/`. Use `node office/run.mjs --resume ID` to re-open a pending or acknowledged report with its unchanged source.

## Workflow coverage

These are independent implementations of activities found in the Keumkang 3.0 interface, based on menu and field names. There is no verified feature count, access to a live installation or claim of compatibility with the database. We used no customer export or upstream executable.

| Office activity | What the operator can do | Boundary |
| --- | --- | --- |
| 신도 · 가족 · 모듬 | Register members and relatives, group by household, change membership status, filter circles, print a roster | Welcome gets group codes, status, household ordinals and birthday dates |
| 생일 | List upcoming active birthdays, including the next calendar year | Convert lunar dates locally and save the next observed Gregorian date. No automatic annual rollover |
| 행사 · 동참 | Create services, retreats and events, set capacity, enroll or cancel, check in, print rolls | Active check-in requires an eligible registration and the event start date. Attendance stays local |
| 연등 · 축원 | Reserve a numbered lantern, detect collisions, assign provisional free numbers, hold missing prayers, print eligible cards | Services sees a presence bit for prayer text. Inspect assignments again after every edit |
| 영가 · 재일 | Link a memorial to a member and relationship, preview a tablet, eight observances through day 100 and a lunar anniversary | Counting the recorded date as day one is the demo convention. Confirm dates with the family |
| 일정 | Review today, seven days, remaining month, upcoming, past and overlapping starts. Edit appointments and inspect near-term expirations | Checks coincident start times, not partial duration overlaps. Private ICS uses generic titles and Korean local time. Reimporting can duplicate events |
| 회비 · 동참금 | Track current monthly dues, event fees, unpaid, partial and excess payments. Review cancelled payments and credits | Waiting or colliding reservations accrue no fees. A missing prayer blocks printing but still reserves a place. Fees come from current settings. No retroactive dues schedules |
| 수입 · 지출 | Enter gifts, dues, fees, income and expenses. Filter, void, export by ID and inspect funds and monthly totals | Whole won only. A void retains the original reference. Draft records are editable outside the application |
| 시주 내역 | View payment history, preview an entry or the current year's named donation statement | Anonymous gifts remain separate. All printouts are drafts and have no tax certification |
| 우편 · 문자 | Preview consent-filtered letters, labels and SMS drafts. Inspect withheld rows | One candidate per normalized destination per channel and one postal letter per family. The first eligible row wins. No delivery service |
| 입금 대사 | Pass active gifts to the bank worker, retain a local entry map, review exceptions and check new evidence separately | Only independently established `TX-` plus six-digit IDs enter the bank comparison |
| 대량 입력 · 인계 | Append six kinds of Korean TSV data, review changed fields, undo recent changes, save or load the whole draft | No mail merge, mass delete, live database update, account provisioning or online banking |

## Volunteer check-in

1. Open **Events & lanterns → 동지 기도 → Volunteer check-in** in the original office tab. This is available when the office day falls between the start and end of an event. Choose **Create numbered page**. The clerk sees the private mapping. Give each visitor their number. These numbers identify a place within this event only.
2. Open the downloaded `door-….html` separately. It contains a random handoff label and eligible place numbers. There are no names, fees, prayers, member IDs or dates in the file. Only ready registrations still awaiting check-in appear. For lanterns the page uses the assigned numbers. For other events it uses the position on the eligible roll.
3. Mark a number, choose **Save marks** and return just the resulting JSON to the clerk. Nothing travels over the network. Treat both files as sensitive. The label is visible to anyone holding the page. It is not a signature or proof of attendance.
4. In the original tab use **Review returned marks**. Check each suggested name in person before confirming. Mismatched labels, repeated or unknown places and unexpected fields fail closed. Confirmation only adds local check-ins. It clears the evidence badge. Use the event detail screen for corrections.
5. Keep the clerk tab open. Editing, undoing, reloading or closing the operator desk invalidates pending handoffs in that tab. **Invalidate here** revokes the current return slot. Already saved copies remain readable. This feature supports one clerk tab and one outstanding list per event. Never share the operator HTML or whole snapshot with the volunteer.

On the access screen a local draft shows **Which work changed?** The comparison uses the opening file. Moving an appointment changes the Services input and result. Editing a private name or recording check-in can leave all four work orders identical. Either change still requires a new run to authorize the snapshot.

## Start a new batch

Choose **Files → New workspace** to keep just the office date. The top date editor sets the opening balance and working day. Use fictional data. Changes live in memory with up to 16 undo steps. Save before closing. The resulting `office.json` and any generated operator HTML include private fields in plain text. Protect them separately. Undo and reverting do not erase downloaded files. The change list compares the opening snapshot with the current values by ID. It is not an immutable history.

**Files → Append tables → Example TSV** gives a synthetic Korean template. Open as UTF-8 tab-separated text, keeping all columns as text. Paste a table with its exact header, or open one or more complete sections in one TSV. Check rows, inspect projected counts and confirm. Appending never replaces existing IDs. On a blank workspace dated 2026-12-23 the complete example adds 35 records. Set the opening balance to 250000 to replicate the original. Attendance can be marked in the event view after import.

- One unquoted row per line, tabs between fields, no grouping separators, surrounding whitespace or spreadsheet formulas. Separate sections with an empty line. Preserve empty trailing fields. Positive amounts, ISO dates from 2000 through 2099, `HH:mm`, and `YYYY-MM` for dues.
- IDs have a capital prefix and four digits. Use P for people, H for households, V for events, R for registrations, M for memorials, T for entries and A for appointments. Linked records must exist in the workspace or the import. Entry references are unique even on voids. Use `0` for an automatic lantern number and for an active cashbook row. The void flag is `1` on cancelled entries.
- Circle values are 연꽃, 소나무, 청년, 방문. Membership values are 활동, 휴면, 방문. Use 활동 or 취소 for a registration. Contact channels are 없음, 우편, 문자. Event types are 연등, 기도, 수련, 법회. Entry types are 시주, 회비, 동참금, 수입, 지출. Funds are 일반, 불사, 구호, 공양. See the [template definitions](sheets.mjs) for corresponding English codes.
- Whole snapshot limits are 250 people, 100 events, 500 registrations, 40 memorials, 1,200 entries and 150 appointments. TSV import accepts up to 2 MiB, 1,048,576 decoded characters and 2,500 lines. JSON intake accepts up to 2 MiB. A bad row stops the entire import. This template is specific to Bellkeeper. The [four-column donation adapter](../adapter/README.md) accepts a different selection.

## Korean calendar

Choose **Calendar → Lunar calendar**. Select Gregorian, Korean lunar or a Korean lunar leap month explicitly. Enter YYYY-MM-DD. The picker on a person, event, appointment or memorial copies only a Gregorian date to the form. Review before saving. The stored date does not repeat. Conversion covers Gregorian 2000-01-01 through 2050-12-31. Earlier family records can require manual calculations.

On a memorial, **Next lunar anniversary → Draft appointment** proposes an exact month and day for review. It never creates a recurring series. For a leap-month source, a missing day or a date outside the range, agree on a date with the family. The eight numbered observances still use elapsed days.

The [offline table](../openclaw/plugin/calendar.mjs) derives from Jinil Lee’s [korean-lunar-calendar](https://github.com/usingsky/korean_lunar_calendar_js) 0.4.0 under MIT. The [tests](office.test.mjs) include eight dates from the [2026 KASI calendar](https://astro.kasi.re.kr/kor/life/post/calendarData?year=2026) and the [2027 calendar announcement](https://m.korea.kr/briefing/pressReleaseView.do?newsId=156768474). An operator should still confirm the local observance.

## Local backups

In a recent browser with Web Crypto, use **Files → Encrypted backup** to download `office.bell`. Pick a unique passphrase of at least 14 characters and keep it separately. **Open backup** asks for the original passphrase and previews the data before replacing your workspace. Try reopening in a second tab before closing the first. There is no passphrase recovery. A backup contains the current snapshot, excluding approval authority, proof, undo history and pending volunteer returns. Loading a backup is a local edit.

[Backup v1](backup.mjs) uses Web Crypto with PBKDF2-HMAC-SHA-256 (800,000 iterations, fresh 32-byte salt) and AES-256-GCM (fresh 12-byte IV, 128-bit tag and authenticated format header). Opening checks the size and format, authenticates the contents and validates the snapshot. A wrong passphrase or damaged file stops the import. This protects only the downloaded backup. A compromised operator device, a malicious copy of the app or an exposed passphrase defeats that protection. The open browser, original HTML, printed reports, **Plain JSON** and other exports remain readable. Never give passphrases or backup files to an agent.

## Use a changed snapshot

Choose **Files → Plain JSON**. Save `office.json` into the prepared private `.claw-lab/inbox/`. Create the inbox if missing. Keep one working snapshot per checkout. Never replace a file that still has a pending decision. Read the counts in the local terminal and substitute the full fingerprint from that scan.

```sh
node openclaw/judge.mjs --offline office scan
node office/run.mjs --batch FINGERPRINT
```

To compare the same gifts, place a strict Korean `bank.csv` beside the snapshot. The [example bank](bank.csv) pairs with the opening synthetic day. **Files → Check donation rows** maps the L row numbers back to private cashbook IDs. Use the separate bank fingerprint from the first command below.

```sh
node openclaw/judge.mjs --offline scan office
node judge/run.mjs --batch office FINGERPRINT
```

The bank example for this desk has four active gifts totaling ₩200,000. It yields one exact pair and three review groups. The separate [₩1,000,000 tutorial](../judge/README.md) illustrates equal totals and a two-slip ambiguity.

## OpenClaw and OpenShell

The installed plugin exposes `bellkeeper_office` for one scoped permission and `bellkeeper_office_brief` for demonstration counts. The CLI calls those callbacks without a model or chat account. It checks source bytes again before releasing an operator result. A local operator may acknowledge a report or decline it. There is no payment or notice tool. [Commands and recovery](../openclaw/README.md#temple-office).

In a disconnected Linux VM the trusted launcher can read the four inputs. It tests the directory canary and temporarily appends a byte to two synthetic files. It restores them before running four instances of the official NVIDIA OpenShell process supervisor. Each policy grants one work order, one output directory, runtime paths and the null device. Each worker tests all seven targets using the control's UID. The host [verifier](proof.mjs) requires the exact source and policy hashes, nonce, UID, file identities, before and after checksums, results and denial codes. It recomputes all four results with the same deterministic logic. This checks consistency. It is not an independent audit of the calculations or signed attestation.

The trusted operator, browser, local plugin, host and guest launcher can see material outside an individual worker's policy. Four workers share one guest and run sequentially. The lab controls network topology. The example demonstrates specific file operations under strict Landlock. Paths required to run the programs remain accessible. Dates, amounts, membership patterns and temporary indices can still be sensitive. A local edit clears the badge. Saved HTML copies cannot be recalled or updated remotely. Use only synthetic data.

Test with `node --test office/office.test.mjs`. With the prepared Windows lab, `node benchmark/office.mjs` exercises the six table limits together using all 2,240 synthetic records. See [reliability](../reliability/README.md) for cross-session checks.
