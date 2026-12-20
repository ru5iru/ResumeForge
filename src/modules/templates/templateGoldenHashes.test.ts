import { describe, expect, it } from 'vitest';
import { defaultTemplateRegistry } from './defaultRegistry';
import { MATRIX_SCENARIOS } from './templateMatrixScenarios';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

/**
 * Frozen SHA-256 digests of the generated LaTeX source for the four initial 1.0.0 templates
 * across all four regression-matrix scenarios plus the full synthetic resume fixture (ADR-0006, RF-266).
 *
 * Any unintentional byte change at default options fails this test; an intentional default-output
 * change requires a `templateVersion` bump and multi-version registry entry per ADR-0006 rule 4.
 */
export const GOLDEN_LATEX_SHA256 = {
  classic: {
    'special-characters-and-injection':
      '9f425f99d3125493d45164ed160e4149413e69b16cdb5f14518a32d265d67254',
    'empty-and-hidden-sections': '2c7dafa678b12a6751511ee5a9f47a5c659cb63d640675a4a18814edbcb67667',
    'long-three-page-resume': '7e2274f4c5ac215db2973eb215346a47ecc1205a28c26b9eff18cdb0ce952962',
    'supported-unicode-latin-extended':
      '1f01a41a3025f3359320461398d7c99209d0b5a403996fd099b05dafc053ece1',
    'synthetic-full-resume': '09094d1c328bc44d1427a6ae2a313d6b03de50f77af258c5d7fd765c17a494ec',
  },
  modern: {
    'special-characters-and-injection':
      '7d50cb8c6b8cedf58d12883f1f9d8910f1ca358c184ae224cc62f36b7ae7d17d',
    'empty-and-hidden-sections': '3fd9053b9151fe89ec6678e3466a9a52bdc03031e9b5c985f105627632b600d7',
    'long-three-page-resume': 'c30b551b318e7506a40ad613b0cf1740f6b0cdba3209701eb2f9d9cefd1639e3',
    'supported-unicode-latin-extended':
      '2b66c3897c2fbd36c5c51565f7c515c0480ed4e4cdf9c6538f44e8a3da9f3479',
    'synthetic-full-resume': '31e0ea7cc980ab2ee213208ddcf787edf955b7070968628787d351aec4e8c8de',
  },
  professional: {
    'special-characters-and-injection':
      '025cbea6776b63eb34c1f03b7ef11600e9e3ae29fad017226f4af9e03b50db86',
    'empty-and-hidden-sections': '3a3c986e830c26fec9eccbf58ffd8845fc454448135bebd9c74be499c5ec0eaa',
    'long-three-page-resume': 'ce37f9c8467a68bb490d25799648b1dd89b7df8d968e86022219f36c7d381237',
    'supported-unicode-latin-extended':
      'f64cb91cbd477847be0260c68cf85833a5b0764a3c751617284ac379824dbf6f',
    'synthetic-full-resume': '94b00ddb1e1fb4d6340b1deaf4e454cd2998354c52e397a25891b1f7208557dc',
  },
  academic: {
    'special-characters-and-injection':
      '196c7030a208e11886badce5618e033b4875ae39ca9aee6e2fb9be9e09921e4b',
    'empty-and-hidden-sections': '2d64296c2e6ce41a5ad2f70ae2fd42dd7ecb5429bf676080838130d1b9f6f9a5',
    'long-three-page-resume': '71b6df366a94e107a8656f39f54e921afc1230b9b2ee30c7b2551db55a0df4fd',
    'supported-unicode-latin-extended':
      'bc1373fb2bc9e218dbfe96cf0492b5d4fef8d2570175fdca46ab3030e006f240',
    'synthetic-full-resume': 'b04a140d9948051b6ccb7272958a7c061a15211776a8b9a96b21e4f372cb95f6',
  },
} as const;

async function sha256Hex(source: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

describe('Golden LaTeX hashes for existing 1.0.0 templates (ADR-0006, RF-266)', () => {
  const scenarios = [
    ...MATRIX_SCENARIOS.map((s) => ({ name: s.name, build: s.buildDocument })),
    { name: 'synthetic-full-resume', build: createSyntheticFullResumeFixture },
  ] as const;

  for (const [templateId, expectedByScenario] of Object.entries(GOLDEN_LATEX_SHA256)) {
    for (const scenario of scenarios) {
      it(`renders byte-identical LaTeX for ${templateId}@1.0.0 on ${scenario.name}`, async () => {
        const found = defaultTemplateRegistry.get(templateId, '1.0.0');
        expect(found.ok).toBe(true);
        if (!found.ok) return;

        const rendered = found.template.render(scenario.build());
        const actualSha = await sha256Hex(rendered.source);
        const expectedSha = expectedByScenario[scenario.name as keyof typeof expectedByScenario];
        expect(actualSha).toBe(expectedSha);

        // Negative guard: a single-byte mutation would diverge from the golden hash
        expect(await sha256Hex(`${rendered.source} `)).not.toBe(expectedSha);
      });
    }
  }
});
