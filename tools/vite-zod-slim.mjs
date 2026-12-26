// Build-only: the app never calls zod's JSON-Schema conversion (z.toJSONSchema or
// schema.toJSONSchema()), but zod 4 wires its processors into every schema
// constructor, so tree shaking cannot drop them (~64 kB raw, ~3 kB gzip).
// This plugin replaces those two internal modules with throwing stubs in
// production builds only. Dev, tests and typechecking use the real modules.
import { readFileSync } from 'node:fs';

const TARGETS = ['/zod/v4/core/json-schema-processors.js', '/zod/v4/core/to-json-schema.js'];

function stubFor(id) {
  const names = new Set();
  const source = readFileSync(id, 'utf8');
  for (const m of source.matchAll(/^export (?:const|function) ([A-Za-z0-9_]+)/gm)) names.add(m[1]);
  const lines = [
    "const unavailable = () => { throw new Error('JSON Schema conversion is not included in this build.'); };",
  ];
  for (const name of names) lines.push(`export const ${name} = unavailable;`);
  lines.push('export const process = unavailable;');
  return lines.join('\n');
}

export function zodSlimPlugin() {
  return {
    name: 'rf-zod-slim',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      const clean = id.split('?')[0].replaceAll('\\', '/');
      if (TARGETS.some((t) => clean.endsWith(t))) return stubFor(clean);
      return null;
    },
  };
}
