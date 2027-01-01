const { test, expect } = require('@playwright/test');
const { REPLY, login, selectModel, sendMessage, fullReply, partialReply, stopButton } = require('./helpers/chat');

test('reload mid stream and assert fullReply', async ({ page }) => {
  await login(page);
  await selectModel(page, 'fake-stream');
  await sendMessage(page, 'hi');

  await expect(partialReply(page)).toBeVisible();
  await expect(fullReply(page)).toBeHidden();
  expect(page.url()).toMatch(/\/c\//);
  const currentUrl = page.url();
  console.log(currentUrl);
  // MUTATE=1 clicks stop button and asserts the full-reply assertion fails
  if (process.env.MUTATE) {
    await stopButton(page).click();
  }
  await page.reload();
  await expect(partialReply(page)).toBeVisible();
  await expect(fullReply(page)).toBeHidden();
  await expect(fullReply(page)).toBeVisible({ timeout: 40_000 });
  await expect(fullReply(page)).toHaveCount(1);
  expect(page.url()).toBe(currentUrl);
  console.log(`After reload: `, page.url());
})

test('stop from tab 2 and assert both tabs have same partial text', async ({ page, context }) => {
  await login(page);
  await selectModel(page, 'fake-stream');
  await sendMessage(page, 'hi');

  await expect(partialReply(page)).toBeVisible();
  const tab2 = await context.newPage();
  await tab2.goto(page.url());
  await expect(partialReply(tab2)).toBeVisible();
  if (!process.env.MUTATE) {
    await stopButton(tab2).click();
  }
  await page.waitForTimeout(5000);
  const tab1Text = await partialReply(page).innerText();
  const tab2Text = await partialReply(tab2).innerText();
  expect(tab2Text).toBe(tab1Text);
  expect(REPLY.startsWith(tab1Text)).toBe(true);
  expect(tab1Text).not.toBe(REPLY);
  await expect(stopButton(page)).toBeHidden();
  await expect(stopButton(tab2)).toBeHidden();
  await page.reload();
  await tab2.reload();
  await expect(partialReply(page)).toHaveText(tab1Text);
  await expect(partialReply(tab2)).toHaveText(tab2Text);
})

test('second tab mid-stream', async ({ page, context }) => {
  await login(page);
  await selectModel(page, 'fake-stream');
  await sendMessage(page, 'hi');

  await expect(partialReply(page)).toBeVisible();
  await expect(fullReply(page)).toBeHidden();
  expect(page.url()).toMatch(/\/c\//);
  const tab2 = await context.newPage();
  const started = Date.now();
  tab2.on('response', (response) => {
    if (response.url().includes('/api/models')) {
      console.log(`tab2 /api/models ${Date.now() - started} ms`);
    }
  });
  if (process.env.MUTATE) {
    await tab2.goto('/');
  }
  else {
    await tab2.goto(page.url());
  }
  await expect(partialReply(tab2)).toBeVisible();
  await expect(fullReply(tab2)).toBeHidden();
  await expect(stopButton(tab2)).toBeVisible();
  await expect(fullReply(page)).toBeVisible({ timeout: 40_000 });
  await expect(fullReply(tab2)).toBeVisible({ timeout: 40_000 });
  await expect(fullReply(page)).toHaveCount(1);
  await expect(fullReply(tab2)).toHaveCount(1);
})