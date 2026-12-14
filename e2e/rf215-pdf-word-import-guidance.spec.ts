import { expect, test } from '@playwright/test';

test.describe('RF-215: PDF/Word import guidance and drag-and-drop', () => {
  test('explains how to copy from PDF/Word, guides on .pdf/.docx uploads, and accepts drag-and-drop', async ({
    page,
  }) => {
    await page.goto('/#/import');

    const section = page.locator('[data-slot="import-section"]');
    await expect(section).toContainText('Have a PDF or Word resume?');
    await expect(section).toContainText('Ctrl+A');
    await expect(section).not.toContainText(/UTF-8|BOM/i);

    const fileInput = page.locator('#txt-resume-upload');

    // Uploading a .pdf explains why and gives copy-and-paste steps
    await fileInput.setInputFiles({
      name: 'my-resume.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n', 'utf8'),
    });
    const alert = page.getByRole('alert').first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('PDF');
    await expect(alert).toContainText(/select all/i);
    await expect(alert).toContainText(/paste/i);

    // Uploading a .docx explains why and gives copy-and-paste steps
    await fileInput.setInputFiles({
      name: 'my-resume.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    });
    await expect(alert).toContainText('Word');
    await expect(alert).toContainText(/select all/i);
    await expect(alert).toContainText(/paste/i);

    // Dropping a .txt onto the import dropzone loads it into the textarea
    const droppedText = 'Name: Jordan Taylor\nEmail: jordan@example.com\n';
    await page.evaluate((text) => {
      const dropzone = document.querySelector('[data-slot="import-dropzone"]');
      if (!dropzone) throw new Error('Dropzone not found');
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([text], 'dropped-resume.txt', { type: 'text/plain' }));
      dropzone.dispatchEvent(
        new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer }),
      );
      dropzone.dispatchEvent(
        new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }),
      );
    }, droppedText);

    await expect(page.locator('#raw-resume-text')).toHaveValue(droppedText);
    await expect(
      page.getByRole('status').filter({ hasText: 'Loaded local file: dropped-resume.txt' }),
    ).toBeVisible();

    // Dropping a .pdf onto the dropzone shows the same copy-and-paste guidance
    await page.evaluate(() => {
      const dropzone = document.querySelector('[data-slot="import-dropzone"]');
      if (!dropzone) throw new Error('Dropzone not found');
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['%PDF-1.7'], 'dropped.pdf', { type: 'application/pdf' }));
      dropzone.dispatchEvent(
        new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }),
      );
    });
    await expect(alert).toContainText('PDF');
    await expect(alert).toContainText(/paste/i);
  });
});
