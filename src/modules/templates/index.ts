export {
  ACCENT_PALETTE,
  applyAccentToLatexText,
  buildAccentPreambleLines,
  computeContrastRatioAgainstWhite,
  formatAccentRule,
  formatClassicAccentHrule,
} from './accentPalette';
export type { AccentPaletteEntry } from './accentPalette';
export {
  ACADEMIC_TEMPLATE_PACKAGES,
  academicTemplate,
  renderAcademicTemplate,
} from './academicTemplate';
export { formatLatexBulletText, renderLatexBulletList } from './bulletRenderer';
export type { LatexBulletListOptions } from './bulletRenderer';
export {
  CLASSIC_TEMPLATE_PACKAGES,
  classicTemplate,
  renderClassicTemplate,
} from './classicTemplate';
export {
  COMPACT_TEMPLATE_PACKAGES,
  compactTemplate,
  renderCompactTemplate,
} from './compactTemplate';
export { ENTRY_TEMPLATE_PACKAGES, entryTemplate, renderEntryTemplate } from './entryTemplate';
export { formatLatexDateRange, formatLatexPartialDate } from './dateFormatter';
export type { LatexDateFormatOptions, LatexDateRangeInput } from './dateFormatter';
export { DOCUMENT_LANGUAGE_TABLES, getDocumentLanguageStrings } from './documentLanguage';
export type { DocumentLanguageStrings } from './documentLanguage';
export { BUILTIN_TEMPLATES, defaultTemplateRegistry } from './defaultRegistry';
export { escapeLatexInline, escapeLatexText } from './escapeLatex';
export { detectUnsupportedLatexScripts, isSupportedPdfLatexCodePoint } from './scriptScope';
export type { UnsupportedScriptWarning } from './scriptScope';
export { encodeSafeLatexUrl, renderSafeHyperlink } from './hyperlink';
export type { HyperlinkRenderResult, SafeHyperlinkOptions, SafeUrlResult } from './hyperlink';
export { buildBoundedLatexPreamble, getBoundedEntrySpacing } from './layoutPreamble';
export type { BoundedPreambleOptions } from './layoutPreamble';
export { MODERN_TEMPLATE_PACKAGES, modernTemplate, renderModernTemplate } from './modernTemplate';
export {
  extractCompiledPageCount,
  findForbiddenClipOrShrinkMacros,
  parseCompilerOverflowWarnings,
} from './overflowHandling';
export type { OverflowWarning, OverflowWarningKind } from './overflowHandling';
export {
  PROFESSIONAL_TEMPLATE_PACKAGES,
  professionalTemplate,
  renderProfessionalTemplate,
} from './professionalTemplate';
export {
  TECHNICAL_TEMPLATE_PACKAGES,
  technicalTemplate,
  renderTechnicalTemplate,
} from './technicalTemplate';
export {
  hasRenderableSectionContent,
  renderLatexSections,
  resolveRenderableSections,
  STANDARD_SECTION_HEADINGS,
} from './sectionRenderer';
export type {
  ResolvedSection,
  SectionBodyRenderer,
  SectionHeadingRenderer,
} from './sectionRenderer';
export { createTemplateRegistry, FULL_TEMPLATE_OPTIONS_MANIFEST } from './templateRegistry';
export type {
  RenderedLatexTemplate,
  ResumeTemplateDefinition,
  TemplateDefaultLayout,
  TemplateDensity,
  TemplateEngine,
  TemplateLookupError,
  TemplateLookupErrorCode,
  TemplateLookupResult,
  TemplateMetadata,
  TemplateOptionsManifest,
  TemplateRegistry,
  TemplateRenderResult,
  TemplateSpecimenClasses,
  TemplateSyntheticPreview,
} from './templateRegistry';
export {
  PHOTO_HEADER_TEMPLATE_PACKAGES,
  photoHeaderTemplate,
  renderPhotoBox,
  renderPhotoHeaderTemplate,
} from './photoHeaderTemplate';
export {
  CREATIVE_TEMPLATE_PACKAGES,
  creativeTemplate,
  renderCreativeTemplate,
} from './creativeTemplate';
export {
  EXECUTIVE_TEMPLATE_PACKAGES,
  executiveTemplate,
  renderExecutiveTemplate,
} from './executiveTemplate';
export {
  EUROPASS_STYLE_TEMPLATE_PACKAGES,
  europassStyleTemplate,
  renderEuropassStyleTemplate,
} from './europassStyleTemplate';
export {
  PHOTO_SIDEBAR_SECTION_KEYS,
  PHOTO_SIDEBAR_TEMPLATE_PACKAGES,
  photoSidebarTemplate,
  renderPhotoSidebarTemplate,
} from './photoSidebarTemplate';
