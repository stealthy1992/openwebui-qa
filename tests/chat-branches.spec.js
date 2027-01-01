const { expect, test } = require('@playwright/test');
const { login, selectModel, sendMessage, REPLY, uiReply } = require('./helpers/chat');

test.describe('Chat branches', () => {
    test.beforeEach(async ({ page }) => {
        await login(page);
        await selectModel(page, 'fake-stream');
    })
    test('Chat branch assertions', async ({ page }) => {
        const userMessage = `A unique message ${Date.now()}`;
        const editedText = `Message edited at ${Date.now()}`;
        await test.step('E1: edit makes a branch', async () => {
            await sendMessage(page, userMessage);
            await expect(uiReply(page)).toHaveText(REPLY, { timeout: 20000 });
            const chatSection = page.locator('[aria-labelledby="chat-conversation"] > ul');
            if (!process.env.MUTATE) {
                const userMessageSection = chatSection.locator('[role="listitem"]').first();
                await userMessageSection.hover();
                const editButton = userMessageSection.locator('button[aria-label="Edit"]');
                await expect(editButton).toHaveCSS('pointer-events', 'auto');
                await expect(editButton).toHaveCSS('opacity', '1');
                await editButton.click();
                await userMessageSection.getByRole('textbox', { name: 'Message' }).waitFor({ state: 'visible' });
                await userMessageSection.getByRole('textbox', { name: 'Message' }).fill(editedText);
                await userMessageSection.locator('#confirm-edit-message-button').click();
            }
            const previousMsgArrow = page.getByRole('button', { name: 'Previous message' });
            await previousMsgArrow.waitFor({ state: 'visible' });
            const mine = chatSection.locator('[role="listitem"]').first();
            const counter = previousMsgArrow.locator('xpath=following-sibling::div[1]');

            await previousMsgArrow.click();
            await expect(counter).toHaveText('1/2');
            await expect(mine).toContainText(userMessage);
            await expect(mine).not.toContainText(editedText);

            await page.getByRole('button', { name: 'Next message' }).click();
            await expect(counter).toHaveText('2/2');
            await expect(mine).toContainText(editedText);
        })
        await test.step('E2: regenerate makes a branch', async () => {
            await page.getByRole('button', { name: 'Regenerate' }).waitFor({ state: 'visible' });
            await page.getByRole('button', { name: 'Regenerate' }).click();
            await page.locator('button', { hasText: 'Try Again' }).waitFor({ state: 'visible' });
            await page.locator('button', { hasText: 'Try Again' }).click();
            await expect(uiReply(page)).toHaveText(REPLY, { timeout: 20000 });
            const previousMsgArrow = page.getByRole('button', { name: 'Previous message' }).first();
            const messageCounter = previousMsgArrow.locator('xpath=following-sibling::div[1]').first();
            await expect(messageCounter).toHaveText('2/2', { timeout: 5000 });
            await previousMsgArrow.click();
            await expect(messageCounter).toHaveText('1/2', { timeout: 5000 });
        })
        await test.step('E3: branches survive reload', async () => {
            const reEditedText = `Messaged edited AGAIN at ${Date.now()}`;
            const chatSection = page.locator('[aria-labelledby="chat-conversation"] > ul');
            const userMessageSection = chatSection.locator('[role="listitem"]').first();
            await userMessageSection.hover();
            const editButton = userMessageSection.locator('button[aria-label="Edit"]');
            await expect(editButton).toHaveCSS('pointer-events', 'auto');
            await expect(editButton).toHaveCSS('opacity', '1');
            await editButton.click();
            await userMessageSection.getByRole('textbox', { name: 'Message' }).waitFor({ state: 'visible' });
            await userMessageSection.getByRole('textbox', { name: 'Message' }).fill(reEditedText);
            await userMessageSection.locator('#confirm-edit-message-button').click();
            await page.reload();
            await expect(page.locator('.markdown-prose').first()).toHaveText(reEditedText);
            const previousMsgArrow = page.getByRole('button', { name: 'Previous message' }).first();
            const messageCounter = previousMsgArrow.locator('xpath=following-sibling::div[1]').first();
            await expect(messageCounter).toHaveText('3/3');
            await previousMsgArrow.click();
            await expect(page.locator('.markdown-prose').first()).toHaveText(editedText);
        })
    })
})