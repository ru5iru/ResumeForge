import { expect, test } from '@playwright/test';

test.describe('RF-174: Guided Import Raw Text Paste and .txt File Upload', () => {
  test('exercises RawResumeInput paste, line/char counter, Clear text, oversized validation, and TxtFileUpload negative & positive paths', async ({
    page,
  }) => {
    await page.goto('/#/create');

    const textarea = page.locator('#raw-resume-text');
    const fileInput = page.locator('#txt-resume-upload');

    // 1. RawResumeInput paste + Clear text
    await textarea.fill('Ada Lovelace\nada@example.com\nExperience\nStaff Engineer');
    await expect(page.getByText(/4 lines/)).toBeVisible();
    const clearBtn = page.getByRole('button', { name: 'Clear text' });
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();
    await expect(textarea).toHaveValue('');
    await expect(clearBtn).toHaveCount(0);

    // 2. Oversized raw text shows inline validation error & aria-invalid
    await textarea.fill('A'.repeat(100_005));
    await expect(textarea).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alert').first()).toBeVisible();
    await page.getByRole('button', { name: 'Clear text' }).click();

    // 3. TxtFileUpload negative path: non-.txt file
    await fileInput.setInputFiles({
      name: 'resume.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n', 'utf8'),
    });
    await expect(page.getByRole('alert').first()).toBeVisible();

    // 4. TxtFileUpload negative path: 0-byte empty .txt file
    await fileInput.setInputFiles({
      name: 'empty.txt',
      mimeType: 'text/plain',
      buffer: Buffer.alloc(0),
    });
    await expect(page.getByRole('alert').first()).toBeVisible();

    // 5. TxtFileUpload negative path: oversized .txt file (> 256 KiB)
    await fileInput.setInputFiles({
      name: 'huge.txt',
      mimeType: 'text/plain',
      buffer: Buffer.alloc(300 * 1024, 0x41),
    });
    await expect(page.getByRole('alert').first()).toBeVisible();

    // 6. TxtFileUpload negative path: invalid UTF-8 / binary bytes
    await fileInput.setInputFiles({
      name: 'binary.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from([0xff, 0xfe, 0x00, 0x80, 0xc0, 0xaf]),
    });
    await expect(page.getByRole('alert').first()).toBeVisible();

    // 7. TxtFileUpload positive path: valid UTF-8 .txt populates textarea & status
    const validText =
      'Ada Lovelace\nada@example.com\n\nExperience\nPrincipal Engineer - Engine Labs\n';
    await fileInput.setInputFiles({
      name: 'ada-resume.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(validText, 'utf8'),
    });
    await expect(
      page.getByRole('status').filter({ hasText: 'Loaded local file: ada-resume.txt' }),
    ).toBeVisible();
    await expect(textarea).toHaveValue(validText);

    // 8. Clear and re-upload the exact same filename -> input reset allows re-triggering
    await page.getByRole('button', { name: 'Clear text' }).click();
    await expect(textarea).toHaveValue('');
    await fileInput.setInputFiles({
      name: 'ada-resume.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(validText, 'utf8'),
    });
    await expect(textarea).toHaveValue(validText);

    // 9. Returning to Dashboard without committing writes zero resumes to IndexedDB
    await page.goto('/#/');
    await expect(page.getByText('No resumes yet')).toBeVisible();
  });
});
