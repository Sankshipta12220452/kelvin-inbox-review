import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { triage } from './review.mjs';

const path = name => fileURLToPath(new URL(name, import.meta.url));
const sample = JSON.parse(readFileSync(path('client-inbox.json'), 'utf8'));

test('safety, privacy and complaints take precedence over ticket status', () => {
  const messages = [
    ['safety', 'Burning smell. Is SR-40112 still scheduled?', 'Product Safety', 'Urgent'],
    ['private', 'Aadhaar 1111 2222 3333. Status please, SR-40112.', 'Privacy / Warranty', 'Priority'],
    ['complaint', 'Third visit and leaking again. Status of SR-40112?', 'Customer Escalations', 'Priority'],
    ['short', 'Status please for SR-4011.', 'Service Desk', 'Standard'],
    ['normalized', 'sr 40112 kab aayega?', 'Service Desk', 'Standard'],
  ];
  const inbox = messages.map(([id, body]) => ({
    id, subject: '', body, received: '2026-12-11T10:00:00+05:30',
  }));
  const rows = new Map(triage({ ...sample, inbox }).map(row => [row.id, row]));

  for (const [id, , queue, priority] of messages) {
    assert.equal(rows.get(id).queue, queue);
    assert.equal(rows.get(id).priority, priority);
    assert.equal(rows.get(id).relatedTo, undefined);
    if (id !== 'normalized') assert.equal(rows.get(id).snapshot, undefined);
  }
  assert.equal(rows.get('normalized').statusTicket, 'SR-40112');
  assert.match(rows.get('short').next, /no exact match/);
  assert.doesNotMatch(JSON.stringify([...rows.values()]), /1111 2222 3333/);
});

test('the CLI generates the checked-in report with every message and links repeat requests', t => {
  const directory = mkdtempSync(join(tmpdir(), 'kelvin-review-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = join(directory, 'review.html');
  execFileSync(process.execPath, [path('review.mjs'), path('client-inbox.json'), output]);
  const html = readFileSync(output, 'utf8');

  assert.equal(html, readFileSync(path('review.html'), 'utf8'));
  const ids = Array.from(html.matchAll(/<tr id="(m\d+)">/g), match => match[1]);
  assert.deepEqual(ids.toSorted(), sample.inbox.map(message => message.id).toSorted());
  assert.equal(ids[0], 'm11');
  assert.equal(triage(sample).filter(row => !row.relatedTo).length, 21);
  for (const [from, to] of [['m01', 'm15'], ['m07', 'm15'], ['m12', 'm22']]) {
    const row = html.match(new RegExp(`<tr id="${from}">.*</tr>`))[0];
    assert.ok(row.includes(`href="#${to}"`));
  }
  assert.doesNotMatch(html, /4521 8890 1234|90000 11223/);
});
