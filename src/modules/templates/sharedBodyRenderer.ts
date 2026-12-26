import { entrySpacingFor } from './spacingOverrides';
import type { ResumeDocument } from '../core';
import { renderLatexBulletList } from './bulletRenderer';
import { formatLatexDateRange } from './dateFormatter';
import { getDocumentLanguageStrings } from './documentLanguage';
import { escapeLatexInline, escapeLatexText } from './escapeLatex';
import { renderSafeHyperlink } from './hyperlink';
import type { ResolvedSection } from './sectionRenderer';

export interface TemplateTypographyHooks {
  readonly contactSeparator?: string;
  readonly experienceTitleFirst?: boolean;
  readonly educationDegreeFirst?: boolean;
  readonly entrySpacing?: string;
  /** Places dates inline on the heading line with a `1em` gap (`\hspace{1em}`) that avoids Poppler column-splitting. */
  readonly inlineDates?: boolean;
  /** Tightens `itemize` list gaps via core `\setlength` without `enumitem` (RF-268, RF-269). */
  readonly tightLists?: boolean;
  /** Styles project `Technologies:` lines in Latin Modern typewriter (`{\small\texttt{...}}`). */
  readonly typewriterTech?: boolean;
  /** Prints visible URL addresses alongside link labels on contact and project links (`technical`). */
  readonly visibleLinkUrls?: boolean;
  /** Appends `(Grade: ...)` directly on the education heading line instead of the italic meta line (`entry`). */
  readonly educationGradeOnHeading?: boolean;
}

/** Combines the template's tight-list hook with the document's bullet-gap override (ADR-0009). */
function buildListOptions(document: ResumeDocument, hooks: TemplateTypographyHooks) {
  const itemGapPt = document.layout.spacingOverrides?.bulletGapPt;
  if (!hooks.tightLists && itemGapPt === undefined) {
    return undefined;
  }
  return { tight: hooks.tightLists === true, itemGapPt };
}

function renderLinkWithOptionalVisibleUrl(
  url: string,
  label: string,
  visibleLinkUrls: boolean,
  allowMailto: boolean,
): string {
  const trimmedLabel = label.trim();
  const trimmedUrl = url.trim();
  if (visibleLinkUrls && trimmedLabel && trimmedUrl && trimmedLabel !== trimmedUrl) {
    const renderedUrl = renderSafeHyperlink(trimmedUrl, trimmedUrl, { allowMailto });
    if (renderedUrl.ok) {
      return `${escapeLatexInline(trimmedLabel)}: ${renderedUrl.latex}`;
    }
    return renderedUrl.fallbackText
      ? `${escapeLatexInline(trimmedLabel)}: ${renderedUrl.fallbackText}`
      : '';
  }
  const rendered = renderSafeHyperlink(url, label || url, { allowMailto });
  return rendered.ok ? rendered.latex : rendered.fallbackText;
}

export function renderContactLineParts(
  document: ResumeDocument,
  hooks: Pick<TemplateTypographyHooks, 'visibleLinkUrls'> = {},
): string[] {
  const parts: string[] = [];
  const { email, phone, location, links } = document.contact;
  const visibleLinkUrls = Boolean(hooks.visibleLinkUrls);

  if (email && email.trim().length > 0) {
    const mailLink = renderSafeHyperlink(`mailto:${email.trim()}`, email.trim());
    parts.push(mailLink.ok ? mailLink.latex : escapeLatexInline(email.trim()));
  }
  if (phone && phone.trim().length > 0) {
    parts.push(escapeLatexInline(phone.trim()));
  }
  if (location && location.trim().length > 0) {
    parts.push(escapeLatexInline(location.trim()));
  }
  for (const link of links) {
    const rendered = renderLinkWithOptionalVisibleUrl(
      link.url,
      link.label || link.url,
      visibleLinkUrls,
      true,
    );
    if (rendered.length > 0) {
      parts.push(rendered);
    }
  }

  return parts;
}

export function renderSummaryBody(document: ResumeDocument): string {
  if (!document.summary || document.summary.trim().length === 0) {
    return '';
  }
  const paragraphs = document.summary
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((para) =>
      para
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => escapeLatexText(line))
        .join(' \\\\\n'),
    )
    .filter(Boolean);

  return paragraphs.join('\n\n');
}

function formatInlineDatedHeading(leftHeading: string, dateRange: string): string {
  if (leftHeading && dateRange) {
    return `${leftHeading}\\hspace{1em}{\\itshape ${dateRange}}`;
  }
  if (dateRange) {
    return `{\\itshape ${dateRange}}`;
  }
  return leftHeading;
}

export function renderExperienceBody(
  document: ResumeDocument,
  hooks: TemplateTypographyHooks = {},
): string {
  const spacing = hooks.entrySpacing ?? '\\medskip';
  const roleFirst = hooks.experienceTitleFirst ?? true;
  const listOpts = buildListOptions(document, hooks);
  const blocks: string[] = [];

  for (const entry of document.experience) {
    const role = entry.role.trim();
    const company = entry.company.trim();
    const location = entry.location?.trim() ?? '';
    const dateRange = formatLatexDateRange(
      {
        start: entry.start,
        end: entry.end,
        current: entry.current,
      },
      { language: document.layout.language, dateStyle: document.layout.dateStyle },
    );
    const bullets = renderLatexBulletList(entry.bullets, listOpts);

    if (!role && !company && !bullets) {
      continue;
    }

    const primary = roleFirst ? role : company;
    const secondary = roleFirst ? company : role;

    let baseHeading = '';
    if (primary && secondary) {
      baseHeading = `\\textbf{${escapeLatexInline(primary)}} --- ${escapeLatexInline(secondary)}`;
    } else if (primary) {
      baseHeading = `\\textbf{${escapeLatexInline(primary)}}`;
    } else if (secondary) {
      baseHeading = `\\textbf{${escapeLatexInline(secondary)}}`;
    }

    const lines: string[] = [];
    if (hooks.inlineDates) {
      const locationSuffix = location
        ? baseHeading
          ? ` (${escapeLatexInline(location)})`
          : escapeLatexInline(location)
        : '';
      const inlineLine = formatInlineDatedHeading(`${baseHeading}${locationSuffix}`, dateRange);
      if (inlineLine) {
        lines.push(inlineLine);
      }
    } else {
      if (baseHeading) {
        lines.push(baseHeading);
      }
      const metaParts: string[] = [];
      if (dateRange) {
        metaParts.push(dateRange);
      }
      if (location) {
        metaParts.push(escapeLatexInline(location));
      }
      if (metaParts.length > 0) {
        lines.push(`\\textit{${metaParts.join(' | ')}}`);
      }
    }

    const header = lines.join('\\\\\n');
    blocks.push(bullets ? `${header}\n${bullets}` : header);
  }

  return blocks.join(`\n\n${spacing}\n\n`);
}

export function renderEducationBody(
  document: ResumeDocument,
  hooks: TemplateTypographyHooks = {},
): string {
  const spacing = hooks.entrySpacing ?? '\\smallskip';
  const degreeFirst = hooks.educationDegreeFirst ?? false;
  const strings = getDocumentLanguageStrings(document.layout.language);
  const gradeLabel = escapeLatexInline(strings.gradeLabel);
  const blocks: string[] = [];

  for (const entry of document.education) {
    const institution = entry.institution.trim();
    const qualification = entry.qualification.trim();
    const field = entry.field?.trim() ?? '';
    const grade = entry.grade?.trim() ?? '';
    const dateRange = formatLatexDateRange(
      { start: entry.start, end: entry.end },
      { language: document.layout.language, dateStyle: document.layout.dateStyle },
    );

    if (!institution && !qualification && !field) {
      continue;
    }

    const degreeParts = [qualification, field].filter(Boolean).map(escapeLatexInline);
    const degreeLabel = degreeParts.join(', ');
    const instLabel = institution ? escapeLatexInline(institution) : '';

    let baseHeading = '';
    if (degreeFirst) {
      if (degreeLabel && instLabel) {
        baseHeading = `\\textbf{${degreeLabel}} --- ${instLabel}`;
      } else if (degreeLabel || instLabel) {
        baseHeading = `\\textbf{${degreeLabel || instLabel}}`;
      }
    } else {
      if (instLabel && degreeLabel) {
        baseHeading = `\\textbf{${instLabel}} --- ${degreeLabel}`;
      } else if (instLabel || degreeLabel) {
        baseHeading = `\\textbf{${instLabel || degreeLabel}}`;
      }
    }

    const headingWithOptionalGrade =
      hooks.educationGradeOnHeading && grade && baseHeading
        ? `${baseHeading} (${gradeLabel}: ${escapeLatexInline(grade)})`
        : baseHeading;

    const lines: string[] = [];
    if (hooks.inlineDates) {
      const inlineLine = formatInlineDatedHeading(headingWithOptionalGrade, dateRange);
      if (inlineLine) {
        lines.push(inlineLine);
      }
      if (grade && !hooks.educationGradeOnHeading) {
        lines.push(`\\textit{${gradeLabel}: ${escapeLatexInline(grade)}}`);
      }
    } else {
      if (headingWithOptionalGrade) {
        lines.push(headingWithOptionalGrade);
      }
      const metaParts: string[] = [];
      if (dateRange) {
        metaParts.push(dateRange);
      }
      if (grade && !hooks.educationGradeOnHeading) {
        metaParts.push(`${gradeLabel}: ${escapeLatexInline(grade)}`);
      }
      if (metaParts.length > 0) {
        lines.push(`\\textit{${metaParts.join(' | ')}}`);
      }
    }

    blocks.push(lines.join('\\\\\n'));
  }

  return blocks.join(`\n\n${spacing}\n\n`);
}

export function renderSkillsBody(document: ResumeDocument): string {
  const lines: string[] = [];

  for (const category of document.skills) {
    const label = category.label.trim();
    const items = category.items
      .map((item) => item.text.trim())
      .filter(Boolean)
      .map(escapeLatexInline);

    if (!label && items.length === 0) {
      continue;
    }
    if (label && items.length > 0) {
      lines.push(`\\textbf{${escapeLatexInline(label)}:} ${items.join(', ')}`);
    } else if (label) {
      lines.push(`\\textbf{${escapeLatexInline(label)}}`);
    } else {
      lines.push(items.join(', '));
    }
  }

  return lines.join('\\\\\n');
}

export function renderProjectsBody(
  document: ResumeDocument,
  hooks: TemplateTypographyHooks = {},
): string {
  const spacing = hooks.entrySpacing ?? '\\medskip';
  const listOpts = buildListOptions(document, hooks);
  const blocks: string[] = [];

  for (const project of document.projects) {
    const title = project.title.trim();
    const description = project.description?.trim() ?? '';
    const techs = project.technologies
      .map((t) => t.text.trim())
      .filter(Boolean)
      .map(escapeLatexInline);
    const linkLatex = project.links
      .map((link) =>
        renderLinkWithOptionalVisibleUrl(
          link.url,
          link.label || link.url,
          Boolean(hooks.visibleLinkUrls),
          false,
        ),
      )
      .filter(Boolean);
    const bullets = renderLatexBulletList(project.bullets, listOpts);

    if (!title && !description && !bullets) {
      continue;
    }

    const headerParts: string[] = [];
    if (title) {
      headerParts.push(`\\textbf{${escapeLatexInline(title)}}`);
    }
    if (linkLatex.length > 0) {
      headerParts.push(`(${linkLatex.join(' | ')})`);
    }
    const lines: string[] = [];
    if (headerParts.length > 0) {
      lines.push(headerParts.join(' '));
    }
    if (description) {
      lines.push(escapeLatexText(description));
    }
    if (techs.length > 0) {
      const techLabel = escapeLatexInline(
        getDocumentLanguageStrings(document.layout.language).technologiesLabel,
      );
      lines.push(
        hooks.typewriterTech
          ? `{\\small\\texttt{${techLabel}: ${techs.join(', ')}}}`
          : `\\textit{${techLabel}: ${techs.join(', ')}}`,
      );
    }

    const header = lines.join('\\\\\n');
    blocks.push(bullets ? `${header}\n${bullets}` : header);
  }

  return blocks.join(`\n\n${spacing}\n\n`);
}

export function renderCertificationsBody(document: ResumeDocument): string {
  const lines: string[] = [];

  for (const cert of document.certifications) {
    const name = cert.name.trim();
    if (!name) {
      continue;
    }
    const parts: string[] = [`\\textbf{${escapeLatexInline(name)}}`];
    if (cert.issuer && cert.issuer.trim().length > 0) {
      parts.push(escapeLatexInline(cert.issuer.trim()));
    }
    const dateRange = formatLatexDateRange(
      { start: cert.issued, end: cert.expires },
      { language: document.layout.language, dateStyle: document.layout.dateStyle },
    );
    if (dateRange) {
      parts.push(`\\textit{${dateRange}}`);
    }
    if (cert.url && cert.url.trim().length > 0) {
      const link = renderSafeHyperlink(cert.url, 'Verify', { allowMailto: false });
      if (link.ok) {
        parts.push(link.latex);
      }
    }
    lines.push(parts.join(' --- '));
  }

  return lines.join('\\\\\n');
}

export function renderVolunteerBody(
  document: ResumeDocument,
  hooks: TemplateTypographyHooks = {},
): string {
  const spacing = hooks.entrySpacing ?? '\\medskip';
  const listOpts = buildListOptions(document, hooks);
  const blocks: string[] = [];

  for (const entry of document.volunteer) {
    const role = entry.role.trim();
    const org = entry.organization.trim();
    const dateRange = formatLatexDateRange(
      {
        start: entry.start,
        end: entry.end,
        current: entry.current,
      },
      { language: document.layout.language, dateStyle: document.layout.dateStyle },
    );
    const bullets = renderLatexBulletList(entry.bullets, listOpts);

    if (!role && !org && !bullets) {
      continue;
    }

    let baseHeading = '';
    if (role && org) {
      baseHeading = `\\textbf{${escapeLatexInline(role)}} --- ${escapeLatexInline(org)}`;
    } else if (role) {
      baseHeading = `\\textbf{${escapeLatexInline(role)}}`;
    } else if (org) {
      baseHeading = `\\textbf{${escapeLatexInline(org)}}`;
    }

    const lines: string[] = [];
    if (hooks.inlineDates) {
      const inlineLine = formatInlineDatedHeading(baseHeading, dateRange);
      if (inlineLine) {
        lines.push(inlineLine);
      }
    } else {
      if (baseHeading) {
        lines.push(baseHeading);
      }
      if (dateRange) {
        lines.push(`\\textit{${dateRange}}`);
      }
    }

    const header = lines.join('\\\\\n');
    blocks.push(bullets ? `${header}\n${bullets}` : header);
  }

  return blocks.join(`\n\n${spacing}\n\n`);
}

export function renderStandardSectionBody(
  section: ResolvedSection,
  document: ResumeDocument,
  templateHooks: TemplateTypographyHooks = {},
): string {
  // A section's own entry gap (ADR-0012) replaces the document-wide one for that section only.
  const ownEntryGap = document.layout.sectionSpacing?.[section.key]?.entryGapPt;
  const hooks: TemplateTypographyHooks =
    ownEntryGap === undefined
      ? templateHooks
      : {
          ...templateHooks,
          entrySpacing: entrySpacingFor(document.layout, section.key, ''),
        };
  const listOpts = buildListOptions(document, hooks);
  switch (section.key) {
    case 'summary':
      return renderSummaryBody(document);
    case 'experience':
      return renderExperienceBody(document, hooks);
    case 'education':
      return renderEducationBody(document, hooks);
    case 'skills':
      return renderSkillsBody(document);
    case 'projects':
      return renderProjectsBody(document, hooks);
    case 'certifications':
      return renderCertificationsBody(document);
    case 'volunteer':
      return renderVolunteerBody(document, hooks);
    case 'achievements':
      return renderLatexBulletList(document.achievements, { ...listOpts, sectionLead: true });
    case 'languages':
      return renderLatexBulletList(document.languages, { ...listOpts, sectionLead: true });
    case 'publications':
      return renderLatexBulletList(document.publications, { ...listOpts, sectionLead: true });
    default:
      return section.customSection
        ? renderLatexBulletList(section.customSection.entries, { ...listOpts, sectionLead: true })
        : '';
  }
}
