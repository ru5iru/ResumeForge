export const SHELL_SW_URL = '/sw.js';

export const SECURE_CONTEXT_REQUIREMENT_NOTE =
  'Offline shell caching requires a secure context (HTTPS or localhost) and browser Service Worker support.';

export interface ServiceWorkerContainerLike {
  register(
    scriptURL: string,
    options?: { readonly scope?: string },
  ): Promise<{ readonly scope: string }>;
}

export interface ServiceWorkerEnvLike {
  readonly isSecureContext: boolean;
  readonly serviceWorker?: ServiceWorkerContainerLike | undefined;
}

export type ServiceWorkerRegistrationResult =
  | { readonly ok: true; readonly scope: string }
  | {
      readonly ok: false;
      readonly reason: 'INSECURE_CONTEXT' | 'UNSUPPORTED' | 'REGISTRATION_FAILED';
      readonly message: string;
    };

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
    const registration = await resolvedEnv.serviceWorker.register(SHELL_SW_URL, {
      scope: '/',
    });
    return {
      ok: true,
      scope: registration.scope,
    };
  } catch (err) {
    return {
      ok: false,
      reason: 'REGISTRATION_FAILED',
      message: `Service Worker registration failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
