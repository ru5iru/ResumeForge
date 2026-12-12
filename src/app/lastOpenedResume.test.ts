import { describe, expect, it } from 'vitest';
import {
  clearLastOpenedResumeId,
  LAST_OPENED_RESUME_STORAGE_KEY,
  loadLastOpenedResumeId,
  saveLastOpenedResumeId,
} from './lastOpenedResume';

describe('lastOpenedResume (RF-194)', () => {
  it('handles missing window gracefully in Node environment', () => {
    expect(loadLastOpenedResumeId()).toBeNull();
    expect(() => saveLastOpenedResumeId('resume-1')).not.toThrow();
    expect(() => clearLastOpenedResumeId('resume-1')).not.toThrow();
    expect(LAST_OPENED_RESUME_STORAGE_KEY).toBe('resumeforge:last-opened-resume-id');
  });
});
