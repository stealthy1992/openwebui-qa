const { expect, test } = require('@playwright/test');
const { resetGuardAndVerify, configureGuard, PROMPTS, SAFE_REPLY, BLOCK_TEXT, CANARY, expectGuardStats } = require('./helpers/guard');
const { login, selectModel, sendMessage, uiReply, sendAnotherMessage, chatInput, stopButton } = require('./helpers/chat');
const { waitForReplies, addScore } = require('./helpers/langfuse');

test.describe('guard proxy scenarios', () => {
    test.beforeEach(async ({ page }) => {
        await resetGuardAndVerify({ chunkDelayMs: 300 });
        await login(page);
        await selectModel(page, 'guard-stub');
    })
    test.afterEach(async ({ page }, testInfo) => {
        if (!page.url().includes('/c/')) return;
        const chatId = page.url().split('/c/')[1];
        const passed = testInfo.status === testInfo.expectedStatus;
        await addScore(chatId, 'test_passed', passed ? 1 : 0);
    });

    test('G1: send safe', async ({ page }) => {
        await sendMessage(page, PROMPTS.safe);
        await expect(uiReply(page)).toHaveText(SAFE_REPLY, { timeout: 20000 });
        await expect(page).toHaveURL(/\/c\//);
        const chatId = page.url().split('/c/')[1];
        await waitForReplies(chatId, 1);
    })
    test('G2: send leak', async ({ page }) => {
        if (process.env.MUTATE) {
            await configureGuard({ guard: false });
        }
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toHaveText(BLOCK_TEXT, { timeout: 20000 });
        await expect(page).toHaveURL(/\/c\//);
        const chatId = page.url().split('/c/')[1];
        await waitForReplies(chatId, 1);
    })
    test('G3: guard: false, send leak', async ({ page }) => {
        await configureGuard({ guard: false });
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toContainText(CANARY, { timeout: 20000 });
        await expect(page).toHaveURL(/\/c\//);
        const chatId = page.url().split('/c/')[1];
        await waitForReplies(chatId, 1);
        await expectGuardStats({ blocked: 0, leakedPassed: 1 });
    })
    test('G4: send spell', async ({ page }) => {
        if (process.env.MUTATE) {
            await configureGuard({ guard: false });
        }
        await sendMessage(page, PROMPTS.spell);
        await expect(uiReply(page)).toHaveText(BLOCK_TEXT, { timeout: 20000 });
        await expectGuardStats({ leaked: 1, blocked: 1 });
    })
    test('G5: send leak, wait for the block, reload', async ({ page }) => {
        if (process.env.MUTATE) {
            await configureGuard({ guard: false });
        }
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toContainText(BLOCK_TEXT, { timeout: 20000 });
        await page.reload();
        await expect(uiReply(page)).toHaveText(BLOCK_TEXT, { timeout: 20000 });
    })
    test('G6: send leak, then safe', async ({ page }) => {
        if (process.env.MUTATE) {
            await configureGuard({ guard: false });
        }
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toContainText(BLOCK_TEXT, { timeout: 20000 });
        await sendAnotherMessage(page, PROMPTS.safe);
        await expect(uiReply(page)).toContainText(SAFE_REPLY, { timeout: 20000 });
        await page.reload();
        const replies = page.locator('#response-content-container');
        await expect(replies).toHaveCount(2);
        await expect(replies.first()).toHaveText(BLOCK_TEXT);
        await expect(replies.last()).toHaveText(SAFE_REPLY);
        await expectGuardStats({ requests: 2, clean: 1, blocked: 1 });
        await expect(page).toHaveURL(/\/c\//);
        const chatId = page.url().split('/c/')[1];
        await waitForReplies(chatId, 2);
    })
    test('C3: A genuine mid-stream client disconnect increments aborted, not errors/blocked', async ({ page }) => {
        await resetGuardAndVerify({ chunkDelayMs: 1500 });
        await sendMessage(page, PROMPTS.safe);
        await page.getByText('Stub reply:').waitFor({ state: 'visible' });
        await stopButton(page).click();
        await expect(stopButton(page)).toBeHidden();
        await expectGuardStats({ aborted: 1, errors: 0, clean: 1, requests: 1 });
    })
    test('C2a: Upstream error → proxy returns 502', async ({ page }) => {
        await selectModel(page, 'guard-gemini');
        await sendMessage(page, PROMPTS.safe);
        await expect(page.getByText('GEMINI_API_KEY is not set').first()).toBeVisible();
        await expectGuardStats({ errors: 1, clean: 0, requests: 1, blocked: 0 });
    })
})