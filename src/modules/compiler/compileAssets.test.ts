import { describe, expect, it, vi } from 'vitest';
import { bytesToBase64 } from '../core';
import type { ResumePhoto } from '../core';
import { createBusyTexCompilerAdapter, type CompilerWorkerLike } from './busytexAdapter';
import {
  MAX_COMPILE_ASSET_BYTES,
  PHOTO_ASSET_PATH,
  buildCompileAssets,
  buildWorkerFiles,
  sourceReferencesPhoto,
  validateCompileAssets,
} from './compileAssets';
import { createLatestJobCoordinator } from './latestJobCoordinator';
import type { CompilerWorkerLifecycle } from './workerLifecycle';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const SOURCE =
  '\\documentclass{article}\\begin{document}\\includegraphics{photo.jpg}\\end{document}';
const PLAIN = '\\documentclass{article}\\begin{document}Hi\\end{document}';

function makePhoto(bytes: Uint8Array): ResumePhoto {
  return { jpegBase64: bytesToBase64(bytes), widthPx: 400, heightPx: 400 };
}

describe('compile assets (RF-315)', () => {
  it('attaches the photo only when it exists and the source includes photo.jpg', () => {
    const photo = makePhoto(JPEG);
    expect(buildCompileAssets(undefined, SOURCE)).toEqual([]);
    expect(buildCompileAssets(photo, PLAIN)).toEqual([]);
    const assets = buildCompileAssets(photo, SOURCE);
    expect(assets).toHaveLength(1);
    expect(assets[0]?.path).toBe(PHOTO_ASSET_PATH);
    expect(Array.from(assets[0]?.contents ?? [])).toEqual(Array.from(JPEG));
  });

  it('recognises includegraphics with options and rejects look-alikes', () => {
    expect(sourceReferencesPhoto('\\includegraphics[width=3cm]{photo.jpg}')).toBe(true);
    expect(sourceReferencesPhoto('\\includegraphics {  photo.jpg }')).toBe(true);
    expect(sourceReferencesPhoto('photo.jpg')).toBe(false);
    expect(sourceReferencesPhoto('\\includegraphics{other.jpg}')).toBe(false);
    expect(sourceReferencesPhoto('\\includegraphics{photo.jpg.png}')).toBe(false);
  });

  it('validates path, count, size and JPEG signature', () => {
    expect(validateCompileAssets(undefined)).toBeNull();
    expect(validateCompileAssets([])).toBeNull();
    expect(validateCompileAssets([{ path: PHOTO_ASSET_PATH, contents: JPEG }])).toBeNull();
    expect(validateCompileAssets([{ path: '../photo.jpg', contents: JPEG }])?.code).toBe(
      'ASSET_PATH_NOT_ALLOWED',
    );
    expect(validateCompileAssets([{ path: 'other.jpg', contents: JPEG }])?.code).toBe(
      'ASSET_PATH_NOT_ALLOWED',
    );
    expect(
      validateCompileAssets([
        { path: PHOTO_ASSET_PATH, contents: JPEG },
        { path: PHOTO_ASSET_PATH, contents: JPEG },
      ])?.code,
    ).toBe('ASSET_TOO_MANY');
    const big = new Uint8Array(MAX_COMPILE_ASSET_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(validateCompileAssets([{ path: PHOTO_ASSET_PATH, contents: big }])?.code).toBe(
      'ASSET_TOO_LARGE',
    );
    const atLimit = new Uint8Array(MAX_COMPILE_ASSET_BYTES);
    atLimit.set([0xff, 0xd8, 0xff]);
    expect(validateCompileAssets([{ path: PHOTO_ASSET_PATH, contents: atLimit }])).toBeNull();
    expect(
      validateCompileAssets([{ path: PHOTO_ASSET_PATH, contents: new Uint8Array([1, 2, 3, 4]) }])
        ?.code,
    ).toBe('ASSET_INVALID_FORMAT');
  });

  it('builds worker files unchanged for documents without assets', () => {
    expect(buildWorkerFiles(PLAIN, undefined)).toEqual([{ path: 'main.tex', contents: PLAIN }]);
    expect(buildWorkerFiles(PLAIN, [])).toEqual([{ path: 'main.tex', contents: PLAIN }]);
    const files = buildWorkerFiles(SOURCE, [{ path: PHOTO_ASSET_PATH, contents: JPEG }]);
    expect(files.map((file) => file.path)).toEqual(['main.tex', 'photo.jpg']);
    expect(files[1]?.contents).toBeInstanceOf(Uint8Array);
  });

  it('the adapter posts assets, and refuses bad assets before reaching the worker', async () => {
    const posted: Array<Record<string, unknown>> = [];
    const worker: CompilerWorkerLike = {
      onmessage: null,
      onerror: null,
      terminate: vi.fn(),
      postMessage(raw: unknown) {
        const msg = raw as Record<string, unknown>;
        if (msg.cmd === 'init') {
          queueMicrotask(() => worker.onmessage?.({ data: { initialized: { pdftex: '1' } } }));
          return;
        }
        posted.push(msg);
        queueMicrotask(() =>
          worker.onmessage?.({
            data: {
              compiled: {
                exit_code: 0,
                pdf: new TextEncoder().encode('%PDF-1.4\n%%EOF\n'),
                log: 'ok',
              },
            },
          }),
        );
      },
    };
    const adapter = createBusyTexCompilerAdapter({ workerFactory: () => worker });
    await adapter.initialize();

    const withPhoto = await adapter.compile({
      jobId: 'a',
      source: SOURCE,
      assets: [{ path: PHOTO_ASSET_PATH, contents: JPEG }],
      timeoutMs: 5000,
    });
    expect(withPhoto.status).toBe('success');
    const files = posted[0]?.files as Array<{ path: string; contents: unknown }>;
    expect(files.map((file) => file.path)).toEqual(['main.tex', 'photo.jpg']);

    const without = await adapter.compile({ jobId: 'b', source: PLAIN, timeoutMs: 5000 });
    expect(without.status).toBe('success');
    expect((posted[1]?.files as unknown[]).length).toBe(1);

    const bad = await adapter.compile({
      jobId: 'c',
      source: SOURCE,
      assets: [{ path: 'evil.sh', contents: JPEG }],
      timeoutMs: 5000,
    });
    expect(bad.status).toBe('error');
    if (bad.status !== 'success') expect(bad.code).toBe('ASSET_PATH_NOT_ALLOWED');
    expect(posted).toHaveLength(2);
    adapter.dispose();
  });

  it('the coordinator forwards assets and keys the hash on them, leaving asset-free keys unchanged', async () => {
    const requests: Array<{ assets?: unknown }> = [];
    const lifecycle = {
      cancelJob: vi.fn(),
      scheduleCompile: vi.fn(async (request: { jobId: string; assets?: unknown }) => {
        requests.push(request);
        return {
          jobId: request.jobId,
          status: 'success' as const,
          pdf: new TextEncoder().encode('%PDF-1.4'),
          log: '',
        };
      }),
    } as unknown as CompilerWorkerLifecycle;
    const coordinator = createLatestJobCoordinator(lifecycle);
    const base = {
      resumeId: 'r1',
      revision: 1,
      source: SOURCE,
      templateId: 'classic' as const,
      templateVersion: '1.0.0',
    };
    const plain = await coordinator.compileLatest(base);
    const withA = await coordinator.compileLatest({
      ...base,
      assets: [{ path: PHOTO_ASSET_PATH, contents: JPEG }],
    });
    const withB = await coordinator.compileLatest({
      ...base,
      assets: [{ path: PHOTO_ASSET_PATH, contents: new Uint8Array([0xff, 0xd8, 0xff, 9]) }],
    });
    expect(new Set([plain.sourceHash, withA.sourceHash, withB.sourceHash]).size).toBe(3);
    expect(requests[0]).not.toHaveProperty('assets');
    expect(requests[1]?.assets).toHaveLength(1);

    const again = await coordinator.compileLatest(base);
    expect(again.sourceHash).toBe(plain.sourceHash);
  });
});
