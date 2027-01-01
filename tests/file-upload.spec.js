const { expect, test } = require('@playwright/test');
const { login, selectModel, sendMessage, REPLY, uiReply, userAvatar } = require('./helpers/chat');
const { attachTextFile, messageChip, composerChip, removeAttachment } = require('./helpers/files');

test.describe('File Upload', () => {
    test.beforeEach(async ({ page }) => {
        await login(page);
        await selectModel(page, 'fake-stream');
    })
    test('U1: chip survives send and reload', async ({ page }, testInfo) => {
        const fileName = `notes-${Date.now()}.txt`
        await attachTextFile(page, fileName, 'some text');
        if (process.env.MUTATE) await removeAttachment(page, fileName);
        await sendMessage(page, 'Hello');
        await expect(messageChip(page, fileName)).toHaveCount(1);
        await expect(composerChip(page, fileName)).toHaveCount(0);
        await expect(uiReply(page)).toHaveText(REPLY, { timeout: 20000 });
        await page.reload();
        // await expect(userAvatar(page)).toBeVisible();
        await expect(uiReply(page)).toHaveText(REPLY, { timeout: 20000 });
        await expect(messageChip(page, fileName)).toHaveCount(1);
    });
    test('U2: removed file is not sent', async ({ page }) => {
        const fileName = `notes-${Date.now()}.txt`
        await attachTextFile(page, fileName, 'some text');
        if (!process.env.MUTATE) {
            await removeAttachment(page, fileName);
            await expect(composerChip(page, fileName)).toHaveCount(0);
        }
        await sendMessage(page, 'Hello');
        await expect(uiReply(page)).toHaveText(REPLY, { timeout: 20000 });
        const chatSection = page.locator('[aria-labelledby="chat-conversation"] > ul');
        const userMessageSection = chatSection.locator('[role="listitem"]').first();
        await userMessageSection.locator('.markdown-prose').waitFor({ state: 'visible' });
        await expect(messageChip(page, fileName)).toHaveCount(0);
        await page.reload();
        await userMessageSection.locator('.markdown-prose').waitFor({ state: 'visible' });
        await expect(userAvatar(page)).toBeVisible();
        await expect(messageChip(page, fileName)).toHaveCount(0);
    })
})