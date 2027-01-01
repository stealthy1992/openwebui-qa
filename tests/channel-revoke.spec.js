const { test, expect } = require('@playwright/test');
const { openChannel, postInChannel, channelMessage, channelInput, setGrants, revokeAccess } = require('./helpers/channel');

const CHANNEL = 'qa-revoke';
let original;

test.describe('channel revoke access', () => {
    let admin;
    let user;

    test.beforeEach(async ({ browser }) => {
        const { OWUI_EMAIL, OWUI_PASSWORD, OWUI2_EMAIL, OWUI2_PASSWORD } = process.env;
        admin = await openChannel(browser, OWUI_EMAIL, OWUI_PASSWORD, CHANNEL);
        user = await openChannel(browser, OWUI2_EMAIL, OWUI2_PASSWORD, CHANNEL);
    });

    test.afterEach(async () => {
        if (original) await setGrants(admin.page, original);
        original = undefined;
        await admin?.context.close();
        await user?.context.close();
    });

    test('V1: live stop', async () => {
        const before = `V1 before ${Date.now()}`;
        const after = `V1 after ${Date.now()}`;

        await postInChannel(admin.page, before);
        await expect(channelMessage(user.page, before)).toHaveCount(1);

        if (!process.env.MUTATE) original = await revokeAccess(admin.page, user.page);

        await postInChannel(admin.page, after);
        await expect(channelMessage(admin.page, after)).toHaveCount(1);
        await user.page.waitForTimeout(3000); // nothing to wait for when nothing should arrive
        await expect(channelMessage(user.page, after)).toHaveCount(0);
    });
    test('V2: reload denied', async () => {
        await expect(user.page).toHaveURL(/\/channels\//);
        if (!process.env.MUTATE) original = await revokeAccess(admin.page, user.page);
        await user.page.reload();
        await expect(user.page).toHaveURL('/');
    });

});
