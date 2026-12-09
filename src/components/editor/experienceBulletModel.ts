import { bulletItemSchema, createId } from '../../modules/core';
import type { BulletItem } from '../../modules/core';

export const MAX_EXPERIENCE_BULLETS = 50;

export function addExperienceBullet(bullets: readonly BulletItem[], text = ''): BulletItem[] {
  if (bullets.length >= MAX_EXPERIENCE_BULLETS) {
    return [...bullets];
  }
  return [...bullets, { id: createId(), text }];
}

export function updateExperienceBulletText(
  bullets: readonly BulletItem[],
  id: string,
  text: string,
): BulletItem[] {
  return bullets.map((bullet) => (bullet.id === id ? { ...bullet, text } : bullet));
}

export function removeExperienceBulletById(
  bullets: readonly BulletItem[],
  id: string,
): BulletItem[] {
  return bullets.filter((bullet) => bullet.id !== id);
}

export function reorderExperienceBullets(
  bullets: readonly BulletItem[],
  fromIndex: number,
  toIndex: number,
): BulletItem[] {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= bullets.length ||
    toIndex >= bullets.length ||
    fromIndex === toIndex
  ) {
    return [...bullets];
  }

  const next = [...bullets];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}

export function getKeyboardReorderTargetIndex(
  currentIndex: number,
  key: string,
  altKey: boolean,
  count: number,
): number | null {
  if (!altKey || count <= 1) {
    return null;
  }
  if (key === 'ArrowUp' && currentIndex > 0) {
    return currentIndex - 1;
  }
  if (key === 'ArrowDown' && currentIndex < count - 1) {
    return currentIndex + 1;
  }
  return null;
}

export type BulletValidationResult =
  | { readonly ok: true; readonly bullets: BulletItem[] }
  | { readonly ok: false; readonly errors: Readonly<Record<number, string>> };

export function validateExperienceBullets(bullets: readonly BulletItem[]): BulletValidationResult {
  const validated: BulletItem[] = [];
  const errors: Record<number, string> = {};

  bullets.forEach((bullet, index) => {
    const parsed = bulletItemSchema.safeParse({
      id: bullet.id,
      text: bullet.text.trim(),
    });
    if (parsed.success) {
      validated.push(parsed.data);
    } else {
      errors[index] = parsed.error.issues[0]?.message ?? 'Bullet text is invalid';
    }
  });

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, bullets: validated };
}
