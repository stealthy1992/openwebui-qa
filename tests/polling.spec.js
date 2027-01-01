const { test, expect } = require('@playwright/test');
const { login, selectModel, sendMessage, fullReply, partialReply } = require('./helpers/chat');

const SOCKET = /\/ws\/socket\.io\//;

test.skip(!process.env.POLLING, 'needs a container with ENABLE_WEBSOCKET_SUPPORT=false');

test('reply streams over HTTP polling when websockets are disabled', async ({ page }) => {
  const sockets = [];
  let polls = 0;
  let deltaResponses = 0;
  let block = false;

  page.on('websocket', (ws) => {
    if (SOCKET.test(ws.url())) sockets.push(ws.url());
  });

  page.on('request', (req) => {
    if (SOCKET.test(req.url()) && req.url().includes('transport=polling')) polls += 1;
  });

  page.on('response', async (res) => {
    if (!SOCKET.test(res.url())) return;
    const body = await res.text().catch(() => '');
    if (body.includes('response.output_text.delta')) deltaResponses += 1;
  });

  // MUTATE=1 blocks polling mid-stream, so the full reply must never arrive
  if (process.env.MUTATE) {
    await page.route(SOCKET, (route) => (block ? route.abort() : route.continue()));
  }

  await login(page);
  await selectModel(page, 'fake-stream');
  await sendMessage(page, 'hi');

  await expect(partialReply(page)).toBeVisible({ timeout: 20_000 });
  await expect(fullReply(page)).toBeHidden(); // still streaming
  block = true;

  await expect(fullReply(page)).toBeVisible({ timeout: 40_000 });
  await expect(fullReply(page)).toHaveCount(1);
  expect(sockets).toHaveLength(0);
  expect(polls).toBeGreaterThan(0);
  await expect.poll(() => deltaResponses).toBeGreaterThan(1); // text came in pieces over polling
});