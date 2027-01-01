const { test, expect } = require('@playwright/test');
const { setSharingMode, accessSaved, stopButton, chatInput, uiReplies, revokeAccess, closeDialog, grantChatAccess, shareChat, sendAnotherMessage, selectModel, sendMessage, REPLY, uiReply, loginAndPageReturn } = require('./helpers/chat');
const { SAFE_REPLY } = require('./helpers/guard');
const { savedMessages, postFollowUp } = require('./helpers/shared-write');

test.describe('allow replies', () => {
    let owner;
    let user;
    test('A1	Read-only under Clone only, then can reply under Allow replies', async ({ browser }) => {
        let link;
        const { OWUI_EMAIL, OWUI_PASSWORD, OWUI2_EMAIL, OWUI2_PASSWORD } = process.env;
        owner = await loginAndPageReturn(browser, OWUI_EMAIL, OWUI_PASSWORD);
        user = await loginAndPageReturn(browser, OWUI2_EMAIL, OWUI2_PASSWORD);

        await test.step('Setup', async () => {
            await selectModel(owner.page, 'guard-stub');
            await sendMessage(owner.page, 'OWNER-MSG');
            await expect(uiReply(owner.page)).toContainText(SAFE_REPLY, { timeout: 20000 });
            link = await shareChat(owner.page);
            await grantChatAccess(owner.page, 'User Tester');
        })

        await test.step('Before (control)', async () => {
            await user.page.goto(link);
            await expect(user.page.locator('button', { hasText: 'Clone Chat' })).toBeVisible({ timeout: 5000 });
            await expect(user.page.getByRole('textbox', { name: 'Send a Message' })).toHaveCount(0);
        })

        await test.step('Switch', async () => {
            if (process.env.MUTATE !== '1') {
                const saved = accessSaved(owner.page);
                await owner.page.getByRole('combobox', { name: 'Sharing mode' }).selectOption('continue');
                await saved;
            }
        })

        await test.step('After', async () => {
            await user.page.goto(link);
            await expect(user.page).toHaveURL(/\/c\//);
            await sendAnotherMessage(user.page, 'GUEST-MSG');
            await expect(uiReplies(user.page)).toHaveCount(2);
            await expect(owner.page.getByText('GUEST-MSG')).toBeVisible();
            await expect(uiReplies(owner.page)).toHaveCount(2);
        })

        await test.step('back to Clone only', async () => {
            if (process.env.MUTATE !== 'a2') {
                const saved = accessSaved(owner.page);
                await owner.page.getByRole('combobox', { name: 'Sharing mode' }).selectOption({ label: 'Clone only' });
                await saved;
            }
            await user.page.goto(link);
            await expect(user.page.locator('button', { hasText: 'Clone Chat' })).toBeVisible({ timeout: 5000 });
            await expect(user.page).toHaveURL(/\/s\//);
            await expect(user.page.getByText('GUEST-MSG')).toBeVisible();
            await expect(user.page.getByRole('textbox', { name: 'Send a Message' })).toHaveCount(0);
            // await closeDialog(owner.page);
        })

        await test.step('A3: revoke while Allow replies is on', async () => {
            // await setSharingMode('continue');
            const saved = accessSaved(owner.page);
            await owner.page.getByRole('combobox', { name: 'Sharing mode' }).selectOption('continue');
            await saved;
            await user.page.goto(link);
            await expect(user.page).toHaveURL(/\/c\//);
            const liveUrl = user.page.url();

            if (process.env.MUTATE !== 'a3') await revokeAccess(owner.page, 'User Tester');

            for (const url of [link, liveUrl]) {
                await user.page.goto(url);
                await expect(user.page).toHaveURL('/');
                await expect(chatInput(user.page)).toBeVisible();
                await expect(uiReplies(user.page)).toHaveCount(0);
            }
            await closeDialog(owner.page);
        });
    })
    test('A4: server refuses a hand-made write under Clone only', async ({ browser }) => {
        test.setTimeout(90_000);
        const { OWUI_EMAIL, OWUI_PASSWORD, OWUI2_EMAIL, OWUI2_PASSWORD } = process.env;
        owner = await loginAndPageReturn(browser, OWUI_EMAIL, OWUI_PASSWORD);
        user = await loginAndPageReturn(browser, OWUI2_EMAIL, OWUI2_PASSWORD);
        let chatId;
        let control;

        await test.step('Setup: shared chat under Allow replies', async () => {
            await selectModel(owner.page, 'fake-stream');
            await sendMessage(owner.page, 'Hello by owner');
            await expect(uiReply(owner.page)).toContainText(REPLY, { timeout: 30000 });
            await expect(stopButton(owner.page)).toBeHidden({ timeout: 20000 });
            chatId = owner.page.url().split('/c/')[1];
            await shareChat(owner.page);
            await grantChatAccess(owner.page, 'User Tester');
            await setSharingMode(owner.page, 'continue');
        });

        await test.step('Control: the hand-made write is accepted', async () => {
            const parentId = (await savedMessages(owner.page, chatId))
                .find((m) => m.role === 'assistant').id;
            control = await postFollowUp(user.page, { chatId, parentId, content: 'hand-made write, Allow replies' });
            expect(control.status).toBe(200);
            const ids = (await savedMessages(owner.page, chatId)).map((m) => m.id);
            expect(ids).toContain(control.userMessageId);
        });

        await test.step('Clone only: the same write is refused', async () => {
            if (process.env.MUTATE !== 'a4') {
                await setSharingMode(owner.page, { label: 'Clone only' });
            }
            const before = await savedMessages(owner.page, chatId);
            const refused = await postFollowUp(user.page, { chatId, parentId: control.replyId, content: 'hand-made write, Clone only' });
            expect(refused.status).toBe(404);
            expect(await savedMessages(owner.page, chatId)).toEqual(before);
        });
    });
});
