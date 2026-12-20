import { formatPartialDate, type PartialDate, type ResumeDocument } from '../core';
import { resolveRenderableSections } from '../templates';
import type { DownloadableFileArtifact } from './sourceDownload';

function formatPlainDateRange(
  start: PartialDate | undefined,
  end: PartialDate | undefined,
  current: boolean,
): string {
  const startStr = start ? formatPartialDate(start) : '';
  const endStr = current ? 'Present' : end ? formatPartialDate(end) : '';
  if (startStr && endStr) return `${startStr} - ${endStr}`;
  return startStr || endStr;
}

function sanitizePlainFilename(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 80);
  return `${slug || 'resume'}.txt`;
}

/**
 * Renders a ResumeDocument directly to UTF-8 plain text for application forms (RF-286).
 * Respects `sectionOrder` and `hiddenSections`, uses simple headings and `- ` bullets,
 * needs no compiler, and round-trips through `parseResume()` to the same key fields.
 */
export function renderResumeToPlainText(document: ResumeDocument): string {
  const blocks: string[] = [];

  // 1. Contact header
  const headerLines: string[] = [];
  if (document.contact.fullName.trim()) {
    headerLines.push(`Name: ${document.contact.fullName.trim()}`);
  }
  if (document.contact.email?.trim()) {
    headerLines.push(`Email: ${document.contact.email.trim()}`);
  }
  if (document.contact.phone?.trim()) {
    headerLines.push(`Phone: ${document.contact.phone.trim()}`);
  }
  if (document.contact.location?.trim()) {
    headerLines.push(`Location: ${document.contact.location.trim()}`);
  }
  for (const link of document.contact.links) {
    if (link.url.trim()) {
      headerLines.push(
        link.label.trim() ? `${link.label.trim()}: ${link.url.trim()}` : link.url.trim(),
      );
    }
  }
  if (headerLines.length > 0) {
    blocks.push(headerLines.join('\n'));
  }

  // 2. Visible, non-empty sections in canonical sectionOrder
  const sections = resolveRenderableSections(document);

  for (const section of sections) {
    const lines: string[] = [section.heading.toUpperCase()];

    switch (section.key) {
      case 'summary':
        if (document.summary?.trim()) {
          lines.push(document.summary.trim());
        }
        break;

      case 'experience': {
        const entryBlocks: string[] = [];
        for (const entry of document.experience) {
          const entryLines: string[] = [];
          if (entry.role.trim()) entryLines.push(`Role: ${entry.role.trim()}`);
          if (entry.company.trim()) entryLines.push(`Company: ${entry.company.trim()}`);
          if (entry.location?.trim()) entryLines.push(`Location: ${entry.location.trim()}`);
          const dates = formatPlainDateRange(entry.start, entry.end, entry.current);
          if (dates) entryLines.push(`Dates: ${dates}`);
          for (const bullet of entry.bullets) {
            if (bullet.text.trim()) entryLines.push(`- ${bullet.text.trim()}`);
          }
          if (entryLines.length > 0) entryBlocks.push(entryLines.join('\n'));
        }
        if (entryBlocks.length > 0) lines.push(entryBlocks.join('\n\n'));
        break;
      }

      case 'education': {
        const entryBlocks: string[] = [];
        for (const entry of document.education) {
          const entryLines: string[] = [];
          if (entry.qualification.trim()) {
            const qual = entry.field?.trim()
              ? `${entry.qualification.trim()}, ${entry.field.trim()}`
              : entry.qualification.trim();
            entryLines.push(`Qualification: ${qual}`);
          }
          if (entry.institution.trim()) entryLines.push(`Institution: ${entry.institution.trim()}`);
          const dates = formatPlainDateRange(entry.start, entry.end, false);
          if (dates) entryLines.push(`Dates: ${dates}`);
          if (entry.grade?.trim()) entryLines.push(`Grade: ${entry.grade.trim()}`);
          if (entryLines.length > 0) entryBlocks.push(entryLines.join('\n'));
        }
        if (entryBlocks.length > 0) lines.push(entryBlocks.join('\n\n'));
        break;
      }

      case 'skills':
        for (const category of document.skills) {
          const items = category.items.map((i) => i.text.trim()).filter(Boolean);
          if (items.length === 0) continue;
          const label = category.label.trim();
          lines.push(label ? `${label}: ${items.join(', ')}` : items.join(', '));
        }
        break;

      case 'projects': {
        const projBlocks: string[] = [];
        for (const project of document.projects) {
          const projLines: string[] = [];
          if (project.title.trim()) projLines.push(`Project: ${project.title.trim()}`);
          if (project.description?.trim()) projLines.push(project.description.trim());
          const techs = project.technologies.map((t) => t.text.trim()).filter(Boolean);
          if (techs.length > 0) projLines.push(`Technologies: ${techs.join(', ')}`);
          for (const bullet of project.bullets) {
            if (bullet.text.trim()) projLines.push(`- ${bullet.text.trim()}`);
          }
          if (projLines.length > 0) projBlocks.push(projLines.join('\n'));
        }
        if (projBlocks.length > 0) lines.push(projBlocks.join('\n\n'));
        break;
      }

      case 'certifications':
        for (const cert of document.certifications) {
          if (!cert.name.trim()) continue;
          const parts = [cert.name.trim()];
          if (cert.issuer?.trim()) parts.push(cert.issuer.trim());
          const dates = formatPlainDateRange(cert.issued, cert.expires, false);
          if (dates) parts.push(dates);
          lines.push(`- ${parts.join(' — ')}`);
        }
        break;

      case 'volunteer': {
        const volBlocks: string[] = [];
        for (const entry of document.volunteer) {
          const entryLines: string[] = [];
          if (entry.role.trim()) entryLines.push(`Role: ${entry.role.trim()}`);
          if (entry.organization.trim())
            entryLines.push(`Organization: ${entry.organization.trim()}`);
          const dates = formatPlainDateRange(entry.start, entry.end, entry.current);
          if (dates) entryLines.push(`Dates: ${dates}`);
          for (const bullet of entry.bullets) {
            if (bullet.text.trim()) entryLines.push(`- ${bullet.text.trim()}`);
          }
          if (entryLines.length > 0) volBlocks.push(entryLines.join('\n'));
        }
        if (volBlocks.length > 0) lines.push(volBlocks.join('\n\n'));
        break;
      }

      case 'achievements':
        for (const item of document.achievements) {
          if (item.text.trim()) lines.push(`- ${item.text.trim()}`);
        }
        break;

      case 'languages':
        for (const item of document.languages) {
          if (item.text.trim()) lines.push(`- ${item.text.trim()}`);
        }
        break;

      case 'publications':
        for (const item of document.publications) {
          if (item.text.trim()) lines.push(`- ${item.text.trim()}`);
        }
        break;

      default:
        if (section.customSection) {
          for (const item of section.customSection.entries) {
            if (item.text.trim()) lines.push(`- ${item.text.trim()}`);
          }
        }
        break;
    }

    if (lines.length > 1) {
      blocks.push(lines.join('\n'));
    }
  }

  return `${blocks.join('\n\n')}\n`;
}

export function buildPlainTextDownload(document: ResumeDocument): DownloadableFileArtifact {
  const text = renderResumeToPlainText(document);
  const bytes = new TextEncoder().encode(text);
  return {
    filename: sanitizePlainFilename(document.title),
    mimeType: 'text/plain;charset=utf-8',
    bytes,
    byteLength: bytes.byteLength,
  };
}
