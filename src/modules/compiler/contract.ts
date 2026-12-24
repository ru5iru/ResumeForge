import type { CompileAsset } from './compileAssets';

/** Proposed provider boundary. No compiler implementation is bundled. */
export interface CompileRequest {
  readonly jobId: string;
  readonly source: string;
  /** Binary files written next to main.tex (only the headshot, see compileAssets.ts). */
  readonly assets?: readonly CompileAsset[];
  readonly timeoutMs: number;
}
export type CompileResult =
  | {
      readonly jobId: string;
      readonly status: 'success';
      readonly pdf: Uint8Array;
      readonly log: string;
    }
  | {
      readonly jobId: string;
      readonly status: 'error' | 'cancelled' | 'timeout';
      readonly code: string;
      readonly log: string;
    };
export interface CompilerPort {
  initialize(): Promise<void>;
  compile(request: CompileRequest): Promise<CompileResult>;
  cancel(jobId: string): void;
  dispose(): void;
}
