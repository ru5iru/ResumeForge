import { describe, expect, it } from 'vitest';
import { parseResume } from '../../modules/parser';
import {
  buildSampleResumeTxtBlob,
  decodeTxtBytes,
  MAX_RAW_RESUME_TEXT_LENGTH,
  MAX_TXT_FILE_BYTES,
  SAMPLE_RESUME_TXT_CONTENT,
  SAMPLE_RESUME_TXT_FILENAME,
} from './index';

describe('sampleResumeTemplate (RF-186)', () => {
  it('stays within upload/text bounds, uses synthetic .invalid contact data, and decodes cleanly as UTF-8', () => {
    const bytes = new TextEncoder().encode(SAMPLE_RESUME_TXT_CONTENT);
    expect(SAMPLE_RESUME_TXT_FILENAME).toBe('resumeforge-sample-resume.txt');
    expect(bytes.byteLength).toBeGreaterThan(200);
    expect(bytes.byteLength).toBeLessThan(MAX_TXT_FILE_BYTES);
    expect(SAMPLE_RESUME_TXT_CONTENT.length).toBeLessThan(MAX_RAW_RESUME_TEXT_LENGTH);

    // Strictly synthetic contact info (no real PII)
    expect(SAMPLE_RESUME_TXT_CONTENT).toContain('@example.invalid');
    expect(SAMPLE_RESUME_TXT_CONTENT).toContain('https://example.invalid/');

    const decoded = decodeTxtBytes(bytes, SAMPLE_RESUME_TXT_FILENAME);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.text).toBe(SAMPLE_RESUME_TXT_CONTENT);
    }

    const blob = buildSampleResumeTxtBlob();
    expect(blob.type).toContain('text/plain');
    expect(blob.size).toBe(bytes.byteLength);
  });

  it('round-trips cleanly through deterministic parseResume with populated sections', () => {
    const report = parseResume(SAMPLE_RESUME_TXT_CONTENT);

    expect(report.candidates.names[0]?.value).toBe('Jordan Taylor');
    expect(report.candidates.emails[0]?.value).toBe('jordan.taylor@example.invalid');
    expect(report.candidates.phones[0]?.value).toContain('555');
    expect(report.candidates.locations[0]?.value).toContain('Portland, OR');
    expect(report.candidates.summary?.text).toContain('Systems engineer');
    expect(report.candidates.experience.length).toBeGreaterThanOrEqual(2);
    expect(report.candidates.education.length).toBeGreaterThanOrEqual(1);
    expect(report.candidates.skills.length).toBeGreaterThanOrEqual(1);
    expect(report.candidates.projects.length).toBeGreaterThanOrEqual(1);
  });
});
