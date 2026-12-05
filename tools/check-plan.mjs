import { checkTaskRecords } from './check-task-records.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url);
const tasks = JSON.parse(readFileSync(new URL('docs/TASKS.json', root), 'utf8'));
const roadmap = readFileSync(new URL('docs/IMPLEMENTATION_ROADMAP.md', root), 'utf8');
const seen = new Map();
const allowed = new Set(['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE']);
for (const [index, task] of tasks.entries()) {
  assert.equal(task.id, `RF-${String(index + 1).padStart(3, '0')}`);
  assert(!seen.has(task.id));
  for (const key of ['phase', 'title', 'deliverable', 'acceptance'])
    assert(typeof task[key] === 'string' && task[key].trim(), `${task.id}: ${key}`);
  assert(allowed.has(task.status));
  assert(Array.isArray(task.dependsOn));
  assert.equal(new Set(task.dependsOn).size, task.dependsOn.length);
  for (const dep of task.dependsOn) {
    assert(seen.has(dep), `${task.id}: unknown or forward dependency ${dep}`);
    if (['DONE', 'IN_PROGRESS'].includes(task.status))
      assert.equal(seen.get(dep).status, 'DONE', `${task.id}: unfinished dependency`);
  }
  assert(
    roadmap.includes(`| ${task.id} — ${task.title.replaceAll('|', '\\|')} |`),
    `${task.id}: roadmap mismatch`,
  );
  seen.set(task.id, task);
}
assert(tasks.length > 0);
assert(tasks.filter((t) => t.status === 'IN_PROGRESS').length <= 1, 'Only one active task allowed');
checkTaskRecords(tasks, root);
console.log(
  `Validated ${tasks.length} tasks: unique sequential IDs, backward dependencies, status and roadmap alignment.`,
);
