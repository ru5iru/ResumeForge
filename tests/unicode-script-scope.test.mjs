import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectUnsupportedScripts } from '../experiments/compiler/busytex/spike/script-scope.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('declared script scope accepts Basic Latin, Latin-1, Latin Extended-A, and resume punctuation', () => {
  const supported = [
    'José Álvarez – Zoë Müller — François-René Côté',
    'Łukasz Dąbrowski, Søren Lindqvist, Åsa Nyström',
    '• efficient workflow offline profile; C++, C#, .NET, R&D, 100%, $250k, €100 “quoted”',
  ].join('\n');
  assert.deepEqual(detectUnsupportedScripts(supported), []);
});

test('unicode-resume.tex stays within declared supported script scope and has expected Unicode/symbol targets', () => {
  const tex = read('experiments/compiler/busytex/spike/unicode-resume.tex');
  const expected = JSON.parse(read('experiments/compiler/busytex/spike/unicode-expected.json'));

  assert.deepEqual(detectUnsupportedScripts(tex), []);
  assert(tex.includes('\\pdfgentounicode=1'), 'unicode fixture must enable \\pdfgentounicode=1');
  for (const token of [
    'José Álvarez',
    'Łukasz Dąbrowski',
    'efficient',
    'C++',
    'C#',
    '.NET',
    'R&D',
    '100%',
  ]) {
    assert(
      expected.requiredText.includes(token),
      `unicode-expected.json missing required token: ${token}`,
    );
  }
});

test('detectUnsupportedScripts emits explicit warnings for Sinhala, Tamil, CJK, and Arabic', () => {
  const sample = 'Line 1: Alex\nLine 2: කසුන්\nLine 3: தமிழ்\nLine 4: 履歴書\nLine 5: السيرة';
  const warnings = detectUnsupportedScripts(sample);
  const byScript = Object.fromEntries(warnings.map((w) => [w.script, w]));

  assert.equal(warnings.length, 4);
  assert.equal(byScript.Sinhala.code, 'UNSUPPORTED_SCRIPT');
  assert.equal(byScript.Sinhala.firstLine, 2);
  assert(byScript.Sinhala.sampleCodePoints.length > 0);

  assert.equal(byScript.Tamil.firstLine, 3);
  assert.equal(byScript.CJK.firstLine, 4);
  assert.equal(byScript.Arabic.firstLine, 5);
});
