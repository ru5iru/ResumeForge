import { describe, expect, it } from 'vitest';
import {
  registerShellServiceWorker,
  SECURE_CONTEXT_REQUIREMENT_NOTE,
  SHELL_SW_URL,
} from './serviceWorkerRegistration';

describe('serviceWorkerRegistration (RF-138)', () => {
  it('blocks registration cleanly in insecure contexts or unsupported browsers with documented secure-context guidance', async () => {
    const insecure = await registerShellServiceWorker({
      isSecureContext: false,
      serviceWorker: { register: async () => ({ scope: '/' }) },
    });
    expect(insecure.ok).toBe(false);
    if (!insecure.ok) {
      expect(insecure.reason).toBe('INSECURE_CONTEXT');
      expect(insecure.message).toBe(SECURE_CONTEXT_REQUIREMENT_NOTE);
    }

    const unsupported = await registerShellServiceWorker({
      isSecureContext: true,
      serviceWorker: undefined,
    });
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) {
      expect(unsupported.reason).toBe('UNSUPPORTED');
      expect(unsupported.message).toBe(SECURE_CONTEXT_REQUIREMENT_NOTE);
    }
  });

  it('registers /sw.js inside a secure context and handles registration errors cleanly', async () => {
    let registeredUrl = '';
    const okResult = await registerShellServiceWorker({
      isSecureContext: true,
      serviceWorker: {
        register: async (url, options) => {
          registeredUrl = url;
          return { scope: options?.scope ?? '/' };
        },
      },
    });
    expect(okResult.ok).toBe(true);
    expect(registeredUrl).toBe(SHELL_SW_URL);

    const errResult = await registerShellServiceWorker({
      isSecureContext: true,
      serviceWorker: {
        register: async () => {
          throw new Error('Blocked by browser policy');
        },
      },
    });
    expect(errResult.ok).toBe(false);
    if (!errResult.ok) {
      expect(errResult.reason).toBe('REGISTRATION_FAILED');
      expect(errResult.message).toContain('Blocked by browser policy');
    }
  });
});
