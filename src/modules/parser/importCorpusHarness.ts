import type { ImportCorpusFixture } from './importCorpus';
import { parseResume } from './parseResume';
import {
  suggestUnlabeledEducation,
  suggestUnlabeledExperience,
  suggestUnlabeledName,
} from './unlabeledSuggestions';

export interface FieldScoreDetail {
  readonly fixtureId: string;
  readonly field: string;
  readonly expected: string;
  readonly actual: string | null;
  readonly ambiguous: boolean;
  readonly outcome: 'correct' | 'missing' | 'wrong_flagged' | 'wrong_unflagged';
}

export interface CorpusScoreSummary {
  readonly fixtureCount: number;
  readonly totalFields: number;
  readonly correctFields: number;
  readonly correctUnambiguousFields: number;
  readonly correctAmbiguousFields: number;
  readonly missingFields: number;
  readonly wrongFlaggedFields: number;
  readonly wrongUnflaggedFields: number;
  readonly accuracyPct: number;
  readonly details: readonly FieldScoreDetail[];
}

function norm(s: string | undefined | null): string {
  return (s ?? '').trim().toLowerCase();
}

function scoreField(
  fixtureId: string,
  field: string,
  expected: string,
  actual: string | null,
  ambiguous: boolean,
): FieldScoreDetail {
  if (!actual || actual.trim().length === 0) {
    return { fixtureId, field, expected, actual: null, ambiguous, outcome: 'missing' };
  }
  if (norm(actual) === norm(expected)) {
    return { fixtureId, field, expected, actual, ambiguous, outcome: 'correct' };
  }
  return {
    fixtureId,
    field,
    expected,
    actual,
    ambiguous,
    outcome: ambiguous ? 'wrong_flagged' : 'wrong_unflagged',
  };
}

/**
 * Deterministically scores the parser + unlabeled suggestion layer against the
 * synthetic import corpus, counting wrong-but-unflagged assignments separately.
 */
export function scoreImportCorpus(corpus: readonly ImportCorpusFixture[]): CorpusScoreSummary {
  const details: FieldScoreDetail[] = [];

  for (const fixture of corpus) {
    const report = parseResume(fixture.rawText);

    // 1. Name
    if (fixture.expected.fullName !== undefined) {
      const labeled = report.candidates.names[0];
      if (labeled) {
        details.push(
          scoreField(
            fixture.id,
            'contact.fullName',
            fixture.expected.fullName,
            labeled.value,
            false,
          ),
        );
      } else {
        const headerLines = report.document.lines.slice(0, 6);
        const suggested = suggestUnlabeledName(headerLines);
        details.push(
          scoreField(
            fixture.id,
            'contact.fullName',
            fixture.expected.fullName,
            suggested?.value ?? null,
            true,
          ),
        );
      }
    }

    // 2. Email
    if (fixture.expected.email !== undefined) {
      const email = report.candidates.emails[0];
      details.push(
        scoreField(
          fixture.id,
          'contact.email',
          fixture.expected.email,
          email?.value ?? null,
          false,
        ),
      );
    }

    // 3. Phone
    if (fixture.expected.phone !== undefined) {
      const phone = report.candidates.phones[0];
      details.push(
        scoreField(
          fixture.id,
          'contact.phone',
          fixture.expected.phone,
          phone?.value ?? null,
          false,
        ),
      );
    }

    // 4. Experience entries
    if (fixture.expected.experience) {
      fixture.expected.experience.forEach((exp, idx) => {
        const cand = report.candidates.experience[idx];
        const suggestion = cand ? suggestUnlabeledExperience(cand) : null;
        const roleActual = cand?.role || suggestion?.role || null;
        const roleAmbiguous = !cand?.role && Boolean(suggestion?.role);
        const companyActual = cand?.company || suggestion?.company || null;
        const companyAmbiguous = !cand?.company && Boolean(suggestion?.company);

        details.push(
          scoreField(fixture.id, `experience[${idx}].role`, exp.role, roleActual, roleAmbiguous),
        );
        details.push(
          scoreField(
            fixture.id,
            `experience[${idx}].company`,
            exp.company,
            companyActual,
            companyAmbiguous,
          ),
        );

        if (exp.startYear !== undefined) {
          const yearVal = cand?.start?.year ?? suggestion?.start?.year;
          const yearAmbiguous = !cand?.start?.year && Boolean(suggestion?.start?.year);
          details.push(
            scoreField(
              fixture.id,
              `experience[${idx}].startYear`,
              String(exp.startYear),
              yearVal !== undefined ? String(yearVal) : null,
              yearAmbiguous,
            ),
          );
        }
      });
    }

    // 5. Education entries
    if (fixture.expected.education) {
      fixture.expected.education.forEach((edu, idx) => {
        const cand = report.candidates.education[idx];
        const suggestion = cand ? suggestUnlabeledEducation(cand) : null;
        const qualActual = cand?.qualification || suggestion?.qualification || null;
        const qualAmbiguous = !cand?.qualification && Boolean(suggestion?.qualification);
        const instActual = cand?.institution || suggestion?.institution || null;
        const instAmbiguous = !cand?.institution && Boolean(suggestion?.institution);

        details.push(
          scoreField(
            fixture.id,
            `education[${idx}].qualification`,
            edu.qualification,
            qualActual,
            qualAmbiguous,
          ),
        );
        details.push(
          scoreField(
            fixture.id,
            `education[${idx}].institution`,
            edu.institution,
            instActual,
            instAmbiguous,
          ),
        );
      });
    }

    // 6. Skills presence
    if (fixture.expected.minSkillCategories !== undefined) {
      const actualCount = report.candidates.skills.length;
      details.push({
        fixtureId: fixture.id,
        field: 'skills.categories',
        expected: `>=${fixture.expected.minSkillCategories}`,
        actual: String(actualCount),
        ambiguous: false,
        outcome: actualCount >= fixture.expected.minSkillCategories ? 'correct' : 'missing',
      });
    }
  }

  let correctFields = 0;
  let correctUnambiguousFields = 0;
  let correctAmbiguousFields = 0;
  let missingFields = 0;
  let wrongFlaggedFields = 0;
  let wrongUnflaggedFields = 0;

  for (const d of details) {
    if (d.outcome === 'correct') {
      correctFields += 1;
      if (d.ambiguous) correctAmbiguousFields += 1;
      else correctUnambiguousFields += 1;
    } else if (d.outcome === 'missing') {
      missingFields += 1;
    } else if (d.outcome === 'wrong_flagged') {
      wrongFlaggedFields += 1;
    } else {
      wrongUnflaggedFields += 1;
    }
  }

  const totalFields = details.length;
  const accuracyPct = totalFields > 0 ? Math.round((correctFields / totalFields) * 1000) / 10 : 0;

  return {
    fixtureCount: corpus.length,
    totalFields,
    correctFields,
    correctUnambiguousFields,
    correctAmbiguousFields,
    missingFields,
    wrongFlaggedFields,
    wrongUnflaggedFields,
    accuracyPct,
    details,
  };
}
