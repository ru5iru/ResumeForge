export { createCustomSourceOverride, resolveSourceWorkspaceState } from './customSourceModel';
export type { CustomSourceWorkspaceState } from './customSourceModel';
export { EditorSourceWorkspace } from './EditorSourceWorkspace';
export type { ActiveSourceSnapshot, EditorSourceWorkspaceProps } from './EditorSourceWorkspace';
export { evaluateTemplateChangeGuard, resolveDivergenceAction } from './divergenceGuardModel';
export type {
  DivergenceResolutionAction,
  DivergenceResolutionResult,
  ResolveDivergenceInput,
  TemplateChangeGuardResult,
} from './divergenceGuardModel';
// LatexCodeEditor and latexEditorModel are intentionally not re-exported here: importing them
// statically would pull CodeMirror into the editor page's main chunk (RF-213).
export { SourceDivergenceGuard } from './SourceDivergenceGuard';
export type { SourceDivergenceGuardProps } from './SourceDivergenceGuard';
