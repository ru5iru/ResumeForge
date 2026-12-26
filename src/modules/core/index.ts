export { createId, entityIdSchema, isValidId, nowUtcTimestamp, utcTimestampSchema } from './ids';
export type { EntityId, UtcTimestamp } from './ids';
export {
  comparePartialDates,
  dateRangeSchema,
  formatPartialDate,
  isReversedDateRange,
  MAX_RESUME_YEAR,
  MIN_RESUME_YEAR,
  partialDateSchema,
} from './dates';
export type { DateRange, PartialDate } from './dates';
export {
  contactEmailSchema,
  contactLinkSchema,
  contactSchema,
  createEmptyContact,
  isSafeContactUrl,
  isValidContactEmail,
  MAX_FULL_NAME_LENGTH,
  MAX_LINK_LABEL_LENGTH,
  MAX_LOCATION_LENGTH,
  MAX_PHONE_LENGTH,
  safeContactUrlSchema,
} from './contact';
export type { Contact, ContactLink } from './contact';
export {
  bulletItemSchema,
  createEmptyExperienceEntry,
  experienceEntrySchema,
  experienceSectionSchema,
} from './experience';
export type { BulletItem, ExperienceEntry, ExperienceSection } from './experience';
export {
  createEmptyEducationEntry,
  educationEntrySchema,
  educationSectionSchema,
} from './education';
export type { EducationEntry, EducationSection } from './education';
export {
  createEmptySkillCategory,
  normalizeSkillCategoryWhitespace,
  normalizeSkillsSectionWhitespace,
  reorderSkillCategories,
  reorderSkillItems,
  skillCategorySchema,
  skillItemSchema,
  skillsSectionSchema,
} from './skills';
export type { SkillCategory, SkillItem, SkillsSection } from './skills';
export {
  createEmptyProjectEntry,
  isSafeHttpUrl,
  projectEntrySchema,
  projectLinkSchema,
  projectsSectionSchema,
  projectTechnologySchema,
  safeHttpUrlSchema,
} from './projects';
export type { ProjectEntry, ProjectLink, ProjectsSection, ProjectTechnology } from './projects';
export {
  certificationEntrySchema,
  certificationsSectionSchema,
  createEmptyCertificationEntry,
} from './certifications';
export type { CertificationEntry, CertificationsSection } from './certifications';
export {
  achievementsSectionSchema,
  createCustomSection,
  customSectionSchema,
  customSectionsListSchema,
  getNonEmptyItems,
  getRenderableCustomSections,
  getRenderableOptionalSections,
  isSectionEmpty,
  languagesSectionSchema,
  publicationsSectionSchema,
  toCustomSectionKey,
} from './optionalSections';
export type {
  AchievementsSection,
  CustomSection,
  CustomSectionsList,
  LanguagesSection,
  OptionalSectionsInput,
  PublicationsSection,
  RenderableOptionalSections,
} from './optionalSections';
export {
  ACCENT_COLOR_HEX,
  COLOR_KEYS,
  contrastRatio,
  DEFAULT_PAGE_BACKGROUND,
  DEFAULT_TEXT_COLOR,
  effectiveColors,
  evaluateColorContrast,
  HEX_COLOR_PATTERN,
  hexColorSchema,
  hexToRgb,
  MIN_ACCENT_CONTRAST,
  MIN_TEXT_CONTRAST,
  relativeLuminance,
  resumeColorsSchema,
} from './colors';
export type { ColorContrastIssue, ColorKey, ResumeColors } from './colors';
export {
  PHOTO_JPEG_QUALITY,
  PHOTO_MAX_ALT_LENGTH,
  PHOTO_LOW_RESOLUTION_PX,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_INPUT_BYTES,
  PHOTO_MAX_PX,
  PHOTO_MIN_PX,
  PHOTO_SHAPES,
  PHOTO_TARGET_PX,
  bytesToBase64,
  computeSquareCrop,
  decodedBase64Length,
  isLowResolutionCrop,
  photoShapeSchema,
  photoToBytes,
  resumePhotoSchema,
} from './photo';
export type { PhotoShape, ResumePhoto, SquareCrop } from './photo';
export {
  ACCENT_COLOR_IDS,
  accentColorIdSchema,
  APPROVED_FONT_IDS,
  approvedFontIdSchema,
  createDefaultLayoutSettings,
  DATE_STYLES,
  dateStyleSchema,
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_TEMPLATE_VERSION,
  DOCUMENT_LANGUAGES,
  documentLanguageSchema,
  getLocaleDefaultPageSize,
  layoutSettingsSchema,
  MAX_FONT_SIZE_PT,
  MAX_MARGIN_MM,
  MIN_FONT_SIZE_PT,
  MIN_MARGIN_MM,
  PAGE_SIZES,
  pageSizeSchema,
  SPACING_MODES,
  MAX_SECTION_SPACING_ENTRIES,
  SECTION_SPACING_BOUNDS,
  SECTION_SPACING_KEYS,
  sectionSpacingEntrySchema,
  sectionSpacingSchema,
  SPACING_OVERRIDE_BOUNDS,
  SPACING_OVERRIDE_KEYS,
  spacingModeSchema,
  spacingOverridesSchema,
  TEMPLATE_IDS,
  templateIdSchema,
  templateVersionSchema,
} from './layout';
export type {
  AccentColorId,
  ApprovedFontId,
  DateStyle,
  DocumentLanguage,
  LayoutSettings,
  PageSize,
  SpacingMode,
  SectionSpacing,
  SectionSpacingEntry,
  SectionSpacingKey,
  SpacingOverrideKey,
  SpacingOverrides,
  TemplateId,
} from './layout';
export {
  createEmptyVolunteerEntry,
  volunteerEntrySchema,
  volunteerSectionSchema,
} from './volunteer';
export type { VolunteerEntry, VolunteerSection } from './volunteer';
export {
  createEmptyResumeDocument,
  parseResumeDocument,
  RESUME_SCHEMA_VERSION,
  resumeDocumentBaseSchema,
  resumeDocumentSchema,
  sectionKeySchema,
  STANDARD_SECTION_KEYS,
} from './resume';
export type {
  ParseResumeDocumentResult,
  ResumeDocument,
  ResumeValidationIssue,
  SectionKey,
  StandardSectionKey,
} from './resume';
export {
  generatedArtifactSchema,
  isArtifactCurrent,
  isSourceOverrideDiverged,
  isValidationCurrent,
  MAX_CUSTOM_SOURCE_LENGTH,
  sha256HexSchema,
  SOURCE_MODES,
  sourceModeSchema,
  sourceOverrideSchema,
  VALIDATION_SEVERITIES,
  VALIDATION_STATUSES,
  validationReportSchema,
  validationRuleResultSchema,
  validationSeveritySchema,
  validationStatusSchema,
  versionSnapshotSchema,
} from './artifacts';
export type {
  ActiveCompileContext,
  ActiveValidationContext,
  GeneratedArtifact,
  Sha256Hex,
  SourceMode,
  SourceOverride,
  ValidationReport,
  ValidationRuleResult,
  ValidationSeverity,
  ValidationStatus,
  VersionSnapshot,
} from './artifacts';
export { MAX_RESUME_TITLE_LENGTH, validateResumeTitle } from './resumeTitle';
export type { ResumeTitleValidation } from './resumeTitle';
export { formatLocalTimestamp } from './localTime';
