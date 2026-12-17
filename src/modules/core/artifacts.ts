import { z } from 'zod';
import { entityIdSchema, utcTimestampSchema } from './ids';
import { templateIdSchema, templateVersionSchema } from './layout';
import { resumeDocumentSchema } from './resume';

export const MAX_CUSTOM_SOURCE_LENGTH = 262_144; // 256 KiB guardrail

const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;
const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

export const sha256HexSchema = z
  .string()
  .regex(SHA256_HEX_PATTERN, 'Must be a lowercase 64-character SHA-256 hex digest');

export type Sha256Hex = z.infer<typeof sha256HexSchema>;

export const SOURCE_MODES = ['generated', 'custom'] as const;
export const sourceModeSchema = z.enum(SOURCE_MODES);
export type SourceMode = z.infer<typeof sourceModeSchema>;

export const VALIDATION_STATUSES = ['pass', 'warn', 'fail', 'not_assessed'] as const;
export const validationStatusSchema = z.enum(VALIDATION_STATUSES);
export type ValidationStatus = z.infer<typeof validationStatusSchema>;

export const VALIDATION_SEVERITIES = ['info', 'warning', 'error'] as const;
export const validationSeveritySchema = z.enum(VALIDATION_SEVERITIES);
export type ValidationSeverity = z.infer<typeof validationSeveritySchema>;

/**
 * Custom LaTeX override detached from deterministic template generation.
 * Retains baseRevision and baseHash so structured edits can explicitly mark divergence.
 */
export const sourceOverrideSchema = z
  .object({
    resumeId: entityIdSchema,
    mode: z.literal('custom'),
    detached: z.literal(true),
    source: z
      .string()
      .max(
        MAX_CUSTOM_SOURCE_LENGTH,
        `Custom LaTeX source must not exceed ${MAX_CUSTOM_SOURCE_LENGTH} characters`,
      ),
    baseRevision: z.number().int().min(1),
    baseHash: sha256HexSchema,
    updatedAt: utcTimestampSchema,
  })
  .strict();

export type SourceOverride = z.infer<typeof sourceOverrideSchema>;

export const validationRuleResultSchema = z
  .object({
    ruleId: z
      .string()
      .min(1)
      .max(80)
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Rule ID cannot contain control characters'),
    status: validationStatusSchema,
    severity: validationSeveritySchema,
    message: z
      .string()
      .min(1)
      .max(500)
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Message cannot contain control characters'),
    evidence: z.string().max(1000).optional(),
    caveat: z.string().max(500).optional(),
  })
  .strict();

export type ValidationRuleResult = z.infer<typeof validationRuleResultSchema>;

export const validationReportSchema = z
  .object({
    pdfHash: sha256HexSchema,
    rulesVersion: z
      .string()
      .min(1)
      .max(40)
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Rules version cannot contain control characters',
      ),
    expectedRevision: z.number().int().min(1),
    sourceMode: sourceModeSchema,
    overallStatus: validationStatusSchema,
    checkedAt: utcTimestampSchema,
    rules: z.array(validationRuleResultSchema).max(100),
  })
  .strict();

export type ValidationReport = z.infer<typeof validationReportSchema>;

/**
 * Serializable metadata and source identity for a compiled PDF artifact.
 * Binary PDF bytes are stored alongside this record in the storage layer (RF-033).
 */
export const generatedArtifactSchema = z
  .object({
    id: entityIdSchema,
    resumeId: entityIdSchema,
    compileJobId: entityIdSchema,
    sourceMode: sourceModeSchema,
    sourceRevision: z.number().int().min(1),
    source: z.string().max(MAX_CUSTOM_SOURCE_LENGTH),
    sourceHash: sha256HexSchema,
    pdfHash: sha256HexSchema,
    pdfByteLength: z
      .number()
      .int()
      .min(1)
      .max(20 * 1024 * 1024),
    pageCount: z.number().int().min(1).max(20),
    compilerEngineVersion: z
      .string()
      .min(1)
      .max(80)
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Engine version cannot contain control characters',
      ),
    templateId: templateIdSchema,
    templateVersion: templateVersionSchema,
    createdAt: utcTimestampSchema,
    validationReport: validationReportSchema.optional(),
  })
  .strict()
  .superRefine((artifact, ctx) => {
    if (artifact.validationReport && artifact.validationReport.pdfHash !== artifact.pdfHash) {
      ctx.addIssue({
        code: 'custom',
        path: ['validationReport', 'pdfHash'],
        message: 'Validation report pdfHash must match artifact pdfHash',
      });
    }
  });

export type GeneratedArtifact = z.infer<typeof generatedArtifactSchema>;

/**
 * Immutable version snapshot created on explicit successful generation.
 */
export const versionSnapshotSchema = z
  .object({
    id: entityIdSchema,
    resumeId: entityIdSchema,
    revision: z.number().int().min(1),
    sourceMode: sourceModeSchema,
    artifactId: entityIdSchema.optional(),
    label: z
      .string()
      .max(120)
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Snapshot label cannot contain control characters',
      )
      .optional(),
    createdAt: utcTimestampSchema,
    document: resumeDocumentSchema,
    // Hand-edited LaTeX that existed when the version was saved (RF-246).
    customSource: sourceOverrideSchema
      .pick({ source: true, baseRevision: true, baseHash: true })
      .optional(),
  })
  .strict()
  .superRefine((snapshot, ctx) => {
    if (snapshot.document.id !== snapshot.resumeId) {
      ctx.addIssue({
        code: 'custom',
        path: ['document', 'id'],
        message: 'Snapshot document.id must match snapshot.resumeId',
      });
    }
    if (snapshot.document.revision !== snapshot.revision) {
      ctx.addIssue({
        code: 'custom',
        path: ['document', 'revision'],
        message: 'Snapshot document.revision must match snapshot.revision',
      });
    }
  });

export type VersionSnapshot = z.infer<typeof versionSnapshotSchema>;

export interface ActiveCompileContext {
  readonly resumeId: string;
  readonly sourceMode: SourceMode;
  readonly sourceRevision: number;
  readonly activeSourceHash: Sha256Hex;
  readonly compilerEngineVersion: string;
  readonly templateId: string;
  readonly templateVersion: string;
}

/**
 * An artifact is current iff it matches the exact resume, source mode, source revision,
 * active source SHA-256, compiler engine version, and template identity.
 */
export function isArtifactCurrent(
  artifact: GeneratedArtifact,
  active: ActiveCompileContext,
): boolean {
  return (
    artifact.resumeId === active.resumeId &&
    artifact.sourceMode === active.sourceMode &&
    artifact.sourceRevision === active.sourceRevision &&
    artifact.sourceHash === active.activeSourceHash &&
    artifact.compilerEngineVersion === active.compilerEngineVersion &&
    artifact.templateId === active.templateId &&
    artifact.templateVersion === active.templateVersion
  );
}

export interface ActiveValidationContext {
  readonly pdfHash: Sha256Hex;
  readonly rulesVersion: string;
  readonly expectedRevision: number;
  readonly sourceMode: SourceMode;
}

/**
 * Validation freshness requires exact PDF hash, rules version, expected revision, and source mode.
 */
export function isValidationCurrent(
  report: ValidationReport,
  active: ActiveValidationContext,
): boolean {
  return (
    report.pdfHash === active.pdfHash &&
    report.rulesVersion === active.rulesVersion &&
    report.expectedRevision === active.expectedRevision &&
    report.sourceMode === active.sourceMode
  );
}

/**
 * Reports whether a detached custom source override has diverged from the latest structured
 * revision or regenerated source hash.
 */
export function isSourceOverrideDiverged(
  override: SourceOverride,
  currentRevision: number,
  latestGeneratedSourceHash: Sha256Hex,
): boolean {
  return (
    override.baseRevision !== currentRevision || override.baseHash !== latestGeneratedSourceHash
  );
}
