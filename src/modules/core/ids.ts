import { z } from 'zod';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const UTC_ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

export const entityIdSchema = z.string().regex(UUID_PATTERN, 'Must be a valid UUID');

export type EntityId = z.infer<typeof entityIdSchema>;

export function createId(): EntityId {
  if (typeof globalThis.crypto?.randomUUID !== 'function') {
    throw new Error('crypto.randomUUID is required to generate stable entity IDs');
  }
  return globalThis.crypto.randomUUID();
}

export function isValidId(value: string): boolean {
  return entityIdSchema.safeParse(value).success;
}

export const utcTimestampSchema = z
  .string()
  .regex(UTC_ISO_TIMESTAMP_PATTERN, 'Must be a UTC ISO-8601 timestamp ending in Z')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Must represent a valid calendar timestamp');

export type UtcTimestamp = z.infer<typeof utcTimestampSchema>;

export function nowUtcTimestamp(): UtcTimestamp {
  return new Date().toISOString();
}
