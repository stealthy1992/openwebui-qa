const { test, expect } = require('@playwright/test');
const { openChannel, postInChannel, channelMessage } = require('./helpers/channel');

const CHANNEL = 'qa-room';

test.describe('channel live delivery', () => {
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
    // MUTATE=1: nothing is sent, so the receiver assertion must fail
    if (!process.env.MUTATE) await postInChannel(sender.page, text);
    await expect(channelMessage(receiver.page, text)).toHaveCount(1);
  }

  test('C1: admin message reaches the user without reload', async () => {
    await expectDelivery(admin, user, `C1 admin ${Date.now()}`);
  });

  test('C2: user message reaches the admin without reload', async () => {
    await expectDelivery(user, admin, `C2 user ${Date.now()}`);
  });
});
