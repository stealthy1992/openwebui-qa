const { test, expect } = require('@playwright/test');
const { openChannel, postInChannel, channelMessage, channelInput } = require('./helpers/channel');

const CHANNEL = process.env.MUTATE ? 'qa-room' : 'qa-readonly';

test.describe('channel read-only', () => {
    let admin;
    let user;

    test.beforeEach(async ({ browser }) => {
        const { OWUI_EMAIL, OWUI_PASSWORD, OWUI2_EMAIL, OWUI2_PASSWORD } = process.env;
        admin = await openChannel(browser, OWUI_EMAIL, OWUI_PASSWORD, CHANNEL);
        user = await openChannel(browser, OWUI2_EMAIL, OWUI2_PASSWORD, CHANNEL);
    });

    test.afterEach(async () => {
        await admin?.context.close();
        await user?.context.close();
    });

    async function expectDelivery(sender, receiver, text) {
        await postInChannel(sender.page, text);
        await expect(channelMessage(receiver.page, text)).toHaveCount(1);
    }

    test('R1: user can read', async () => {
        await expectDelivery(admin, user, `R1 admin ${Date.now()}`);
    })
    test('R2: composer locked', async () => {
        // await channelInput(user.page);
        await expect(channelInput(user.page)).toHaveAttribute('contenteditable', 'false');
    })
    test('R3: server refuses', async () => {
        const marker = `R3 admin marker ${Date.now()}`;
        const text = `Hello from the test ${Date.now()}`;
        const status = await user.page.evaluate(async (content) => {
            const id = location.pathname.split('/').pop();
            const res = await fetch(`/api/v1/channels/${id}/messages/post`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content }),
            });
            return res.status;
        }, text);
        expect(status).toBe(403);
        await postInChannel(admin.page, marker);
        
        await expect(channelMessage(admin.page, marker)).toHaveCount(1);
        await expect(channelMessage(admin.page, text)).toHaveCount(0);
    })
});
