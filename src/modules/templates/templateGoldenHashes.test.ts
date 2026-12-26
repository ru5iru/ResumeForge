import { describe, expect, it } from 'vitest';
import { defaultTemplateRegistry } from './defaultRegistry';
import { MATRIX_SCENARIOS } from './templateMatrixScenarios';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

/**
 * Frozen SHA-256 digests of the generated LaTeX source for the original 1.0.0 templates and the Executive and Creative templates (RF-319)
 * across all four regression-matrix scenarios plus the full synthetic resume fixture (ADR-0006, RF-266).
 *
 * Any unintentional byte change at default options fails this test; an intentional default-output
 * change requires a `templateVersion` bump and multi-version registry entry per ADR-0006 rule 4,
 * unless the owner approves an in-place correction (ADR-0013: the section heading gap, RF-331).
 */
export const GOLDEN_LATEX_SHA256 = {
  classic: {
    'special-characters-and-injection':
      '9f425f99d3125493d45164ed160e4149413e69b16cdb5f14518a32d265d67254',
    'empty-and-hidden-sections': '2c7dafa678b12a6751511ee5a9f47a5c659cb63d640675a4a18814edbcb67667',
    'long-three-page-resume': '7e2274f4c5ac215db2973eb215346a47ecc1205a28c26b9eff18cdb0ce952962',
    'supported-unicode-latin-extended':
      '1f01a41a3025f3359320461398d7c99209d0b5a403996fd099b05dafc053ece1',
    'synthetic-full-resume': 'f7709485733ac5d81882f0527cabcf2ae535c3f699ebfa437c17da7effa9190d',
  },
  modern: {
    'special-characters-and-injection':
      '7d50cb8c6b8cedf58d12883f1f9d8910f1ca358c184ae224cc62f36b7ae7d17d',
    'empty-and-hidden-sections': '3fd9053b9151fe89ec6678e3466a9a52bdc03031e9b5c985f105627632b600d7',
    'long-three-page-resume': 'c30b551b318e7506a40ad613b0cf1740f6b0cdba3209701eb2f9d9cefd1639e3',
    'supported-unicode-latin-extended':
      '2b66c3897c2fbd36c5c51565f7c515c0480ed4e4cdf9c6538f44e8a3da9f3479',
    'synthetic-full-resume': '8cc76c27fe1b023692687faeb8f0da23f42bc3c7a53b99f22208b72852de88fd',
  },
  professional: {
    'special-characters-and-injection':
      '025cbea6776b63eb34c1f03b7ef11600e9e3ae29fad017226f4af9e03b50db86',
    'empty-and-hidden-sections': '3a3c986e830c26fec9eccbf58ffd8845fc454448135bebd9c74be499c5ec0eaa',
    'long-three-page-resume': 'ce37f9c8467a68bb490d25799648b1dd89b7df8d968e86022219f36c7d381237',
    'supported-unicode-latin-extended':
      'f64cb91cbd477847be0260c68cf85833a5b0764a3c751617284ac379824dbf6f',
    'synthetic-full-resume': '3ea007d679bbc6228b5d57fc004ee9547dad790182e352522307f1c3fa9ecc62',
  },
  academic: {
    'special-characters-and-injection':
      '196c7030a208e11886badce5618e033b4875ae39ca9aee6e2fb9be9e09921e4b',
    'empty-and-hidden-sections': '2d64296c2e6ce41a5ad2f70ae2fd42dd7ecb5429bf676080838130d1b9f6f9a5',
    'long-three-page-resume': '71b6df366a94e107a8656f39f54e921afc1230b9b2ee30c7b2551db55a0df4fd',
    'supported-unicode-latin-extended':
      'bc1373fb2bc9e218dbfe96cf0492b5d4fef8d2570175fdca46ab3030e006f240',
    'synthetic-full-resume': 'c28badbe0f895fdfeec309d2ff3af36a3be51defb71402d6a4f6e4800a2275e7',
  },
  executive: {
    'special-characters-and-injection':
      '473d1b26545399a21bd0c6e314f1aa1b06796e4f4ee76b06e493fcb3d9bce7ab',
    'empty-and-hidden-sections': '56135d1296058ab868d879dfea14d53a634c605d99258df6fb567cc52ff7a7a6',
    'long-three-page-resume': 'e7e2308e87c389e34cce5185ce4d935a3d55babf453ee1b3072244f9857503b1',
    'supported-unicode-latin-extended':
      '8b2bffa03b24258519883e97391db97c9c288c3e428c7ecf281eca1d7976a02a',
    'synthetic-full-resume': '1712f31e5db97efee5c1c43a6db16119fb2ce7114592f998b644006e692bfc58',
  },
  creative: {
    'special-characters-and-injection':
      '29eee342b347fd99df9aafac9c4a91146a41c6b2d68a3ab2129ba83ec671b25a',
    'empty-and-hidden-sections': '51e5b503d6bdacd619d4feb2d0569f368a02d3ddb32174ecbfd0627a002ced44',
    'long-three-page-resume': '03528dfce990ea5d352534b7b05c6cde033f4bf1b86508c743e9c8e5de6af418',
    'supported-unicode-latin-extended':
      '9a716646937a3fbdf07f1a7256ab0d6014d8d6f3e9d3e02aabe571e725bff772',
    'synthetic-full-resume': '99dd45dedea4b1c82ef54bff6f107c6fb314978332b5642151bd855ca0d5447b',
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
