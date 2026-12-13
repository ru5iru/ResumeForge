import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createEmptyExperienceEntry,
  createCustomSection,
  toCustomSectionKey,
} from '../../modules/core';
import { restoreExperienceRole } from './experienceListModel';
import { removeCustomSectionFromList, restoreCustomSectionToList } from './optionalSectionModel';
import { UndoRemovalNotice } from './UndoRemovalNotice';

describe('UndoRemovalNotice (RF-210)', () => {
  const noop = () => undefined;

  it('renders nothing when there is nothing to undo', () => {
    expect(
      renderToStaticMarkup(<UndoRemovalNotice notice={null} onUndo={noop} onDismiss={noop} />),
    ).toBe('');
  });

  it('announces what was removed with Undo and Dismiss buttons', () => {
    const html = renderToStaticMarkup(
      <UndoRemovalNotice notice={{ label: 'education 2' }} onUndo={noop} onDismiss={noop} />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('Removed education 2.');
    expect(html).toContain('>Undo</button>');
    expect(html).toContain('>Dismiss</button>');
  });

  it('disables Undo while a save is running', () => {
    const html = renderToStaticMarkup(
      <UndoRemovalNotice notice={{ label: 'x' }} onUndo={noop} onDismiss={noop} disabled />,
    );
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Undo<\/button>/);
  });
});

describe('restore helpers (RF-210)', () => {
  it('restores an experience role at its old index, clamps, and never duplicates', () => {
    const a = createEmptyExperienceEntry();
    const b = createEmptyExperienceEntry();
    const c = createEmptyExperienceEntry();
    expect(restoreExperienceRole([a, c], b, 1).map((e) => e.id)).toEqual([a.id, b.id, c.id]);
    expect(restoreExperienceRole([a], b, 9).map((e) => e.id)).toEqual([a.id, b.id]);
    expect(restoreExperienceRole([a, b], b, 0).map((e) => e.id)).toEqual([a.id, b.id]);
  });

  it('restores a custom section with its position and hidden state', () => {
    const s1 = createCustomSection('One');
    const s2 = createCustomSection('Two');
    const order = [
      ...['summary', 'experience'],
      toCustomSectionKey(s1.id),
      toCustomSectionKey(s2.id),
    ] as never[];
    const hidden = [toCustomSectionKey(s1.id)] as never[];
    const removed = removeCustomSectionFromList([s1, s2], order, hidden, s1.id);
    expect(removed.customSections.map((s) => s.id)).toEqual([s2.id]);
    const back = restoreCustomSectionToList(
      removed.customSections,
      removed.sectionOrder,
      removed.hiddenSections,
      {
        section: s1,
        index: 0,
        orderIndex: order.indexOf(toCustomSectionKey(s1.id) as never),
        wasHidden: true,
      },
    );
    expect(back.customSections.map((s) => s.id)).toEqual([s1.id, s2.id]);
    expect(back.sectionOrder.indexOf(toCustomSectionKey(s1.id))).toBe(
      order.indexOf(toCustomSectionKey(s1.id) as never),
    );
    expect(back.hiddenSections).toContain(toCustomSectionKey(s1.id));
    // Idempotent when already present.
    const again = restoreCustomSectionToList(
      back.customSections,
      back.sectionOrder,
      back.hiddenSections,
      {
        section: s1,
        index: 0,
        orderIndex: 2,
        wasHidden: false,
      },
    );
    expect(again.customSections).toHaveLength(2);
  });
});
