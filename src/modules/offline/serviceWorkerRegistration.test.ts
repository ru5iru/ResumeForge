import { describe, expect, it } from 'vitest';
import {
  registerShellServiceWorker,
  resolveShellServiceWorkerTarget,
  SECURE_CONTEXT_REQUIREMENT_NOTE,
  SHELL_SW_URL,
} from './serviceWorkerRegistration';

describe('serviceWorkerRegistration (RF-138, RF-203)', () => {
  it('blocks registration cleanly in insecure contexts or unsupported browsers with documented secure-context guidance', async () => {
    const insecure = await registerShellServiceWorker({
      isSecureContext: false,
      baseUri: 'https://example.invalid/',
      serviceWorker: { register: async () => ({ scope: '/' }) },
    });
    expect(insecure.ok).toBe(false);
    if (!insecure.ok) {
      expect(insecure.reason).toBe('INSECURE_CONTEXT');
      expect(insecure.message).toBe(SECURE_CONTEXT_REQUIREMENT_NOTE);
    }

    const unsupported = await registerShellServiceWorker({
      isSecureContext: true,
      baseUri: 'https://example.invalid/',
      serviceWorker: undefined,
    });
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) {
      expect(unsupported.reason).toBe('UNSUPPORTED');
      expect(unsupported.message).toBe(SECURE_CONTEXT_REQUIREMENT_NOTE);
    }
  });

  it('uses a relative script URL so the worker is never registered at the origin root by accident', () => {
    expect(SHELL_SW_URL).toBe('./sw.js');
    expect(SHELL_SW_URL.startsWith('/')).toBe(false);
  });

  it.each([
    ['https://ru5iru.github.io/ResumeForge/', '/ResumeForge/sw.js', '/ResumeForge/'],
    ['https://ru5iru.github.io/ResumeForge/#/editor/abc', '/ResumeForge/sw.js', '/ResumeForge/'],
    ['https://ru5iru.github.io/ResumeForge/index.html', '/ResumeForge/sw.js', '/ResumeForge/'],
    ['https://resumes.example/', '/sw.js', '/'],
  ])('resolves %s to script %s and scope %s', (baseUri, scriptPath, scopePath) => {
    const target = resolveShellServiceWorkerTarget(baseUri);
    expect(new URL(target.scriptUrl).pathname).toBe(scriptPath);
    expect(new URL(target.scope).pathname).toBe(scopePath);
  });

  it('registers under the sub-path with a scope that never exceeds it, and handles registration errors cleanly', async () => {
    let registeredUrl = '';
    let registeredScope = '';
    const okResult = await registerShellServiceWorker({
      isSecureContext: true,
      baseUri: 'https://ru5iru.github.io/ResumeForge/#/',
      serviceWorker: {
        register: async (url, options) => {
          registeredUrl = url;
          registeredScope = options?.scope ?? '';
          return { scope: registeredScope };
        },
      },
    });
    expect(okResult.ok).toBe(true);
    expect(registeredUrl).toBe('https://ru5iru.github.io/ResumeForge/sw.js');
    expect(registeredScope).toBe('https://ru5iru.github.io/ResumeForge/');

    const errResult = await registerShellServiceWorker({
      isSecureContext: true,
      baseUri: 'https://ru5iru.github.io/ResumeForge/',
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

  it('fails visibly instead of guessing when the base URL is malformed', async () => {
    const result = await registerShellServiceWorker({
      isSecureContext: true,
      baseUri: 'not a url',
      serviceWorker: { register: async () => ({ scope: '/' }) },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('REGISTRATION_FAILED');
    }
  });
});
