# Kelvin inbox review

A local, read-only review queue for Kelvin Home Appliances. [Open the sample report](review.html) or read [the note to Kelvin](CLIENT-NOTE.md).

## Run

Requires Node.js 20 or later. From the repository directory, run:

~~~sh
node review.mjs
~~~

Open `review.html` in a browser. The report contains all 24 messages and 21 review items. It uses the included synthetic dataset, makes no network calls, and needs no credentials or dependencies. To choose another input and output, run `node review.mjs input.json output.html`.

~~~sh
node --test
~~~

## Review an item

Use the message ID to find the original. The queue names suggest owners and can be mapped to Kelvin’s actual teams. Open linked messages together and confirm that the sender and thread match before combining replies. For service status, compare the timestamped snapshot against the live ticket. During a pilot, agents can log corrections by message ID with the corrected queue, priority, or grouping and a reason.

The tool uses ordered rules. Safety, privacy, and complaints take precedence; routine status requests can look up one exact ticket ID, allowing a space in place of the hyphen. Only status requests with a matched ticket are grouped. The latest message is the review anchor, and three or more status requests on one ticket raise its priority. The report omits email subjects and bodies. The sample lacks sender and thread identifiers, so a group is a suggestion to review together. Keyword rules can miss paraphrases and languages outside the sample, and a single day gives no reliable accuracy estimate.

## At 1,800 messages a week

Run the same triage on a scheduled, read-only inbox feed, keyed by provider message ID so retries can’t duplicate review items. Use the helpdesk’s queues and permissions for review, log corrections and queue lag, and keep a manual queue available for failed imports. The rules have zero model fees. At an illustrative 30 seconds of review per email and $25 per staff hour, reviewing all 1,800 would take 15 hours and cost $375 per week in staff time, before customer replies and any integration or hosting charges. Measure review time and incremental savings during the pilot.
