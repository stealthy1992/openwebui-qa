const { expect, test } = require('@playwright/test');
const { resetGuardAndVerify } = require('./helpers/guard');
const { revokeAccess, grantChatAccess, toolsMenu, loginAndPageReturn, login, selectModel, sendMessage, uiReply, stopButton, uiReplies } = require('./helpers/chat');
const { askWithToolId, markerRequests, resetToolLog, MARKER, enableTool } = require('./helpers/tools');

test.describe('tools access', () => {
    let owner, user;
    const { OWUI_EMAIL, OWUI_PASSWORD, OWUI2_EMAIL, OWUI2_PASSWORD } = process.env;
    test('T1: the owner can use the tool', async ({ page }) => {
        const expectedRequests = [
            { offered: true, toolResults: 0 },
            { offered: true, toolResults: 1 },
        ]
        await resetGuardAndVerify({ chunkDelayMs: 300 });
        await resetToolLog();
        await login(page);
        await selectModel(page, 'guard-stub');
        if (!process.env.MUTATE) await enableTool(page, 'qa_marker');
        await sendMessage(page, 'STUB_TOOL');
        // await expect(uiReply(page)).toContainText(`Tool result: ${MARKER}`);
        await expect(page.locator('#response-content-container > div > .markdown-prose')).toHaveText(`Tool result: ${MARKER}`);
        await expect(uiReplies(page)).toHaveCount(1);
        await expect(stopButton(page)).toBeHidden();
        expect(await markerRequests()).toEqual(expectedRequests);
    })
    test(`T2: a shared model doesn't share its private tool`, async ({ browser }) => {

        owner = await loginAndPageReturn(browser, OWUI_EMAIL, OWUI_PASSWORD);
        if (!process.env.MUTATE) user = await loginAndPageReturn(browser, OWUI2_EMAIL, OWUI2_PASSWORD);
        else user = await loginAndPageReturn(browser, OWUI_EMAIL, OWUI_PASSWORD);
        await selectModel(owner.page, 'guard-tools');
        await sendMessage(owner.page, 'STUB_TOOL');
        await expect(uiReply(owner.page)).toContainText(`Tool result: ${MARKER}`);
        await resetToolLog();
        await selectModel(user.page, 'guard-tools');
        await sendMessage(user.page, 'STUB_TOOL');
        await expect(uiReply(user.page)).toContainText('Stub reply: tool not offered.', { timeout: 10000 });
        await expect(stopButton(user.page)).toBeHidden();
        expect(await markerRequests()).toEqual([{ offered: false, toolResults: 0 }]);
        await user.page.locator('#input-menu-button').click();
        await user.page.locator('button', { hasText: 'Upload Files' }).waitFor({ state: 'visible' });
        await expect(toolsMenu(user.page)).toHaveCount(0);
    })
    test('T3 and T4: grant, use, revoke (one test)', async ({ browser }) => {
        await test.step('Grant (T3)', async () => {
            owner = await loginAndPageReturn(browser, OWUI_EMAIL, OWUI_PASSWORD);
            user = await loginAndPageReturn(browser, OWUI2_EMAIL, OWUI2_PASSWORD);

            await owner.page.goto('/workspace/tools/edit?id=qa_marker');
            await owner.page.getByRole('button', { name: 'Access', exact: true }).click();
            if (!process.env.MUTATE) await grantChatAccess(owner.page, 'User Tester');
            await user.page.reload();
            await resetToolLog();

            await selectModel(user.page, 'guard-tools');

            await sendMessage(user.page, 'STUB_TOOL');
            await expect(uiReply(user.page)).toContainText(`Tool result: ${MARKER}`);
            await expect(stopButton(user.page)).toBeHidden();
            expect(await markerRequests()).toEqual([{ offered: true, toolResults: 0 }, { offered: true, toolResults: 1 }]);
        })
        await test.step('Revoke (T4)', async () => {
            if (!process.env.MUTATE) await revokeAccess(owner.page, 'User Tester');
            await resetToolLog();
            await user.page.goto('/');
            await selectModel(user.page, 'guard-tools');

            await sendMessage(user.page, 'STUB_TOOL');
            await expect(uiReply(user.page)).toContainText('Stub reply: tool not offered.', { timeout: 10000 });
            await expect(stopButton(user.page)).toBeHidden();
            expect(await markerRequests()).toEqual([{ offered: false, toolResults: 0 }]);
        })
    })
    test(`T5: the server ignores a tool ID the user can't read`, async ({ browser }) => {
        let result;
        owner = await loginAndPageReturn(browser, OWUI_EMAIL, OWUI_PASSWORD);
        user = await loginAndPageReturn(browser, OWUI2_EMAIL, OWUI2_PASSWORD);
        await resetToolLog();
        result = await askWithToolId(owner.page);
        expect(result).toEqual({ status: 200, content: null, toolCall: 'get_qa_marker' });
        expect(await markerRequests()).toEqual([{ offered: true, toolResults: 0 }]);
        await resetToolLog();
        if (!process.env.MUTATE) result = await askWithToolId(user.page);
        else result = await askWithToolId(owner.page);
        expect(result).toEqual({ status: 200, content: 'Stub reply: tool not offered.', toolCall: null });
        expect(await markerRequests()).toEqual([{ offered: false, toolResults: 0 }]);
    })

})