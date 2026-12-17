import { expect, test, type Locator } from '@playwright/test';

const LONG =
  'Reduced the median build time from fourteen minutes to four by caching compiler assets, splitting the test suite and removing two redundant code generation steps.';

const hiddenPixels = (field: Locator) =>
  field.evaluate((node) => ({
    x: node.scrollWidth - node.clientWidth,
    y: node.scrollHeight - node.clientHeight,
  }));

test('RF-255: long bullet text is fully visible at 360 px and stays one paragraph', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/#/create');
  await page.getByLabel('Resume title').fill('Long bullets');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await expect(page).toHaveURL(/#\/editor\//);
  await page
    .getByRole('navigation', { name: /section/i })
    .getByRole('button', { name: 'Experience' })
    .click();
  await page.getByRole('button', { name: 'Add role' }).click();
  await page.getByRole('button', { name: 'Add bullet' }).click();

  const bullet = page.getByRole('textbox', { name: 'Bullet 1' });
  await bullet.fill(`${LONG}\nSecond pasted line`);
  await expect(bullet).toHaveValue(`${LONG} Second pasted line`);
  await expect.poll(() => hiddenPixels(bullet)).toEqual({ x: 0, y: 0 });

  await bullet.press('Enter');
  await expect(bullet).toHaveValue(`${LONG} Second pasted line`);

  await page.getByRole('button', { name: 'Add bullet' }).click();
  const second = page.getByRole('textbox', { name: 'Bullet 2' });
  await second.fill('Short');
  expect((await second.boundingBox())!.height).toBeLessThan(60);

  // A wider screen rewraps to a shorter field.
  const narrow = (await bullet.boundingBox())!.height;
  await page.setViewportSize({ width: 1000, height: 740 });
  await expect.poll(async () => (await bullet.boundingBox())!.height).toBeLessThan(narrow);
});
