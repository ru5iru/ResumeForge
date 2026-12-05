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
