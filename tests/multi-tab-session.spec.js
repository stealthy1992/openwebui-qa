const { test, expect } = require('@playwright/test');
const { login, chatInput, userAvatar, signoutButton } = require('./helpers/chat');

test('multi-tab sign out behavior', async ({ page, context }) => {
    await login(page);
    await chatInput(page).waitFor({ state: 'visible' });
    const tab2 = await context.newPage();
    await tab2.goto('/');
    await chatInput(tab2).waitFor({ state: 'visible' });
    await userAvatar(page).click();
    await signoutButton(page).waitFor({ state: 'visible' });
    await signoutButton(page).click();
    await expect(page).toHaveURL(/\/auth/);
    await expect(tab2).toHaveURL(/\/auth/);
    await expect(chatInput(tab2)).toBeHidden();
})