import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const routes = [
  { label: 'Product Safety', priority: 'Urgent',
    pattern: /\b(burning|smoke|sparks?|electric shock|caught fire|fire hazard)\b/i,
    next: 'Hand off immediately through the product safety process.' },
  { label: 'Privacy / Warranty', priority: 'Priority',
    pattern: /\b(aadhaar|aadhar|government id|passport)\b|\b\d{4}[ -]\d{4}[ -]\d{4}\b/i,
    next: 'Open the original in the restricted queue and verify the approved way to handle identity documents.' },
  { label: 'Customer Escalations', priority: 'Priority',
    pattern: /\b(consumer forum|third visit|leaking again|rude|extra in cash|wrong technician behavio[u]?r)\b/i,
    next: 'Assign a supervisor to review the complaint, including any closed service history.' },
  { label: 'Customer Billing', priority: 'Standard',
    pattern: /\b(refund|money back)\b/i,
    next: 'Check the order and return in the payments system before replying.' },
  { label: 'Dispatch', priority: 'Standard',
    pattern: /\b(cancel|cancellation)\b/i,
    next: 'Verify the requester and current booking before processing the cancellation.' },
  { label: 'Accounts Payable', priority: 'Non-support',
    pattern: /\binvoice\b.*\b(payment|overdue)\b/i,
    next: 'Forward through the Accounts Payable process.' },
  { label: 'Vendor Enquiries', priority: 'Non-support',
    pattern: /\bpartnership\b/i,
    next: 'Handle through the vendor enquiries process.' },
  { label: 'Installations', priority: 'Standard',
    pattern: /\binstallation\b/i,
    next: 'Check installation eligibility and booking steps.' },
];

const priorityOrder = ['Urgent', 'Priority', 'Standard', 'Non-support'];

export function triage({ inbox, open_tickets_export: ticketExport }) {
  const tickets = new Map(ticketExport.tickets.map(ticket => [ticket.ticket, ticket]));
  const rows = [...inbox].sort((a, b) => Date.parse(a.received) - Date.parse(b.received))
    .map(message => classify(message, tickets));
  const statusGroups = new Map();

  for (const row of rows) {
    if (!row.statusTicket) continue;
    const group = statusGroups.get(row.statusTicket) ?? [];
    group.push(row);
    statusGroups.set(row.statusTicket, group);
  }

  for (const group of statusGroups.values()) {
    if (group.length === 1) continue;
    const latest = group.at(-1);
    latest.next = `Review together with ${group.slice(0, -1).map(row => row.id).join(', ')}. ${latest.next}`;
    if (group.length >= 3) latest.priority = 'Priority';
    for (const earlier of group.slice(0, -1)) {
      earlier.queue = 'Related message';
      earlier.priority = latest.priority;
      earlier.next = `Review alongside ${latest.id}. Check the sender and thread before combining replies.`;
      earlier.relatedTo = latest.id;
    }
  }

  return rows.filter(row => !row.relatedTo)
    .sort((a, b) => priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority))
    .flatMap(row => [row, ...(statusGroups.get(row.statusTicket) ?? []).slice(0, -1)]);
}

function classify(message, tickets) {
  const text = `${message.subject}\n${message.body}`;
  const row = { id: message.id };
  const route = routes.find(({ pattern }) => pattern.test(text));
  if (route) return { ...row, queue: route.label, priority: route.priority, next: route.next };

  const references = [...new Set(
    Array.from(text.matchAll(/\bSR[\s-]*(\d+)\b/gi), match => `SR-${match[1]}`)
  )];
  const statusRequest = /\b(status|scheduled|confirm(?:ed)?|following up|third mail|any update|when|where is|kab|service date)\b/i.test(text);
  if (!statusRequest) {
    return { ...row, queue: 'General Support', priority: 'Standard', next: 'Read the original and assign an owner.' };
  }

  const ticket = references.length === 1 ? tickets.get(references[0]) : undefined;
  if (!ticket) {
    const reason = references.length === 0 ? 'No service reference found.'
      : references.length > 1 ? 'Multiple service references found.'
      : `${references[0]} has no exact match in the export.`;
    return { ...row, queue: 'Service Desk', priority: 'Standard',
      next: `${reason} Verify the reference and look it up in the live system.` };
  }

  const next = ticket.status === 'scheduled'
    ? 'Verify the latest booking and dispatch details before replying.'
    : 'Verify the current status and next step before replying.';
  return { ...row, queue: 'Service Desk', priority: 'Standard', next, statusTicket: ticket.ticket,
    snapshot: [ticket.ticket, ticket.status.replaceAll('_', ' '), ticket.visit_date, ticket.slot].filter(Boolean).join(' · ') };
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function render(rows, exportedAt) {
  const cases = rows.filter(row => !row.relatedTo).length;
  const tableRows = rows.map(row => {
    const next = row.relatedTo
      ? escape(row.next).replace(escape(row.relatedTo), `<a href="#${escape(row.relatedTo)}">${escape(row.relatedTo)}</a>`)
      : escape(row.next);
    return `<tr id="${escape(row.id)}"><th scope="row">${escape(row.id)}</th><td><span class="${escape(row.priority.toLowerCase())}">${escape(row.priority)}</span></td><td>${escape(row.queue)}</td><td>${next}</td><td>${row.relatedTo ? '' : escape(row.snapshot ?? '')}</td></tr>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Kelvin Home Appliances | Inbox review</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #f3f6f5; color: #162c2a; font: 16px/1.5 system-ui, sans-serif; }
  main { max-width: 1260px; margin: 0 auto; padding: 40px 24px; }
  header { border-bottom: 2px solid #28625b; margin-bottom: 22px; padding-bottom: 18px; }
  h1 { margin: 0 0 6px; font-size: clamp(1.6rem, 4vw, 2.5rem); line-height: 1.15; }
  p { margin: 6px 0; }
  .table { overflow-x: auto; border: 1px solid #cad7d4; border-radius: 9px; background: white; }
  table { width: 100%; min-width: 740px; border-collapse: collapse; }
  th, td { padding: 12px 14px; border-bottom: 1px solid #dce6e3; text-align: left; vertical-align: top; }
  thead { background: #e1ece9; }
  td:nth-child(3) { min-width: 155px; }
  td:last-child { width: 22%; }
  tbody tr:last-child > * { border-bottom: 0; }
  tbody tr:target { background: #e9f5f2; }
  span { display: inline-block; padding: 2px 8px; border-radius: 5px; background: #edf1f0; white-space: nowrap; }
  .urgent { color: #820a14; background: #ffe2e4; font-weight: 700; }
  .priority { color: #644300; background: #fff0c4; font-weight: 650; }
  a { color: #165954; }
</style>
</head>
<body>
<main>
  <header>
    <h1>Kelvin Home Appliances inbox review</h1>
    <p><strong>${rows.length} messages · ${cases} review items</strong></p>
    <p>Open messages by ID in the source inbox. Check the live service record before replying.</p>
  </header>
  <div class="table" role="region" aria-label="Inbox review queue" tabindex="0">
    <table>
      <thead><tr><th scope="col">Message</th><th scope="col">Priority</th><th scope="col">Queue</th><th scope="col">Next step</th><th scope="col">Ticket snapshot<br><small>${escape(exportedAt)}</small></th></tr></thead>
      <tbody>
${tableRows}
      </tbody>
    </table>
  </div>
</main>
</body>
</html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input = new URL('./client-inbox.json', import.meta.url),
    output = new URL('./review.html', import.meta.url)] = process.argv.slice(2);
  try {
    const data = JSON.parse(readFileSync(input, 'utf8').replace(/^\uFEFF/, ''));
    const rows = triage(data);
    writeFileSync(output, render(rows, data.open_tickets_export.exported_at), 'utf8');
    console.log(`Reviewed ${rows.length} messages. Open ${output instanceof URL ? 'review.html' : output} in a browser.`);
  } catch (error) {
    console.error(`Could not generate the inbox review. ${error.message}`);
    process.exitCode = 1;
  }
}
