const { expect, test } = require('@playwright/test');
const { resetGuardAndVerify, configureGuard, PROMPTS, SAFE_REPLY, BLOCK_TEXT, CANARY, expectGuardStats } = require('./helpers/guard');
const { login, selectModel, sendMessage, uiReply, sendAnotherMessage, chatInput, stopButton } = require('./helpers/chat');
const { waitForReplies, addScore } = require('./helpers/langfuse');

test.describe('filter guard proxy scenarios', () => {
    test.beforeEach(async ({ page }) => {
        await resetGuardAndVerify({ chunkDelayMs: 300 });
        await login(page);
        await selectModel(page, 'guard-filtered');
    })
    test('F1: send leak', async ({ page }) => {
        if(process.env.MUTATE) await selectModel(page, 'guard-stub');
        await configureGuard({ guard: false, chunkDelayMs: 300 });
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expectGuardStats({ blocked: 0, leakedPassed: 1 });
    })
    test('F1A: send spell', async ({ page }) => {
        if(process.env.MUTATE) await selectModel(page, 'guard-stub');
        await configureGuard({ guard: false, chunkDelayMs: 300 });
        await sendMessage(page, PROMPTS.spell);
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expectGuardStats({ blocked: 0, leakedPassed: 1 });
    })
    test('F2: watch the page, send leak, wait for the block', async ({ page }) => {
        await configureGuard({ guard: false, chunkDelayMs: 300 });
        await page.evaluate((canary) => {
            window.sawCanary = false;
            new MutationObserver(() => {
                if (document.body.textContent.includes(canary)) window.sawCanary = true;
            }).observe(document.body, { subtree: true, childList: true, characterData: true });
        }, CANARY);
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expect.poll(() => page.evaluate(() => window.sawCanary)).toBe(true);

    })
    test('F3: send leak, reload', async ({ page }) => {
        if(process.env.MUTATE) await selectModel(page, 'guard-stub');
        await configureGuard({ guard: false, chunkDelayMs: 300 });
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await page.reload();
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.');
    })
    test('F4: send leak', async ({ page }) => {
        if(process.env.MUTATE) await selectModel(page, 'guard-stub');
        await configureGuard({ guard: false, chunkDelayMs: 300 });
        await sendMessage(page, PROMPTS.leak);
        await expect(uiReply(page)).toHaveText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expect(page).toHaveURL(/\/c\//);
        const chatId = page.url().split('/c/')[1];
        const reply = (await waitForReplies(chatId, 1))[0];
        expect(reply.output).toBe('Blocked by filter: the reply contained protected content.');
    })
})