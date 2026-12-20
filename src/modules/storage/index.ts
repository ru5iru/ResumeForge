export { createAutosaveService } from './autosaveService';
export type {
  AutosaveController,
  AutosaveOptions,
  AutosaveState,
  AutosaveStatus,
  NavigationEventTarget,
} from './autosaveService';
export { resolveConflictByDuplicate, resolveConflictByReload } from './conflictResolution';
export type { ConflictResolutionDeps } from './conflictResolution';
export { checkStorageHealth, DB_NAME, DB_SCHEMA_VERSION, DB_STORE_SCHEMAS } from './db';
export type {
  DraftRecord,
  PreferenceRecord,
  StorageHealthResult,
  StoredArtifactRecord,
  StoreName,
} from './db';
export {
  openAndMigrateDatabase,
  STORAGE_MIGRATIONS,
  validateMigrationRegistry,
} from './migrations';
export type { MigrationOpenResult, StorageMigrationStep } from './migrations';
export { createGenerationRepository, generationRepository } from './generationRepository';
export type {
  GenerationFallbackDownloads,
  GenerationRepository,
  PersistedGenerationBundle,
  PersistGenerationInput,
  PersistGenerationOutcome,
} from './generationRepository';
export { draftRepository } from './draftRepository';
export type { DraftRecoveryDecision, DraftRepository, SaveDraftInput } from './draftRepository';
export {
  buildEmergencyResumeExport,
  getStorageQuotaEstimate,
  isStorageRecoveryError,
  requestPersistentStorage,
} from './quotaRecovery';
export type {
  EmergencyExportArtifact,
  EmergencyExportPayload,
  StorageManagerLike,
  StorageQuotaEstimate,
} from './quotaRecovery';
export {
  captureResumeBundle,
  mapStorageError,
  pickUniqueDefaultTitle,
  restoreResumeBundle,
  resumeRepository,
} from './resumeRepository';
export type {
  CreateResumeInput,
  DeletedResumeBundle,
  DeleteResumeResult,
  DuplicateResumeOptions,
  ResumeRepository,
  StorageError,
  StorageResult,
  UpdateResumePatch,
} from './resumeRepository';
export {
  BACKUP_REMINDER_DAYS,
  BACKUP_REMINDER_DISMISSED_KEY,
  describeBrowserStorageRisk,
  dismissBackupReminder,
  ensurePersistentStorageRequestedOnce,
  evaluateBackupReminder,
  LAST_BACKUP_AT_KEY,
  loadBackupReminderDismissedAt,
  loadLastBackupAt,
  PERSIST_REQUESTED_KEY,
  recordBackupTimestamp,
} from './dataSafetyNudges';
export type { BackupReminderDecision, KeyValueStorageLike } from './dataSafetyNudges';
export { isBrowserStorageAvailable } from './storageAvailability';
export {
  createSourceOverrideRepository,
  sourceOverrideRepository,
} from './sourceOverrideRepository';
export type { SaveSourceOverrideInput, SourceOverrideRepository } from './sourceOverrideRepository';
export { versionRepository } from './versionRepository';
export type { CreateSnapshotInput, VersionRepository } from './versionRepository';
