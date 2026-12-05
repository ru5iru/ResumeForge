import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkTaskRecord } from '../tools/check-task-records.mjs';

const template = readFileSync(new URL('../docs/templates/TASK_RECORD.md', import.meta.url), 'utf8');
const task = { id: 'RF-999', status: 'DONE' };
// Synthetic structural fixture, not evidence of any task execution.
const complete = template
  .replaceAll('{{RF-NNN}}', task.id)
  .replace(/\{\{[\s\S]*?\}\}/g, 'synthetic structural fixture')
  .replace('Local acceptance: PENDING', 'Local acceptance: PASS');

test('record checker accepts structural completion with integration pending', () => {
  assert.doesNotThrow(() => checkTaskRecord(task, complete));
  assert.doesNotThrow(() => checkTaskRecord(task, complete.replaceAll('\n', '\r\n')));
});
test('record checker rejects unverified or incomplete DONE records', () => {
  assert.throws(() =>
    checkTaskRecord(task, complete.replace('Local acceptance: PASS', 'Local acceptance: PENDING')),
  );
  assert.throws(() =>
    checkTaskRecord(
      task,
      complete.replace('## 5. Design patterns and principles', '## Missing section'),
    ),
  );
  assert.throws(() =>
    checkTaskRecord(task, complete.replace('synthetic structural fixture', '{{unfilled}}')),
  );
});
test('blocked record must explicitly record local failure or blocker', () => {
  assert.throws(() => checkTaskRecord({ ...task, status: 'BLOCKED' }, complete));
  assert.doesNotThrow(() =>
    checkTaskRecord(
      { ...task, status: 'BLOCKED' },
      complete.replace('Local acceptance: PASS', 'Local acceptance: BLOCKED'),
    ),
  );
});
