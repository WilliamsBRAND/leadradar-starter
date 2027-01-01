# LeadRadar

A personal outreach starter for ChatGPT users with Codex desktop and Gmail. This is a clean implementation of the three-email flow. The local ledger replaces the private hosted database. No n8n, mailing service or API key. A Gmail account alone does not supply the agent, scheduling or sending permissions.

## First run

1. Download the ZIP from GitHub under Code and extract it into a private folder. Install [Node.js 24](https://nodejs.org/) and open the folder in Codex desktop. Ask Codex to run each command below from that folder, or use a terminal there.
2. Run `node test.mjs` and `node radar.mjs demo`. Expect a passing test and one sample draft for Alex. Neither command contacts Gmail.
3. Run `node radar.mjs init` once. It makes private.json and refuses to overwrite it. Keep this file local. Back it up securely. Never share a working folder containing real leads.
4. Edit private.json in a text editor. Follow the [three-email setup guide](SEQUENCE.md) to replace all fictional details and configure both follow-up delays. Set zone to an IANA time zone such as Europe/London and hour to the local 24-hour sending hour. Start with dailyLimit 1. Replace the example with a second inbox you control. Use lowercase email addresses. Duplicate the entire lead object inside the leads array with commas between objects for more contacts. Start each with empty events and approved false. Use only verified observations and contacts you have permission to email.
5. Run `node radar.mjs sequence` to review all three scripts. Use the private templates override for personal edits. Run `node radar.mjs preview` and review every field. Set approved true for your test contact only. Leave live false.
6. Connect Gmail through your ChatGPT or Codex app settings. In the same Codex project ask the agent to find a known test thread and list available send and reply actions without sending. If it cannot read, send or reply in thread, stay in preview. Respect any required confirmations. Never paste tokens into chat.
7. Create the two recurring tasks in [TASKS.md](TASKS.md) in Codex Automations with this folder as the working directory. Use the same zone as the ledger. Keep the host available. Run both manually in preview. Check the report against Gmail Sent and Inbox.
8. For a controlled test set live true, explicitly authorize only your test address for one scheduled send and inspect Sent. Reply from that address. After sync, preview must show reply and no next date. Set live false again. If the test fails, resolve it before enrolling anyone else. A connected account may still require approval per send.
9. Before real use, remove the test entry, review the roster and copy, approve individual contacts and explicitly authorize the campaign scope in the sending task. Enable live only when ready. Set live false and pause the sending task to stop. Never delete suppression history.

## How the pieces fit

Gmail evidence → hourly reconciliation → private.json → weekday eligibility check → fresh Gmail check → reserve → Gmail action → record → next eligible date.

The agent performs Gmail actions. The JavaScript only manages state and drafts. One campaign per folder. Use a single roster across campaigns to avoid contacting suppressed addresses. Follow-ups use the recorded send date plus the configured delay (three calendar days by default), rolling weekends to Monday. Two follow-ups maximum. Record immediately after sending because the ledger uses recording time. It does not backfill historical timestamps automatically.

## Dashboard build prompt

Paste this into ChatGPT with example.json and the demo output. Use fictional data until access is private.

> Build a private LeadRadar dashboard with a collapsible navy sidebar, white canvas, blue primary controls, slim grey dividers and text labels alongside status colours. Overview shows unique recipients contacted, human replies, reply rate and due count. Divide unique human responders by unique contacted leads and show a dash for zero denominator. Campaigns shows the three editable emails and next send window. Leads is a searchable table of company, contact, step, status and next date. Open a side panel for chronological events and Gmail evidence IDs. Inbox separates human replies, automatic replies and failed delivery. Settings shows timezone, daily cap, last import and a conspicuous preview banner. Support manual import of private.json as a read-only snapshot. Treat every field as plain text. Do not send email or expose records publicly. On mobile stack the metrics and collapse navigation.

The optional dashboard is a snapshot. Refresh it by importing a new file only in a trusted private environment. The ledger remains authoritative.
