import type { ReactNode } from 'react';
import { renderToReadableStream } from 'react-dom/server';

/**
 * Server-renders `node` and waits for every lazy (code-split) boundary to resolve, so tests can
 * assert on the final HTML of pages that are loaded on demand in the browser.
 */
export async function renderWhenReady(node: ReactNode): Promise<string> {
  const stream = await renderToReadableStream(node);
  await stream.allReady;
  // Streaming SSR separates adjacent text nodes with comment markers; drop them so assertions read naturally.
  return (await new Response(stream).text()).replaceAll('<!-- -->', '');
}
