import type { Plugin } from 'vite';

export const BUILD_ID_TOKEN: string;
export const PRECACHE_URLS_TOKEN: string;

export interface ShellPrecache {
  readonly buildId: string;
  readonly urls: readonly string[];
}

export function buildShellPrecache(outDir: string): ShellPrecache;
export function applyShellPrecache(swSource: string, precache: ShellPrecache): string;
export function shellPrecachePlugin(): Plugin;
