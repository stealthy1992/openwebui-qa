const { test, expect } = require('@playwright/test');
const { REPLY, login, selectModel, sendMessage, fullReply } = require('./helpers/chat');

const SOCKET = /\/ws\/socket\.io\//;

test('reply completes without reload when the websocket is lost mid-stream', async ({ page }) => {
  let cut = false;
  let deltas = 0;
  let polled = false;
  let refetched = false;

  await page.routeWebSocket(SOCKET, (ws) => {
    if (cut) return ws.close(); // the websocket never comes back
    const server = ws.connectToServer();
    server.onMessage((msg) => {
      ws.send(msg);
      if (cut || !String(msg).includes('response.output_text.delta')) return;
      if (++deltas < 3) return;
      cut = true;
      ws.close();
      server.close();
    });
  });

  // MUTATE=1 also blocks the HTTP polling fallback, so the test must fail
  if (process.env.MUTATE) {
    await page.route(SOCKET, (route) => (cut ? route.abort() : route.continue()));
  }

  page.on('request', (req) => {
    if (cut && req.url().includes('transport=polling')) polled = true;
  });

  page.on('response', async (res) => {
    if (!cut || !new URL(res.url()).pathname.startsWith('/api/v1/chats/')) return;
    const body = await res.text().catch(() => '');
    if (body.includes(REPLY)) refetched = true;
  });

  await login(page);
  await selectModel(page, 'fake-stream');
  await sendMessage(page, 'hi');

  const reply = fullReply(page);
  await expect.poll(() => cut, { timeout: 30_000 }).toBe(true);
  await expect(reply).toBeHidden(); // really cut mid-reply
  await page.evaluate(() => { window.noReload = true; });

  await expect(reply).toBeVisible({ timeout: 60_000 });
  expect(polled).toBe(true); // fell back to HTTP polling
  await expect.poll(() => refetched).toBe(true); // the chat fetch carried the reply
  expect(await page.evaluate(() => window.noReload)).toBe(true); // same document
});