import { describe, expect, it } from 'vitest';
import sampleFixture from '../../../fixtures/sample-resume.json';
import {
  createId,
  generatedArtifactSchema,
  isArtifactCurrent,
  isSourceOverrideDiverged,
  isValidationCurrent,
  nowUtcTimestamp,
  parseResumeDocument,
  sourceOverrideSchema,
  validationReportSchema,
  versionSnapshotSchema,
} from './index';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const PDF_HASH_1 = '1'.repeat(64);
const PDF_HASH_2 = '2'.repeat(64);

describe('core source override, artifact, validation, and version snapshot schemas', () => {
  it('models detached custom source overrides explicitly and detects divergence', () => {
    const override = sourceOverrideSchema.parse({
      resumeId: sampleFixture.id,
      mode: 'custom',
      detached: true,
      source: '\\documentclass{article}\\begin{document}Custom\\end{document}',
      baseRevision: 1,
      baseHash: HASH_A,
      updatedAt: nowUtcTimestamp(),
    });

    expect(override.mode).toBe('custom');
    expect(override.detached).toBe(true);
    expect(isSourceOverrideDiverged(override, 1, HASH_A)).toBe(false);
    expect(isSourceOverrideDiverged(override, 2, HASH_A)).toBe(true);
    expect(isSourceOverrideDiverged(override, 1, HASH_B)).toBe(true);

    // Reject non-detached or non-custom source override records
    expect(
      sourceOverrideSchema.safeParse({
        ...override,
        detached: false,
      }).success,
    ).toBe(false);
    expect(
      sourceOverrideSchema.safeParse({
        ...override,
        mode: 'generated',
      }).success,
    ).toBe(false);
  });

  it('matches artifact and validation freshness against exact source revision, hashes, and engine/template versions', () => {
    const now = nowUtcTimestamp();
    const report = validationReportSchema.parse({
      pdfHash: PDF_HASH_1,
      rulesVersion: 'ats-v1',
      expectedRevision: 1,
      sourceMode: 'generated',
      overallStatus: 'pass',
      checkedAt: now,
      rules: [
        {
          ruleId: 'text-order',
          status: 'pass',
          severity: 'info',
          message: 'Expected anchors extracted in source order.',
        },
      ],
    });

    const artifact = generatedArtifactSchema.parse({
      id: createId(),
      resumeId: sampleFixture.id,
      compileJobId: createId(),
      sourceMode: 'generated',
      sourceRevision: 1,
      source: '\\documentclass{article}\\begin{document}Alex Example\\end{document}',
      sourceHash: HASH_A,
      pdfHash: PDF_HASH_1,
      pdfByteLength: 42_000,
      pageCount: 1,
      compilerEngineVersion: 'busytex-2026-01',
      templateId: 'classic',
      templateVersion: '1.0.0',
      createdAt: now,
      validationReport: report,
    });

    const activeContext = {
      resumeId: sampleFixture.id,
      sourceMode: 'generated' as const,
      sourceRevision: 1,
      activeSourceHash: HASH_A,
      compilerEngineVersion: 'busytex-2026-01',
      templateId: 'classic',
      templateVersion: '1.0.0',
    };

    expect(isArtifactCurrent(artifact, activeContext)).toBe(true);
    expect(isArtifactCurrent(artifact, { ...activeContext, activeSourceHash: HASH_B })).toBe(false);
    expect(isArtifactCurrent(artifact, { ...activeContext, sourceRevision: 2 })).toBe(false);
    expect(isArtifactCurrent(artifact, { ...activeContext, sourceMode: 'custom' })).toBe(false);
    expect(isArtifactCurrent(artifact, { ...activeContext, templateId: 'modern' })).toBe(false);

    const activeValidation = {
      pdfHash: PDF_HASH_1,
      rulesVersion: 'ats-v1',
      expectedRevision: 1,
      sourceMode: 'generated' as const,
    };
    expect(isValidationCurrent(report, activeValidation)).toBe(true);
    expect(isValidationCurrent(report, { ...activeValidation, pdfHash: PDF_HASH_2 })).toBe(false);
    expect(isValidationCurrent(report, { ...activeValidation, expectedRevision: 2 })).toBe(false);

    // Reject artifact whose embedded validationReport has a mismatched pdfHash
    expect(
      generatedArtifactSchema.safeParse({
        ...artifact,
        validationReport: { ...report, pdfHash: PDF_HASH_2 },
      }).success,
    ).toBe(false);
  });

  it('validates VersionSnapshot consistency between snapshot metadata and embedded ResumeDocument', () => {
    const parsedDoc = parseResumeDocument(sampleFixture);
    expect(parsedDoc.ok).toBe(true);
    if (!parsedDoc.ok) return;

    const snapshot = versionSnapshotSchema.parse({
      id: createId(),
      resumeId: parsedDoc.value.id,
      revision: parsedDoc.value.revision,
      sourceMode: 'generated',
      artifactId: createId(),
      label: 'Initial export',
      createdAt: nowUtcTimestamp(),
      document: parsedDoc.value,
    });
    expect(snapshot.resumeId).toBe(parsedDoc.value.id);

    // Mismatched resumeId or revision rejected
    expect(
      versionSnapshotSchema.safeParse({
        ...snapshot,
        resumeId: createId(),
      }).success,
    ).toBe(false);
    expect(
      versionSnapshotSchema.safeParse({
        ...snapshot,
        revision: 2,
      }).success,
    ).toBe(false);
  });
});
