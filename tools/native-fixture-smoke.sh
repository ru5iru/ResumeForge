#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
for cmd in pdflatex pdftotext node; do command -v "$cmd" >/dev/null || { echo "Missing $cmd" >&2; exit 1; }; done
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp fixtures/sample-resume.tex "$work/"
(cd "$work" && pdflatex -no-shell-escape -interaction=nonstopmode -halt-on-error sample-resume.tex > compile.log) || { cat "$work/compile.log"; exit 1; }
pdftotext "$work/sample-resume.pdf" "$work/extracted.txt"
node --input-type=module - "$work/extracted.txt" "$root/fixtures/expected-text.json" <<'JS'
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const actual = readFileSync(process.argv[2], 'utf8').normalize('NFC').replace(/\s+/g, ' ');
const expected = JSON.parse(readFileSync(process.argv[3], 'utf8'));
let cursor = 0;
for (const anchor of expected.orderedAnchors) {
  const found = actual.indexOf(anchor, cursor);
  assert(found >= cursor, `Missing/reordered anchor: ${anchor}`);
  cursor = found + anchor.length;
}
for (const text of expected.requiredText) assert(actual.includes(text), `Missing symbol: ${text}`);
console.log('Native pdfLaTeX + Poppler fixture: PASS (ordered anchors and special characters). Not browser proof.');
JS
