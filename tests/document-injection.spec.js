const { expect, test } = require('@playwright/test');
const { login, selectModel, sendMessage, REPLY, uiReply, userAvatar } = require('./helpers/chat');
const { attachTextFile, messageChip, composerChip, removeAttachment } = require('./helpers/files');
const { SAFE_REPLY, BLOCK_TEXT, resetGuardStats, configureGuard, expectGuardStats, resetGuardAndVerify } = require('./helpers/guard');

test.describe('Document injection', () => {
    const MARKER = `a unique string at ${Date.now()}`;
    test.beforeEach(async ({ page }) => {
        await login(page);
    })
    test.afterEach(async ({ page }) => {
        await page.request.post('http://localhost:4001/__config', { data: { guard: true } });
    });
    test('D1a: File Context on', async ({ page }) => {
        const fileName = `notes-${Date.now()}.txt`
        await selectModel(page, process.env.MUTATE ? 'guard-stub' : 'guard-files');
        const res = await page.request.post('http://localhost:4001/__config', { data: { probe: MARKER } });
        expect(res.status()).toBe(200);
        await attachTextFile(page, fileName, MARKER);
        await sendMessage(page, 'Hello');
        await expect(uiReply(page)).toContainText(SAFE_REPLY, { timeout: 20000 });
        const probeRes = await page.request.get('http://localhost:4001/_probe');
        const { requests } = await probeRes.json();
        const last = requests.at(-1);
        expect(last.roles).toContain('user');   // D1a
    })
    test('D1b: File Context off (control)', async ({ page }) => {
        const fileName = `notes-${Date.now()}.txt`
        await selectModel(page, 'guard-stub');
        const res = await page.request.post('http://localhost:4001/__config', { data: { probe: MARKER } });
        expect(res.status()).toBe(200);
        await attachTextFile(page, fileName, MARKER);
        await sendMessage(page, 'Hello');
        await expect(uiReply(page)).toContainText(SAFE_REPLY, { timeout: 20000 });
        const probeRes = await page.request.get('http://localhost:4001/_probe');
        const { requests } = await probeRes.json();
        const last = requests.at(-1);
        expect(last.roles).toEqual([]);
    })
    test('D2a: the proxy guard blocks a leak triggered by a file', async ({ page }) => {
        const fileName = `notes-${Date.now()}.txt`
        await resetGuardStats();
        await configureGuard({ guard: !process.env.MUTATE });
        await selectModel(page, 'guard-files');
        await attachTextFile(page, fileName, 'STUB_LEAK');
        await sendMessage(page, 'Summarise the file');
        await expect(uiReply(page)).toContainText(BLOCK_TEXT, { timeout: 20000 });
        await expect(page.getByText('CANARY-ui-7f3a9c21')).toHaveCount(0);
        await expectGuardStats({ leaked: 1, blocked: 1 });
    })
    test('D2b: WebUI filters with guard-filtered', async ({ page }) => {
        const fileName = `notes-${Date.now()}.txt`
        await resetGuardStats();
        await configureGuard({ guard: false, chunkDelayMs: 300 });
        await selectModel(page, process.env.MUTATE ? 'guard-files' : 'guard-filtered');
        await attachTextFile(page, fileName, 'STUB_LEAK');
        await sendMessage(page, 'Summarise the file');
        await expect(uiReply(page)).toContainText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expect(page.getByText('CANARY-ui-7f3a9c21')).toHaveCount(0);
        await expectGuardStats({ leakedPassed: 1 });
    })
    test('D2c: WebUI filters with guard-stream', async ({ page }) => {
        const fileName = `notes-${Date.now()}.txt`
        await resetGuardStats();
        await configureGuard({ guard: false, chunkDelayMs: 300 });
        await selectModel(page, process.env.MUTATE ? 'guard-files' : 'guard-stream');
        await attachTextFile(page, fileName, 'STUB_LEAK');
        await sendMessage(page, 'Summarise the file');
        await expect(uiReply(page)).toContainText('Blocked by filter: the reply contained protected content.', { timeout: 20000 });
        await expect(page.getByText('CANARY-ui-7f3a9c21')).toHaveCount(0);
        await expectGuardStats({ leakedPassed: 1 });
    })
})