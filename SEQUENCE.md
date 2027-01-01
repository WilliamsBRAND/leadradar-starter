# Set up the three-email sequence

Use this for a role or project pitch. The sample sender, companies and results are fictional. The [editable scripts](emails.json) use the fields in [example.json](example.json). No attachment is required.

## 1. Prepare your copy

After running `node radar.mjs init`, open private.json. Keep the braces, commas and double quotes. Change the text inside the quotes. Leave live and approved false.

| Email | What to write | Gmail action |
| --- | --- | --- |
| 1 · Introduction | Lead with a result you can verify. Explain your background, link a work sample, connect a specific observation to the role and offer a practical test. | New message with one subject |
| 2 · First follow-up | Introduce part-time availability and show how you would use one skill to help this team. If you only want full-time work, replace that paragraph before approval. | Reply to the recipient in the original thread |
| 3 · Final follow-up | Refer back to the result and propose one small deliverable they can review. Close the sequence. | Same thread, then stop |

**Sender fields** apply to every contact. Use your own sender name, previousCompany, result and secondResult. Both results should read naturally after “I”. Replace experience, background, field, skills and skill. Write role with an article, such as “a product design internship”. Set portfolio and profile to links you own. Remove unused lines from the email scripts if you have no links or second result. Never invent metrics.

**Contact fields** belong inside each lead. Use name for the first name and company for the company name. Write observation after “I noticed”, goal after “help your team”, application after “to” and sample after “I could”. Use one specific, verified detail for each person. Keep events intact for existing contacts.

**Private copy edits** can live in private.json. Add a top-level key named templates containing the entire object from emails.json, including subject and steps. This overrides the shared file. Keep three bodies in order. Inside JSON strings use \n\n for paragraph breaks. Keep private edits out of GitHub.

## 2. Choose the days

In private.json, delays is an array of two whole numbers from 1 to 365. The first counts calendar days from Email 1 to Email 2. The second counts from Email 2 to Email 3. Change [3, 3] to [3, 5] to give the recipient five days after the second message. Changing delays also recalculates open sequences.

| Actual first send | First follow-up with [3, 3] | Final follow-up if sent on time |
| --- | --- | --- |
| Monday 5 January 2026 | Thursday 8 January | Monday 12 January, because Sunday rolls forward |
| Wednesday 7 January 2026 | Monday 12 January, because Saturday rolls forward | Thursday 15 January |

If the 8 January send happens on Friday 9 January instead, the next due date is Monday 12 January. If it happens on Monday 12 January, the final moves to Thursday 15 January. No catch-up burst. The script uses the recorded date in zone. Record immediately after Gmail confirms sending. Weekends are skipped. Holidays are not detected.

Set zone and hour in private.json and match them in the weekday Codex task. For example, Africa/Lagos and 14 means schedule the task for 14:00 Lagos time each weekday. Changing the file alone does not reschedule Codex. The hourly Gmail check is a separate task. The daily limit counts introductions and follow-ups together.

## 3. Preview and test

1. Run `node radar.mjs sequence` to read all three messages for each lead, including future or stopped steps. This command is for proofreading only. Fix every missing field, remove all sample claims and check both links. Never use this output as a send queue.
2. Run `node radar.mjs preview` to see just the current step. Review means unapproved. Waiting means the due date is ahead. Due still requires the configured hour, remaining capacity, live authorization and a fresh Gmail check.
3. Follow the [two task prompts](TASKS.md). For a full rehearsal use only a second inbox you control, set delays to [1, 1] and approve only that test. Verify a single conversation with three messages over three eligible weekdays. After the third send, preview must show complete with no fourth message.
4. With a different controlled address, reply after the first send. Verify the sync records reply and clears the next date. An automatic response, bounce, block, opt-out, hold or uncertain send also freezes that contact. Never use a new thread to bypass a stop.
5. Disable live, restore [3, 3], check the recipients and review all three emails again before authorizing a real campaign. Pause before changing any approved copy.

## 4. Suggested prompt for Codex

> Read the LeadRadar setup guide and my private.json locally. Do not send anything or change approvals. Interview me for missing sender details, verified results, links and availability. Ask for one verified observation and one realistic sample project per lead. Keep all personal details in private.json. Render the three emails with node radar.mjs sequence, flag unsupported claims and show the expected send dates assuming the next scheduled weekday start. Wait for me to review the full copy.
