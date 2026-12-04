# Illustrative task record — fictional example only

This example is not an RF task, was not implemented, and contains hypothetical results for demonstration. Never copy these results into real task evidence.

- Task: DEMO-ONLY
- Date: illustrative
- Branch: task/demo-escape-text
- Local acceptance: NOT RUN
- Integration gate: PENDING
- Related ADRs: None — small local design decision.

## 1. Objective and scope
Hypothetical: escape plain text for a LaTeX body field. Raw LaTeX, URL arguments and compiler isolation are outside scope.

## 2. Implementation and changed files
Example proposed function `escapeLatexText` in `src/modules/templates/escape.ts` would map reserved characters to literal LaTeX representations without treating text as commands. Example test inputs: `R&D`, `100%`, and a backslash.

## 3. Best practices applied
A single-pass transformation would avoid replacement-order bugs (escaping backslashes added by previous replacements). Pure functions would enable deterministic tests without a compiler. Context-specific escaping avoids pretending all LaTeX argument contexts have the same rules.

## 4. Decisions and alternatives
Prefer an explicit character map over chained replacements: simpler to reason about and test. A general template language is unnecessary for this narrow operation. Compiler sandbox remains necessary for custom source.

## 5. Design patterns and principles
Pure transformation; no class or Strategy needed for one mapping. Keep template renderer responsible for choosing the correct context. This makes the boundary explicit without adding interfaces prematurely.

## 6. Errors, security and reliability
Hypothetical risk: unescaped `%` could comment out a line, and a backslash could introduce a command. Mapping all supported reserved characters in plain-text fields reduces those risks. This would not make arbitrary custom LaTeX safe or replace compiler isolation. Verify with reserved-character tests and an actual compiled fixture when available.

## 7. Verification and acceptance
Environment: not applicable; example only.

| Command or check | Result | Observations |
|---|---|---|
| Proposed unit test for reserved characters | NOT RUN | Illustrative only |
| Proposed compile and text extraction | NOT RUN | Illustrative only |

| Acceptance criterion | Evidence | Result |
|---|---|---|
| Reserved characters preserved | Proposed fixture | NOT RUN |

No tests executed and no actual vulnerability fixed in this example.

## 8. Learning and reusable knowledge
Escaping is context dependent; escape original input once at the rendering boundary. Do not repeatedly escape generated commands. Use a PDF extraction fixture to check visual text preservation as well as source validity.

## 9. Risks, limitations and follow-ups
URL and raw TeX contexts require separate controls. The example does not demonstrate compiler safety or Unicode support.

## 10. Handoff
Example only. No task status change, commit or review exists.
