# Send an OpenClaw message to Haeju

Haeju is the desktop application in [Keumkang Desk](https://github.com/MadanChaollaPark/Keumkang-Desk). These instructions build the separate **Haeju · OpenClaw** practice edition. The integration uses native member, event, request, ledger and receipt records.

## Windows x64 setup

Use a short checkout path on a local NTFS drive. Install Git, Node.js 22.13 or later and the .NET 10 SDK. For direct messages use a Windows OpenClaw gateway on the same user account. The tested message gateway ran OpenClaw 2026.11.7. The isolated planner uses its own pinned CLI. Run the following from the Bellkeeper repository root.

```powershell
git clone https://github.com/MadanChaollaPark/Keumkang-Desk.git Keumkang-Desk
git -C Keumkang-Desk checkout --detach e10e94ab775408a7b513769dd20d2e866ab1175e
git -C Keumkang-Desk apply --check ../windows/Keumkang-Desk.patch
git -C Keumkang-Desk apply ../windows/Keumkang-Desk.patch
node secretary/build.mjs --direct
```

The [integration patch](Keumkang-Desk.patch) adds the practice screens. The build applies the intake and transaction code in a staging directory. Retain the Notices directory alongside the binary. The public build embeds the two HTML replays. The presentation movie is optional.

Prepare the [offline lab](../lab/README.md) and register the trusted local runtime once. The downloads can take several minutes. Never point the registration at another person's prepared runtime.

```powershell
node lab/setup.mjs
node openclaw/judge.mjs setup
node judge/doctor.mjs --require-live
node Keumkang-Desk/Bellkeeper/connect.mjs .
```

Review the [plugin](../secretary/direct/plugin/index.mjs) before linking it. OpenClaw plugins run as trusted host code. Use a private practice profile with no real customer records. The plugin sees incoming message text through the dispatch hook. It writes only recognized requests to the local inbox. The link requires this checkout to stay in place.

```powershell
openclaw plugins install --link ./secretary/direct/plugin
openclaw plugins reload haeju-desk
$exe = (Get-Content -Raw .secretary/direct.txt).Trim()
& $exe
```

If your OpenClaw version asks for explicit confirmation of a local source, verify the path and code before confirming. Reopen the app from its tray icon if needed. Leave the front desk visible without editing the text box.

## Send one message

In your private OpenClaw conversation, send the following as a normal message.

> Haeju, register Hana Lee and Jun Park, reserve two lanterns, record ₩200,000 cash and issue a receipt.

The reply confirms that Haeju received a request. The desk automatically picks it up and prepares a plan. Allow about a minute for the offline Linux guest. Inspect the proposed household, lantern numbers, amount, and the three denied test operations. Confirm the fictional cash amount and select **Approve & save**. Check **Members**, **Requests**, **Cashbook**, then **Receipts**. Reopen the app to verify persistence. Use new names on subsequent runs.

- On a fresh book, the demonstration adds seven records. An existing member may be reused after review. A second reservation for the same household is held.
- The direct path supports private webchat and a configured Telegram owner in a direct conversation. Group messages are excluded. Webchat was exercised on a live gateway. Telegram routing was tested with synthetic sender contexts only.
- The [command grammar](../secretary/ui/commands.js) is bounded. See [more commands](../secretary/README.md). The registered agent tool is `haeju_intake`. Neither the hook nor the tool can approve a transaction.
- The practice book and plaintext arrival queue are under `%LOCALAPPDATA%\Bellkeeper\HaejuOpenClawPractice`. The queue holds up to 24 pending requests. Requests expire after one hour and the desk cleans them on access. OpenClaw can retain the conversation separately. Only numbers, the action and a random identifier reach the planner. Approvals expire after five minutes. The host, local account, gateway and browser must be trusted.
- Use `openclaw plugins disable haeju-desk` to stop intake. This leaves the practice book on disk.

## Verify

The first command runs entirely offline without a gateway. The second uses the prepared OpenShell runtime against a new test book. Both can run without sending any messages.

```powershell
node --test secretary/test/commands.test.mjs secretary/direct/plugin.test.mjs
$env:EXE = (Get-Content -Raw .secretary/direct.txt).Trim()
node secretary/test/integration.mjs
```

For an optional full-path check, close the practice desk first. Set `OPENCLAW_ENTRY` to the installed openclaw.mjs, `OPENCLAW_NODE` to its Node executable and `PLAYWRIGHT` to Playwright’s index.mjs. Run `node secretary/direct/check-gateway.mjs` and then `node secretary/direct/check-desk.mjs`. The first sends a synthetic message to a new local gateway session with external delivery disabled and moves its matching queue record into the test directory. The second uses Edge to approve that record in an isolated test book.
