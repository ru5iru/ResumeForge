export {
  compilerAssetEntrySchema,
  compilerAssetManifestSchema,
  computeSha256Hex,
  loadVerifiedCompilerAssets,
} from './assetLoader';
export type {
  AssetFetchLike,
  AssetLoadError,
  AssetLoadErrorCode,
  AssetLoadResult,
  AssetResponseLike,
  CompilerAssetEntry,
  CompilerAssetManifest,
} from './assetLoader';
export {
  MAX_COMPILE_ASSETS,
  MAX_COMPILE_ASSET_BYTES,
  PHOTO_ASSET_PATH,
  buildCompileAssets,
  buildWorkerFiles,
  sourceReferencesPhoto,
  validateCompileAssets,
} from './compileAssets';
export type { CompileAsset, CompileAssetError, CompileAssetErrorCode } from './compileAssets';
export type { CompileRequest, CompileResult, CompilerPort } from './contract';
export { createLatestJobCoordinator } from './latestJobCoordinator';
export type {
  CompiledPreviewArtifact,
  CompileTargetKey,
  CoordinatedCompileOutcome,
  CoordinatedCompileRequest,
  LatestJobCoordinator,
  LatestJobCoordinatorState,
} from './latestJobCoordinator';
export { MAX_PARSED_DIAGNOSTICS, MAX_PARSED_LOG_CHARS, parseCompilerLog } from './logParser';
export type {
  CompilerDiagnostic,
  CompilerDiagnosticSeverity,
  ParsedCompilerLog,
} from './logParser';
export {
  createBusyTexCompilerAdapter,
  hasValidPdfHeader,
  isApprovedLocalAssetUrl,
} from './busytexAdapter';
export type {
  BusyTexAdapterOptions,
  CompilerWorkerErrorEvent,
  CompilerWorkerLike,
  CompilerWorkerMessageEvent,
} from './busytexAdapter';
export {
  clearSessionVerifiedManifestHashes,
  getSessionVerifiedManifestHash,
  hashBufferOffMainThread,
  recordSessionVerifiedManifestHash,
  wasLastWorkerInitRehashSkipped,
} from './sessionVerification';
export { createCompilerWorkerLifecycle } from './workerLifecycle';
export type {
  CompilerWorkerLifecycle,
  CompilerWorkerLifecycleOptions,
  WorkerLifecycleSnapshot,
  WorkerLifecycleStatus,
} from './workerLifecycle';
export {
  COMPILER_PROTOCOL_VERSION,
  createTransferableSuccessResult,
  parseWorkerRequestMessage,
  parseWorkerResponseMessage,
  toTransferablePdfBuffer,
} from './workerProtocol';
export type {
  CompileProgressStage,
  ProtocolParseResult,
  WorkerCancelRequest,
  WorkerCompileRequest,
  WorkerFailureResultResponse,
  WorkerInitRequest,
  WorkerProgressResponse,
  WorkerReadyResponse,
  WorkerRequestMessage,
  WorkerResponseMessage,
  WorkerSuccessResultResponse,
} from './workerProtocol';
