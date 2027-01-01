const { test, expect } = require('@playwright/test');
const { stopButton, uiReplies, revokeAccess, closeDialog, grantChatAccess, shareChat, sendAnotherMessage, selectModel, sendMessage, REPLY, uiReply, loginAndPageReturn } = require('./helpers/chat');

test.describe('chat share', () => {
    let owner;
    let user;

    test.beforeEach(async ({ browser }) => {
        const { OWUI_EMAIL, OWUI_PASSWORD, OWUI2_EMAIL, OWUI2_PASSWORD } = process.env;
        owner = await loginAndPageReturn(browser, OWUI_EMAIL, OWUI_PASSWORD);
        user = await loginAndPageReturn(browser, OWUI2_EMAIL, OWUI2_PASSWORD);
    });

    test.afterEach(async () => {
        await owner?.context.close();
        await user?.context.close();
    });

    test('Owner sharing chat with a user', async () => {
        let shareLink;
        await test.step('S1 private	', async () => {
            await selectModel(owner.page, 'fake-stream');
            await sendMessage(owner.page, 'Hi');
            await expect(uiReply(owner.page)).toHaveText(REPLY, { timeout: 20000 });
            await expect(stopButton(owner.page)).toBeHidden({ timeout: 10000 });
            shareLink = await shareChat(owner.page);
            console.log(`shared link is ${shareLink}`);
            const shareResponse = user.page.waitForResponse((r) => r.url().includes('/api/v1/chats/share/'));
            await user.page.goto(shareLink);
            expect((await shareResponse).status()).toBe(401);
            await expect(user.page).toHaveURL('/', { timeout: 5000 });
            await expect(user.page.locator('#message-input-container')).toBeVisible();
            await expect(uiReplies(user.page)).toHaveCount(0);
        })
        await test.step('S2 granted', async () => {
            if (!process.env.MUTATE) await grantChatAccess(owner.page, 'User Tester');
            await user.page.goto(shareLink);
            await expect(user.page.locator('button', { hasText: 'Clone Chat' })).toBeVisible({ timeout: 5000 });
            await expect(uiReply(user.page)).toHaveText(REPLY, { timeout: 5000 });
            await expect(user.page).toHaveURL(shareLink);
            await expect(user.page.locator('#message-input-container')).toBeHidden();

        })
        await test.step('S3 snapshot', async () => {
            await closeDialog(owner.page);
            await sendAnotherMessage(owner.page, 'Second message');
            await expect(uiReplies(owner.page)).toHaveCount(2);
            await expect(uiReply(owner.page)).toHaveText(REPLY, { timeout: 20000 });
            await expect(stopButton(owner.page)).toBeHidden({ timeout: 10000 });
            await user.page.reload();
            await expect(uiReplies(user.page)).toHaveCount(1);
            await expect(uiReply(user.page)).toHaveText(REPLY, { timeout: 20000 });


            shareLink = await shareChat(owner.page);

            await user.page.goto(shareLink);
            await expect(uiReplies(user.page)).toHaveCount(2);
            // await user.page.pause();
        })
        await test.step('S4 revoke', async () => {
            await revokeAccess(owner.page, 'User Tester');
            const shareResponse = user.page.waitForResponse((r) => r.url().includes('/api/v1/chats/share/'));
            await user.page.goto(shareLink);
            expect((await shareResponse).status()).toBe(401);
            await expect(user.page).toHaveURL('/', { timeout: 5000 });
            await expect(user.page.locator('#message-input-container')).toBeVisible();
            await expect(uiReplies(user.page)).toHaveCount(0);
        })
    })


});
