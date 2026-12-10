import { expect, test } from '@playwright/test';

const SAMPLE_TXT_WITH_BOM = `\uFEFFName: Alex Rivera
alex.rivera@example.invalid | +1 555-0142 | Seattle, WA

PROFESSIONAL SUMMARY
Systems engineer focused on deterministic offline-first web applications.

EXPERIENCE
Staff Software Engineer | Northstar Systems | Jan 2022 - Present
- Built browser-local compilation pipelines with zero server dependency.

EDUCATION
B.Sc. Computer Science | Pacific Institute of Technology | 2017

SKILLS
Languages: TypeScript, C++, C#, .NET, Node.js, CI/CD

UNRECOGNIZED MISCELLANEOUS NOTE
Random unparsed line retained for manual entry
`;

test('RF-166 QA Round 1: Dashboard CRUD, UTF-8 .txt upload, parser review, and negative paths', async ({
  page,
}) => {
  await page.goto('/#/create');

  // Negative path 1: Parsing empty text shows accessible alert and stays on input screen
  await page.getByRole('button', { name: 'Parse and review text' }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Review parsed candidates' })).toHaveCount(0);

  // Negative path 2: Reject non-.txt file upload cleanly
  const fileInput = page.locator('#txt-resume-upload');
  await fileInput.setInputFiles({
    name: 'not-a-text-file.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n'),
  });
  await expect(page.getByRole('alert').first()).toContainText(/\.txt|plain text/i);

  // Positive path: Upload UTF-8 .txt with BOM
  await fileInput.setInputFiles({
    name: 'sample-qa.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(SAMPLE_TXT_WITH_BOM, 'utf8'),
  });
  await expect(page.getByRole('status').filter({ hasText: 'sample-qa.txt' })).toBeVisible();

  // Parse and review
  await page.getByRole('button', { name: 'Parse and review text' }).click();
  await expect(page.getByRole('heading', { name: 'Review parsed candidates' })).toBeVisible();
  await expect(page.getByLabel('Original source lines')).toBeVisible();

  // Exercise title edit, Accept unambiguous fields, and raw text retention opt-in
  await page.locator('#review-resume-title').fill('QA Imported Resume');
  await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();
  await page.getByLabel('Keep original raw import text as a hidden reference section').check();

  await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
  await page.waitForURL(/#\/editor\//);
  await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Alex Rivera');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(
    'alex.rivera@example.invalid',
  );

  // Dashboard CRUD: verify saved resume, duplicate, cancel delete, then confirm delete
  await page.goto('/#/');
  const savedList = page.getByRole('list', { name: 'Saved resumes' });
  await expect(savedList).toContainText('QA Imported Resume');

  await page.getByRole('button', { name: 'Duplicate QA Imported Resume' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Created copy:' })).toBeVisible();
  await expect(savedList.locator('li')).toHaveCount(2);

  // Open delete dialog on the copy and cancel first (negative/safe-cancel path)
  const deleteCopyBtn = savedList.getByRole('button', {
    name: /Delete QA Imported Resume \(Copy\)/i,
  });
  await deleteCopyBtn.click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete resume?' });
  await expect(deleteDialog).toBeVisible();
  await deleteDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(deleteDialog).toBeHidden();
  await expect(savedList.locator('li')).toHaveCount(2);

  // Confirm delete removes only the copy while preserving the original
  await deleteCopyBtn.click();
  await expect(deleteDialog).toBeVisible();
  await deleteDialog.getByRole('button', { name: 'Delete resume' }).click();
  await expect(deleteDialog).toBeHidden();
  await expect(savedList.locator('li')).toHaveCount(1);
  await expect(savedList).toContainText('QA Imported Resume');
});
