const { login } = require('./chat');

async function openChannel(browser, email, password, name) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, email, password);
  await page.getByRole('button', { name: 'User menu' }).waitFor();
  const id = await page.evaluate(async (channelName) => {
    const res = await fetch('/api/v1/channels/'); // cookie is sent automatically
    if (!res.ok) throw new Error(`Channel list failed: ${res.status}`);
    return (await res.json()).find((c) => c.name === channelName)?.id;
  }, name);
  if (!id) throw new Error(`Channel not visible to ${email}: ${name}`);
  await page.goto(`/channels/${id}`);
  return { context, page };
}

async function setGrants(adminPage, grants) {
  await adminPage.evaluate(async (access_grants) => {
    const id = location.pathname.split('/').pop();
    const res = await fetch(`/api/v1/channels/${id}/access/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_grants }),
    });
    if (!res.ok) throw new Error(`Access update failed: ${res.status}`);
  }, grants);
}

async function revokeAccess(adminPage, userPage) {
  const userId = await userPage.evaluate(async () => (await (await fetch('/api/v1/auths/')).json()).id);
  const original = await adminPage.evaluate(async () => {
    const id = location.pathname.split('/').pop();
    return (await (await fetch(`/api/v1/channels/${id}`)).json()).access_grants;
  });
  const remaining = original.filter((g) => g.principal_id !== userId);
  if (remaining.length === original.length) throw new Error('User has no grant to revoke');
  await setGrants(adminPage, remaining);
  return original; // pass to setGrants() to restore
}

function channelInput(page) {
  return page.locator('[data-composer-id^="channel-input-"][data-composer-id$="-main"] [contenteditable]');
}

async function postInChannel(page, text) {
  await channelInput(page).fill(text);
  await channelInput(page).press('Enter');
}

function channelMessage(page, text) {
  return page.locator('[role="log"] [role="listitem"]').filter({ hasText: text });
}

module.exports = { openChannel, channelInput, postInChannel, channelMessage, revokeAccess, setGrants };