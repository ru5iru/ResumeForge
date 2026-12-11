export const SAMPLE_RESUME_TXT_FILENAME = 'resumeforge-sample-resume.txt';

/**
 * 100% synthetic UTF-8 plain-text starter resume formatted to match ResumeForge's
 * deterministic parser headings and conventions. Users can download this file,
 * replace the placeholder details locally in any text editor, and upload it back.
 */
export const SAMPLE_RESUME_TXT_CONTENT = [
  'Name: Jordan Taylor',
  'Email: jordan.taylor@example.invalid | Phone: +1 (555) 010-0199',
  'Location: Portland, OR',
  'Website: https://example.invalid/jtaylor',
  '',
  'Summary',
  'Systems engineer focused on reliable offline web applications and deterministic document pipelines.',
  '',
  'Experience',
  'Company: Northstar Systems',
  'Role: Staff Software Engineer',
  'Dates: Jan 2022 - Present',
  '- Designed local-first browser storage and deterministic LaTeX export workflows.',
  '- Reduced build and verification latency by 35% through automated regression fixtures.',
  '',
  'Company: Cascade Tooling',
  'Role: Software Engineer',
  'Dates: Jun 2019 - Dec 2021',
  '- Built accessible TypeScript form editors with strict schema validation.',
  '- Maintained automated cross-browser test suites covering offline and error paths.',
  '',
  'Education',
  'B.Sc. Computer Science - Pacific Institute of Technology (2015 - 2019)',
  '',
  'Skills',
  'Languages: TypeScript, JavaScript, Python, LaTeX',
  'Tools: React, Vite, IndexedDB, WebAssembly, Git',
  '',
  'Projects',
  'ResumeForge Starter - Local-first ATS-readable resume workbench',
  '- Compiles structured resume data into clean LaTeX and PDF artifacts offline.',
  '',
  'Certifications',
  'Certified Web Accessibility Specialist - Example Institute (2023)',
  '',
  'Languages',
  'English (Native), Spanish (Conversational)',
  '',
].join('\n');

export function buildSampleResumeTxtBlob(): Blob {
  return new Blob([SAMPLE_RESUME_TXT_CONTENT], {
    type: 'text/plain;charset=utf-8',
  });
}

export function triggerSampleResumeTxtDownload(): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const blob = buildSampleResumeTxtBlob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = SAMPLE_RESUME_TXT_FILENAME;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 0);
}
