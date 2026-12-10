import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../core';
import { parseBackupJson } from './backupParser';
import { buildSingleResumeBackupExport } from './singleResumeExport';

describe('backupParser (RF-133)', () => {
  it('parses and verifies a valid exported backup cleanly', async () => {
    const resume = createEmptyResumeDocument('Valid Parser Resume');
    const exported = await buildSingleResumeBackupExport({ resume });

    const parsed = await parseBackupJson(exported.artifact.bytes);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.envelope.payload.resumes).toEqual([resume]);
    expect(parsed.decodedArtifacts).toEqual([]);
  });

  it('rejects malformed JSON, oversized payloads, future versions, prototype-pollution keys, and tampered hashes without writes', async () => {
    const malformed = await parseBackupJson('{not valid json');
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.code).toBe('INVALID_JSON');

    const oversized = await parseBackupJson('x'.repeat(500), { maxBytes: 100 });
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) expect(oversized.code).toBe('OVERSIZED_BACKUP');

    const protoPolluted = await parseBackupJson('{"__proto__":{"polluted":true}}');
    expect(protoPolluted.ok).toBe(false);
    if (!protoPolluted.ok) expect(protoPolluted.code).toBe('PROTOTYPE_POLLUTION_KEY');

    const resume = createEmptyResumeDocument('Version & Hash Test');
    const exported = await buildSingleResumeBackupExport({ resume });

    const futureObj = { ...JSON.parse(exported.json), schemaVersion: 2 };
    const futureResult = await parseBackupJson(JSON.stringify(futureObj));
    expect(futureResult.ok).toBe(false);
    if (!futureResult.ok) expect(futureResult.code).toBe('FUTURE_OR_UNSUPPORTED_VERSION');

    const tamperedObj = JSON.parse(exported.json);
    tamperedObj.payload.resumes[0].title = 'Tampered Title';
    const tamperedResult = await parseBackupJson(JSON.stringify(tamperedObj));
    expect(tamperedResult.ok).toBe(false);
    if (!tamperedResult.ok) expect(tamperedResult.code).toBe('PAYLOAD_HASH_MISMATCH');
  });
});
