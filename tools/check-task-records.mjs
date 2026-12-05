import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const headings = [
  '1. Objective and scope',
  '2. Implementation and changed files',
  '3. Best practices applied',
  '4. Decisions and alternatives',
  '5. Design patterns and principles',
  '6. Errors, security and reliability',
  '7. Verification and acceptance',
  '8. Learning and reusable knowledge',
  '9. Risks, limitations and follow-ups',
  '10. Handoff',
];

// Structural guard only: human review must assess truth, completeness and quality.
export function checkTaskRecord(task, record) {
  const normalized = record.replaceAll('\r\n', '\n');
  assert(normalized.includes(`- Task: ${task.id}\n`), `${task.id}: missing task identity`);
  let previous = -1;
  for (const heading of headings) {
    const marker = `## ${heading}\n`;
    const position = normalized.indexOf(marker);
    assert(position > previous, `${task.id}: missing or reordered heading: ${heading}`);
    if (task.status === 'DONE') {
      const end = normalized.indexOf('\n## ', position + marker.length);
      const content = normalized.slice(position + marker.length, end < 0 ? undefined : end).trim();
      assert(content, `${task.id}: empty section: ${heading}`);
    }
    previous = position;
  }
  if (task.status === 'DONE') {
    assert(
      /^- Local acceptance: PASS$/m.test(normalized),
      `${task.id}: local acceptance must be PASS`,
    );
    assert(!/\{\{[\s\S]*?\}\}/.test(normalized), `${task.id}: unresolved template placeholder`);
  }
  if (task.status === 'BLOCKED') {
    assert(
      /^- Local acceptance: (BLOCKED|FAIL)$/m.test(normalized),
      `${task.id}: blocked record needs BLOCKED or FAIL`,
    );
  }
}

export function checkTaskRecords(tasks, root) {
  for (const task of tasks) {
    const file = new URL(`docs/evidence/${task.id}.md`, root);
    if (task.status === 'TODO') {
      assert(!existsSync(file), `${task.id}: TODO must not have a started task record`);
      continue;
    }
    assert(existsSync(file), `${task.id}: missing engineering record`);
    checkTaskRecord(task, readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
  }
  const rootSkill = readFileSync(new URL('SKILL.md', root), 'utf8');
  const discoveredSkill = readFileSync(
    new URL('.agents/skills/resumeforge-task/SKILL.md', root),
    'utf8',
  );
  assert.equal(
    rootSkill.replaceAll('\r\n', '\n'),
    discoveredSkill.replaceAll('\r\n', '\n'),
    'Skill copies differ',
  );
}
