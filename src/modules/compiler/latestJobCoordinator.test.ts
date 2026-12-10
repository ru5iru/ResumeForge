import { describe, expect, it } from 'vitest';
import { computeSha256Hex } from './assetLoader';
import type { CompileRequest, CompileResult, CompilerPort } from './contract';
import { createLatestJobCoordinator } from './latestJobCoordinator';
import { createCompilerWorkerLifecycle } from './workerLifecycle';

describe('createLatestJobCoordinator (RF-104)', () => {
  it('ignores stale out-of-order results so they never replace the latest preview or export', async () => {
    const pdfRev1 = new TextEncoder().encode('%PDF-1.4\n%rev1\n%%EOF');
    const pdfRev2 = new TextEncoder().encode('%PDF-1.4\n%rev2\n%%EOF');

    let resolveRev1!: (result: CompileResult) => void;
    let markRev1Started!: () => void;
    const rev1Started = new Promise<void>((resolve) => {
      markRev1Started = resolve;
    });
    let callCount = 0;

    // Adapter where job 1 resolves LATE (after job 2 has already succeeded)
    const adapter: CompilerPort = {
      async initialize() {},
      compile(request: CompileRequest): Promise<CompileResult> {
        callCount += 1;
        if (callCount === 1) {
          return new Promise<CompileResult>((resolve) => {
            resolveRev1 = resolve;
            markRev1Started();
          });
        }
        return Promise.resolve({
          jobId: request.jobId,
          status: 'success',
          pdf: pdfRev2,
          log: 'rev2 ok',
        });
      },
      cancel() {
        // Intentionally do NOT resolve job 1 immediately to simulate a slow/late worker message
      },
      dispose() {},
    };

    const lifecycle = createCompilerWorkerLifecycle({ createAdapter: () => adapter });
    const coordinator = createLatestJobCoordinator(lifecycle);

    const source1 = '\\documentclass{article}\\begin{document}Rev 1\\end{document}';
    const source2 = '\\documentclass{article}\\begin{document}Rev 2\\end{document}';
    const hash1 = await computeSha256Hex(new TextEncoder().encode(source1));
    const hash2 = await computeSha256Hex(new TextEncoder().encode(source2));

    const p1 = coordinator.compileLatest({
      resumeId: 'res-1',
      revision: 1,
      source: source1,
      templateId: 'classic',
      templateVersion: '1.0.0',
    });

    // Wait deterministically until p1 has entered adapter.compile
    await rev1Started;

    // Submit rev 2 while rev 1 is still in flight
    const p2 = coordinator.compileLatest({
      resumeId: 'res-1',
      revision: 2,
      source: source2,
      templateId: 'classic',
      templateVersion: '1.0.0',
    });

    // Now resolve stale rev 1 first -> coordinator must mark it stale & ignore it
    resolveRev1({
      jobId: 'compile-1-res-1-r1',
      status: 'success',
      pdf: pdfRev1,
      log: 'rev1 late',
    });

    const [outcome1, outcome2] = await Promise.all([p1, p2]);
    expect(outcome1.stale).toBe(true);
    expect(outcome1.publishedArtifact).toBeNull();

    expect(outcome2.stale).toBe(false);
    expect(outcome2.publishedArtifact?.revision).toBe(2);
    expect(outcome2.publishedArtifact?.pdf).toEqual(pdfRev2);

    // Current preview and export strictly serve rev 2 and reject rev 1 or mismatched hash
    expect(coordinator.getCurrentArtifact()?.revision).toBe(2);
    expect(
      coordinator.getExportableArtifact({
        resumeId: 'res-1',
        revision: 2,
        sourceHash: hash2,
        templateId: 'classic',
        templateVersion: '1.0.0',
      })?.pdf,
    ).toEqual(pdfRev2);

    expect(
      coordinator.getExportableArtifact({
        resumeId: 'res-1',
        revision: 1,
        sourceHash: hash1,
        templateId: 'classic',
        templateVersion: '1.0.0',
      }),
    ).toBeNull();

    coordinator.dispose();
  });
});
