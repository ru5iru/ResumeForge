import type { UpdateRegistrationLike } from './appUpdateStore';
/** Relative to the document base so the app works at `/` and under `/ResumeForge/`. */
export const SHELL_SW_URL = './sw.js';
export const SHELL_SW_SCOPE = './';

export const SECURE_CONTEXT_REQUIREMENT_NOTE =
  'Offline shell caching requires a secure context (HTTPS or localhost) and browser Service Worker support.';

export interface ServiceWorkerContainerLike {
  register(
    scriptURL: string,
    options?: { readonly scope?: string },
  ): Promise<{ readonly scope: string } & UpdateRegistrationLike>;
}

export interface ServiceWorkerEnvLike {
  readonly isSecureContext: boolean;
  readonly serviceWorker?: ServiceWorkerContainerLike | undefined;
  /** Document base URI used to resolve the worker script and scope; defaults to `document.baseURI`. */
  readonly baseUri?: string | undefined;
}

export type ServiceWorkerRegistrationResult =
  | { readonly ok: true; readonly scope: string; readonly registration: UpdateRegistrationLike }
  | {
      readonly ok: false;
      readonly reason: 'INSECURE_CONTEXT' | 'UNSUPPORTED' | 'REGISTRATION_FAILED';
      readonly message: string;
    };

/**
 * Resolves the worker script URL and scope against the document base, so a
 * deployment under a sub-path (for example `/ResumeForge/`) registers
 * `/ResumeForge/sw.js` with scope `/ResumeForge/` rather than the origin root.
 */
export function resolveShellServiceWorkerTarget(baseUri: string): {
  readonly scriptUrl: string;
  readonly scope: string;
} {
  return {
    scriptUrl: new URL(SHELL_SW_URL, baseUri).href,
    scope: new URL(SHELL_SW_SCOPE, baseUri).href,
  };
}

/**
 * Registers the same-origin app-shell service worker only when running inside
 * a secure context (HTTPS or localhost) with Service Worker API support.
 */
export async function registerShellServiceWorker(
  env?: ServiceWorkerEnvLike,
): Promise<ServiceWorkerRegistrationResult> {
  const resolvedEnv: ServiceWorkerEnvLike = env ?? {
    isSecureContext: typeof window !== 'undefined' && window.isSecureContext === true,
    serviceWorker:
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker
        : undefined,
    baseUri: typeof document !== 'undefined' ? document.baseURI : undefined,
  };

  if (!resolvedEnv.isSecureContext) {
    return {
      ok: false,
      reason: 'INSECURE_CONTEXT',
      message: SECURE_CONTEXT_REQUIREMENT_NOTE,
    };
  }

  if (!resolvedEnv.serviceWorker) {
    return {
      ok: false,
      reason: 'UNSUPPORTED',
      message: SECURE_CONTEXT_REQUIREMENT_NOTE,
    };
  }

  try {
    const baseUri =
      resolvedEnv.baseUri ?? (typeof location !== 'undefined' ? location.href : undefined);
    if (!baseUri) {
      return {
        ok: false,
        reason: 'REGISTRATION_FAILED',
        message: 'Service Worker registration failed: no document base URL is available.',
      };
    }
    const target = resolveShellServiceWorkerTarget(baseUri);
    const registration = await resolvedEnv.serviceWorker.register(target.scriptUrl, {
      scope: target.scope,
    });
    return {
      ok: true,
      scope: registration.scope,
      registration,
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'REGISTRATION_FAILED',
      message: `Service Worker registration failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
