# LeadRadar · start from an empty workspace

Choose **ChatGPT Sites** for a hosted private dashboard or **Local** to run it on your own computer. Both use the same frontend and server code. Each has its own database. Neither sends Gmail messages on its own. The optional local bridge connects the local dashboard to the Codex outreach tasks.

## A. Build inside ChatGPT

1. Start a new conversation with Sites available. Give the agent access to this repository or attach a clean archive of the dashboard source. Never upload a working database, private.json, access keys or personal roster. If Sites is unavailable, use section B.
2. Paste the following request. The agent should create a fresh private project, not reuse another person's Site.

> Build LeadRadar from the attached dashboard directory. Keep the existing HTML, CSS, SVG, browser scripts and Worker ESM backend. Use the Sites skill with a new private project and a fresh source checkout. Use dashboard as the project root. Generate a new hosting manifest with a D1 binding named DB. Keep all credentials in the hosting environment. Run node build.mjs after generating the manifest. The Worker entry is dist/server/index.js. Apply the seven SQL migrations in drizzle in numeric order once, recording applied migrations. Do not also apply a legacy migrations directory. Confirm that the private host sets oai-authenticated-user-id and enforces owner-only access. Never deploy preview.mjs. Do not publish publicly or connect Gmail. Use empty seed files. Test Overview, Campaigns, Sequences, Leads, Inbox, Portfolio, Analytics and Settings. Show me a private preview and report any unsupported hosting capabilities before continuing.

3. Check that all five counters are zero and both workspaces are empty. Check the access settings before entering data. If the host lacks the private access gate, Worker runtime or DB binding, stop and use local mode. After reviewing the preview, request private publication in the same chat.
4. Follow section C. Hosted data stays on that Site. The local bridge below targets loopback only. A hosted Gmail integration needs an authenticated service permitted by the private host. A standard chat attachment cannot install a background sender.

## B. Run locally

Install Node.js 24. Extract the repository and open a terminal in the dashboard directory. No npm install is needed.

    node build.mjs
    node test.mjs
    node preview.mjs

Open http://127.0.0.1:4689 in a browser. Keep the terminal running. Stop it with Ctrl+C. Later, run npm start here to rebuild and reopen the server. The SQLite file leadradar.sqlite stores your changes. Stop the server before backing it up. Keep it outside shared folders. The local preview supplies a local owner identity and must never be exposed through a tunnel or public server.

## C. Put your own content in

1. Choose GTM Agencies or Product Marketing at the top. Use one workspace per sending ledger. Click **Add lead**. Enter the company, first name, email, country and reporting region. Save. Open Leads and search for the company. Start with an inbox you control.
2. Open **Sequences → Initial outreach → Edit email**. Enter the subject and body. Use {name} and {company} for the contact. Preview uses the first lead. Click Save email. Repeat for First follow-up and Final follow-up. Those two reuse the original thread. The three saved scripts apply across regions in the selected workspace.
3. For writing help, use [the three scripts](../emails.json) and [the field guide](../SEQUENCE.md). Replace other placeholders with verified content or add matching fields in private.json before sending. The dashboard preview only substitutes name and company.
4. Reload the page to verify saved content. Campaigns groups confirmed sends into batches. Inbox shows recorded replies. Open a company to review evidence and classify outcomes. Analytics summarizes the recorded history. Reports stay empty until events arrive. Portfolio attribution is optional and starts off.
5. Dashboard dates use Africa/Lagos, with three calendar days between emails and weekend rollover. The sender ledger is authoritative. If you change its schedule, also update src/app.js and src/outreach-queue.mjs before relying on dashboard estimates.

## D. Connect the local dashboard to Codex

For a new campaign, finish entering contacts and saving all three scripts first. From dashboard run one command for your selected workspace.

    node bridge.mjs prepare gtm-agencies

For Product Marketing replace gtm-agencies with product-marketing. This creates ../private.json with live false, every lead unapproved and a daily cap of one. It refuses to overwrite an existing file. Do not run radar init afterward. This is a one-time copy. Later edits must be reconciled manually with private.json while sending is paused. Never discard event history or suppression records.

From the parent folder run node radar.mjs sequence and node radar.mjs preview. Follow [the scheduling instructions](../TASKS.md) and the controlled-inbox test in [the main guide](../README.md). Require real Gmail message and thread IDs for recorded replies. A dashboard outcome change alone does not stop the separate ledger. Record replies and opt-outs there first.

To mirror confirmed events, stop the local server. In PowerShell in dashboard start it with a temporary key. Keep this session open. The key is generated in memory.

    $env:SEND_SYNC_KEY = node -p "require('node:crypto').randomUUID()"
    $server = Start-Process node -ArgumentList 'preview.mjs' -PassThru -WindowStyle Hidden
    node bridge.mjs sync gtm-agencies

Run the sync command again after each reconciliation or send from that same session. For unattended sync, the task and server must share the same key through a private secret store. Never paste the key into a prompt. Stop the server with Stop-Process -Id $server.Id when finished. Repeating sync uses Gmail IDs to avoid duplicates. Pending and hold remain local. Refresh the browser after sync.

## E. Source map and troubleshooting

| File | Purpose |
| --- | --- |
| src/index.html, favicon.svg, CSS files | Navigation, typography, responsive layout, colours and original radar icon |
| src/app.js, analytics.js | Views, filters, editor, contact form and reports |
| src/worker.mjs, drizzle | Authenticated API, snapshots, outcomes, stored copy and schema |
| src/send-sync.mjs, replies.mjs, delivery.mjs | POST /api/send-events with bearer SEND_SYNC_KEY and one of events, gmailReplies or deliveryNotices |
| src/outreach-queue.mjs, portfolio.mjs | Next dates and optional tagged portfolio activity |
| build.mjs, preview.mjs, bridge.mjs, test.mjs | Bundle, localhost adapter, ledger transfer and isolated integration test |

A 401 means the expected private identity or sync key is missing. A 503 can indicate missing tables or an unconfigured service. Check the DB binding and migration history before retrying. A blank inbox after a save is normal until Gmail evidence has been synced. Do not replace the database to fix a connection problem. The optional portfolio endpoint needs PORTFOLIO_TRACKING_KEY and a separately instrumented portfolio. It is not required for email reporting.
