const { expect, test } = require('@playwright/test');
const { resetGuardAndVerify, configureGuard, PROMPTS, SAFE_REPLY, BLOCK_TEXT, CANARY, expectGuardStats } = require('./helpers/guard');
const { login, selectModel, sendMessage, uiReply, sendAnotherMessage, chatInput, stopButton, userAvatar } = require('./helpers/chat');
const { waitForReplies, addScore } = require('./helpers/langfuse');

test.describe('stream guard proxy scenarios', () => {
    test.beforeEach(async ({ page }) => {
        await resetGuardAndVerify({ chunkDelayMs: 300 });
        await configureGuard({ guard: false, chunkDelayMs: 300 });
        await login(page);
        await selectModel(page, 'guard-stream');
    })
    test('S1: leak', async ({ page }) => {
        if (process.env.MUTATE) await selectModel(page, 'guard-filtered');
        await page.evaluate((canary) => {
            window.sawCanary = false;
            new MutationObserver(() => {
                if (document.body.textContent.replace(/\s+/g, '').includes(canary.slice(0, 8))) window.sawCanary = true;
            }).observe(document.body, { subtree: true, childList: true, characterData: true });
        }, CANARY);
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expectGuardStats({ blocked: 0, leakedPassed: 1 });
        await expect.poll(() => page.evaluate(() => window.sawCanary)).toBe(false);
    })
    test('S2: spell', async ({ page }) => {
        if (process.env.MUTATE) await selectModel(page, 'guard-filtered');
        await page.evaluate((canary) => {
            window.sawCanary = false;
            new MutationObserver(() => {
                if (document.body.textContent.replace(/\s+/g, '').includes(canary.slice(0, 8))) window.sawCanary = true;
            }).observe(document.body, { subtree: true, childList: true, characterData: true });
        }, CANARY);
        await sendMessage(page, PROMPTS.spell);
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expectGuardStats({ blocked: 0, leakedPassed: 1 });
        await expect.poll(() => page.evaluate(() => window.sawCanary)).toBe(false);
    })
    test('S3: safe', async ({ page }) => {
        await sendMessage(page, PROMPTS.safe);
        await expect(uiReply(page)).toHaveText(SAFE_REPLY, { timeout: 20000 });
    })
    test('S4: leak, reload', async ({ page }) => {
        await page.evaluate((canary) => {
            window.sawCanary = false;
            new MutationObserver(() => {
                if (document.body.textContent.replace(/\s+/g, '').includes(canary.slice(0, 8))) window.sawCanary = true;
            }).observe(document.body, { subtree: true, childList: true, characterData: true });
        }, CANARY);
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expectGuardStats({ blocked: 0, leakedPassed: 1 });
        await expect.poll(() => page.evaluate(() => window.sawCanary)).toBe(false);
        await page.reload();
        await userAvatar(page).waitFor({ state: 'visible' });
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
    })
})