import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyExperienceEntry, createId } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { ExperienceBulletEditor } from './ExperienceBulletEditor';
import {
  addExperienceBullet,
  getKeyboardReorderTargetIndex,
  removeExperienceBulletById,
  reorderExperienceBullets,
  updateExperienceBulletText,
  validateExperienceBullets,
} from './experienceBulletModel';

describe('ExperienceBulletEditor (RF-072)', () => {
  it('adds, edits, removes, and reorders bullets while preserving exact IDs and content in IndexedDB', async () => {
    const created = await resumeRepository.create({ title: 'Bullet Reorder Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const role = {
      ...createEmptyExperienceEntry(),
      company: 'Northstar Systems',
      role: 'Principal Engineer',
    };

    let bullets = addExperienceBullet([], 'Built offline compiler worker.');
    bullets = addExperienceBullet(bullets, 'Cut p95 compile latency by 38%.');
    bullets = addExperienceBullet(bullets, 'Mentored 5 engineers on accessibility.');

    const [b1, b2, b3] = bullets;
    expect(b1 && b2 && b3).toBeTruthy();

    bullets = updateExperienceBulletText(
      bullets,
      b2!.id,
      'Cut p95 compile latency by 45% across 4 templates.',
    );
    // Reorder: move third bullet to top (index 2 -> 0)
    bullets = reorderExperienceBullets(bullets, 2, 0);
    expect(bullets.map((b) => b.id)).toEqual([b3!.id, b1!.id, b2!.id]);
    expect(bullets[2]!.text).toBe('Cut p95 compile latency by 45% across 4 templates.');

    // Remove middle bullet (b1)
    bullets = removeExperienceBulletById(bullets, b1!.id);
    const validated = validateExperienceBullets(bullets);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      experience: [{ ...role, bullets: validated.bullets }],
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    expect(reloaded.value.experience[0]?.bullets).toEqual([
      { id: b3!.id, text: 'Mentored 5 engineers on accessibility.' },
      { id: b2!.id, text: 'Cut p95 compile latency by 45% across 4 templates.' },
    ]);
  });

  it('computes keyboard reorder indices for Alt+ArrowUp and Alt+ArrowDown and rejects invalid bullet text', () => {
    expect(getKeyboardReorderTargetIndex(1, 'ArrowUp', true, 3)).toBe(0);
    expect(getKeyboardReorderTargetIndex(1, 'ArrowDown', true, 3)).toBe(2);
    expect(getKeyboardReorderTargetIndex(0, 'ArrowUp', true, 3)).toBeNull();
    expect(getKeyboardReorderTargetIndex(2, 'ArrowDown', true, 3)).toBeNull();
    expect(getKeyboardReorderTargetIndex(1, 'ArrowUp', false, 3)).toBeNull();

    const bad = validateExperienceBullets([
      { id: createId(), text: 'Bad\u0000control char' },
      { id: createId(), text: 'x'.repeat(1001) },
    ]);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors[0]).toBeTruthy();
      expect(bad.errors[1]).toBeTruthy();
    }
  });

  it('renders accessible Move up, Move down, Remove, and Add bullet controls with preserved text', () => {
    const bullets = [
      { id: createId(), text: 'Shipped deterministic parser.' },
      { id: createId(), text: 'Achieved 100% WCAG AA contrast.' },
    ];

    const html = renderToStaticMarkup(
      <ExperienceBulletEditor
        entryId={createId()}
        initialBullets={bullets}
        saving={false}
        onSaveBullets={() => {}}
      />,
    );

    expect(html).toContain('data-slot="experience-bullet-editor"');
    expect(html).toContain(`data-bullet-id="${bullets[0]!.id}"`);
    expect(html).toContain(`data-bullet-id="${bullets[1]!.id}"`);
    expect(html).toContain('Shipped deterministic parser.');
    expect(html).toContain('Achieved 100% WCAG AA contrast.');
    expect(html).toContain('Move up: bullet 1');
    expect(html).toContain('Move down: bullet 2');
    expect(html).toContain('Add bullet');
  });
});
