import type { ResumeDocument } from '../core';
import { renderLatexBulletList } from './bulletRenderer';
import { formatLatexDateRange } from './dateFormatter';
import { escapeLatexInline, escapeLatexText } from './escapeLatex';
import { renderSafeHyperlink } from './hyperlink';
import type { ResolvedSection } from './sectionRenderer';

export interface TemplateTypographyHooks {
  readonly contactSeparator?: string;
  readonly experienceTitleFirst?: boolean;
  readonly educationDegreeFirst?: boolean;
  readonly entrySpacing?: string;
}

export function renderContactLineParts(document: ResumeDocument): string[] {
  const parts: string[] = [];
  const { email, phone, location, links } = document.contact;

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
    const rendered = renderSafeHyperlink(link.url, link.label || link.url);
    if (rendered.ok) {
      parts.push(rendered.latex);
    } else if (rendered.fallbackText.length > 0) {
      parts.push(rendered.fallbackText);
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

export function renderExperienceBody(
  document: ResumeDocument,
  hooks: TemplateTypographyHooks = {},
): string {
  const spacing = hooks.entrySpacing ?? '\\medskip';
  const roleFirst = hooks.experienceTitleFirst ?? true;
  const blocks: string[] = [];

  for (const entry of document.experience) {
    const role = entry.role.trim();
    const company = entry.company.trim();
    const location = entry.location?.trim() ?? '';
    const dateRange = formatLatexDateRange({
      start: entry.start,
      end: entry.end,
      current: entry.current,
    });
    const bullets = renderLatexBulletList(entry.bullets);

    if (!role && !company && !bullets) {
      continue;
    }

    const lines: string[] = [];
    const primary = roleFirst ? role : company;
    const secondary = roleFirst ? company : role;

    if (primary && secondary) {
      lines.push(`\\textbf{${escapeLatexInline(primary)}} --- ${escapeLatexInline(secondary)}`);
    } else if (primary) {
      lines.push(`\\textbf{${escapeLatexInline(primary)}}`);
    } else if (secondary) {
      lines.push(`\\textbf{${escapeLatexInline(secondary)}}`);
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
  const blocks: string[] = [];

  for (const entry of document.education) {
    const institution = entry.institution.trim();
    const qualification = entry.qualification.trim();
    const field = entry.field?.trim() ?? '';
    const grade = entry.grade?.trim() ?? '';
    const dateRange = formatLatexDateRange({ start: entry.start, end: entry.end });

    if (!institution && !qualification && !field) {
      continue;
    }

    const degreeParts = [qualification, field].filter(Boolean).map(escapeLatexInline);
    const degreeLabel = degreeParts.join(', ');
    const instLabel = institution ? escapeLatexInline(institution) : '';

    const lines: string[] = [];
    if (degreeFirst) {
      if (degreeLabel && instLabel) {
        lines.push(`\\textbf{${degreeLabel}} --- ${instLabel}`);
      } else if (degreeLabel || instLabel) {
        lines.push(`\\textbf{${degreeLabel || instLabel}}`);
      }
    } else {
      if (instLabel && degreeLabel) {
        lines.push(`\\textbf{${instLabel}} --- ${degreeLabel}`);
      } else if (instLabel || degreeLabel) {
        lines.push(`\\textbf{${instLabel || degreeLabel}}`);
      }
    }

    const metaParts: string[] = [];
    if (dateRange) {
      metaParts.push(dateRange);
    }
    if (grade) {
      metaParts.push(`Grade: ${escapeLatexInline(grade)}`);
    }
    if (metaParts.length > 0) {
      lines.push(`\\textit{${metaParts.join(' | ')}}`);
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
  const blocks: string[] = [];

  for (const project of document.projects) {
    const title = project.title.trim();
    const description = project.description?.trim() ?? '';
    const techs = project.technologies
      .map((t) => t.text.trim())
      .filter(Boolean)
      .map(escapeLatexInline);
    const linkLatex = project.links
      .map((link) => {
        const res = renderSafeHyperlink(link.url, link.label || link.url, { allowMailto: false });
        return res.ok ? res.latex : res.fallbackText;
      })
      .filter(Boolean);
    const bullets = renderLatexBulletList(project.bullets);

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
      lines.push(`\\textit{Technologies: ${techs.join(', ')}}`);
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
    const dateRange = formatLatexDateRange({ start: cert.issued, end: cert.expires });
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

export function renderStandardSectionBody(
  section: ResolvedSection,
  document: ResumeDocument,
  hooks: TemplateTypographyHooks = {},
): string {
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
    case 'achievements':
      return renderLatexBulletList(document.achievements);
    case 'languages':
      return renderLatexBulletList(document.languages);
    case 'publications':
      return renderLatexBulletList(document.publications);
    default:
      return section.customSection ? renderLatexBulletList(section.customSection.entries) : '';
  }
}
