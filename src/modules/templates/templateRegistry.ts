import {
  ACCENT_COLOR_IDS,
  APPROVED_FONT_IDS,
  MAX_FONT_SIZE_PT,
  MAX_MARGIN_MM,
  MIN_FONT_SIZE_PT,
  MIN_MARGIN_MM,
  PAGE_SIZES,
  SPACING_MODES,
  templateVersionSchema,
} from '../core';
import type {
  AccentColorId,
  ApprovedFontId,
  PageSize,
  ResumeDocument,
  SpacingMode,
  SpacingOverrideKey,
  StandardSectionKey,
  TemplateId,
} from '../core';

export type TemplateEngine = 'pdflatex';

export interface TemplateSpecimenClasses {
  readonly sheet: string;
  readonly name: string;
  readonly role: string;
  readonly list: string;
}

export interface TemplateSyntheticPreview {
  readonly id: TemplateId;
  readonly sampleName: string;
  readonly sampleRole: string;
  readonly typographyNote: string;
  readonly sampleLines: readonly string[];
}

export interface TemplateDefaultLayout {
  readonly fontSizePt: number;
  readonly marginMm: number;
  readonly spacing: SpacingMode;
}

export type TemplateDensity = 'compact' | 'balanced' | 'spacious';

export interface TemplateOptionsManifest {
  readonly pageSizes: readonly PageSize[];
  readonly fontIds: readonly ApprovedFontId[];
  readonly fontSizePt: { readonly min: number; readonly max: number };
  readonly marginMm: { readonly min: number; readonly max: number };
  readonly spacings: readonly SpacingMode[];
  readonly accents: readonly AccentColorId[];
  /** Optional per-template narrowing of the `spacingOverrides` bounds (ADR-0009). */
  readonly spacingLimits?: Readonly<
    Partial<Record<SpacingOverrideKey, { readonly min: number; readonly max: number }>>
  >;
  readonly note?: string | undefined;
}

export const FULL_TEMPLATE_OPTIONS_MANIFEST: Readonly<TemplateOptionsManifest> = Object.freeze({
  pageSizes: PAGE_SIZES,
  fontIds: APPROVED_FONT_IDS,
  fontSizePt: Object.freeze({ min: MIN_FONT_SIZE_PT, max: MAX_FONT_SIZE_PT }),
  marginMm: Object.freeze({ min: MIN_MARGIN_MM, max: MAX_MARGIN_MM }),
  spacings: SPACING_MODES,
  accents: ACCENT_COLOR_IDS,
});

export interface TemplateMetadata {
  readonly id: TemplateId;
  readonly version: string;
  readonly name: string;
  readonly description: string;
  readonly engine: TemplateEngine;
  readonly requiredPackages: readonly string[];
  /** False for layouts with a sidebar; ATS reading order is checked per template. */
  readonly singleColumn: boolean;
  /** True when the template draws the optional resume headshot (ADR-0011). Others ignore it. */
  readonly supportsPhoto?: boolean | undefined;
  readonly recommendedMaxPages: number;
  readonly bestFor: string;
  readonly typicalLength: string;
  readonly density: TemplateDensity;
  readonly recommendedSectionOrder: readonly StandardSectionKey[];
  readonly defaultLayout?: TemplateDefaultLayout | undefined;
  readonly supportedOptions?: TemplateOptionsManifest | undefined;
  readonly syntheticPreview: TemplateSyntheticPreview;
  readonly specimenClasses: TemplateSpecimenClasses;
}

export interface RenderedLatexTemplate {
  readonly templateId: TemplateId;
  readonly templateVersion: string;
  readonly engine: TemplateEngine;
  readonly source: string;
}

export interface ResumeTemplateDefinition {
  readonly metadata: TemplateMetadata;
  render(document: ResumeDocument): RenderedLatexTemplate;
}

export type TemplateLookupErrorCode = 'UNKNOWN_TEMPLATE_ID' | 'VERSION_MISMATCH';

export interface TemplateLookupError {
  readonly code: TemplateLookupErrorCode;
  readonly message: string;
  readonly requestedId: string;
  readonly requestedVersion?: string | undefined;
  readonly pinnedVersion?: string | undefined;
  readonly availableIds: readonly TemplateId[];
}

export type TemplateLookupResult =
  | { readonly ok: true; readonly template: ResumeTemplateDefinition }
  | { readonly ok: false; readonly error: TemplateLookupError };

export type TemplateRenderResult =
  | { readonly ok: true; readonly value: RenderedLatexTemplate }
  | { readonly ok: false; readonly error: TemplateLookupError };

export interface TemplateRegistry {
  list(): readonly TemplateMetadata[];
  get(id: string, pinnedVersion?: string): TemplateLookupResult;
  render(document: ResumeDocument, overrideTemplateId?: string): TemplateRenderResult;
}

export function createTemplateRegistry(
  definitions: readonly ResumeTemplateDefinition[],
): TemplateRegistry {
  const byId = new Map<string, ResumeTemplateDefinition>();

  for (const def of definitions) {
    const versionCheck = templateVersionSchema.safeParse(def.metadata.version);
    if (!versionCheck.success) {
      throw new Error(
        `Invalid template version "${def.metadata.version}" for template "${def.metadata.id}": ${versionCheck.error.issues[0]?.message ?? 'must be semver'}`,
      );
    }
    if (byId.has(def.metadata.id)) {
      throw new Error(`Duplicate template ID registered: "${def.metadata.id}"`);
    }
    byId.set(def.metadata.id, def);
  }

  const availableIds = [...byId.values()].map((d) => d.metadata.id);

  function get(id: string, pinnedVersion?: string): TemplateLookupResult {
    const template = byId.get(id);
    if (!template) {
      return {
        ok: false,
        error: {
          code: 'UNKNOWN_TEMPLATE_ID',
          message: `Unknown template ID "${id}". Available templates: ${availableIds.join(', ') || 'none'}.`,
          requestedId: id,
          ...(pinnedVersion !== undefined ? { requestedVersion: pinnedVersion } : {}),
          availableIds,
        },
      };
    }

    if (pinnedVersion !== undefined && pinnedVersion !== template.metadata.version) {
      return {
        ok: false,
        error: {
          code: 'VERSION_MISMATCH',
          message: `Template "${id}" is pinned to version ${template.metadata.version}, but version ${pinnedVersion} was requested.`,
          requestedId: id,
          requestedVersion: pinnedVersion,
          pinnedVersion: template.metadata.version,
          availableIds,
        },
      };
    }

    return { ok: true, template };
  }

  return {
    list() {
      return [...byId.values()].map((d) => d.metadata);
    },
    get,
    render(document: ResumeDocument, overrideTemplateId?: string): TemplateRenderResult {
      const targetId = overrideTemplateId ?? document.layout.templateId;
      const expectedVersion =
        overrideTemplateId === undefined ? document.layout.templateVersion : undefined;
      const lookup = get(targetId, expectedVersion);
      if (!lookup.ok) {
        return lookup;
      }
      return {
        ok: true,
        value: lookup.template.render(document),
      };
    },
  };
}
