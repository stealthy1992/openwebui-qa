const { test, expect } = require('@playwright/test');
const { login, selectModel, sendMessage, uiReply, setProvider } = require('./helpers/chat');

const canary = (page) => page.evaluate(() => window.__xss);

// makes the fake model answer with the payload, then waits for the whole reply
async function showReply(page, request, payload) {
  const reply = `canary-start\n\n${payload}\n\ncanary-end`;
  await setProvider(request, { reply, delayMs: 100 });

  await login(page);
  await selectModel(page, 'fake-stream');
  await sendMessage(page, 'hi');

  // the last line of the reply proves the payload above it has rendered
  await expect(uiReply(page)).toContainText('canary-end', { timeout: 20_000 });
}

test.describe('unsafe markdown', () => {
  test.afterEach(async ({ request }) => {
    await setProvider(request, { reply: null, delayMs: 1500 });
  });

  test('C1 raw HTML image is shown as text and does not run', async ({ page, request }) => {
    await showReply(page, request, '<img src=x onerror="window.__xss=1">');

    // control: inject the unsafe element on purpose to prove the canary can fire
    if (process.env.MUTATE) {
      await uiReply(page).evaluate((el) =>
        el.insertAdjacentHTML('beforeend', '<img src="x" onerror="window.__xss=1">'));
      await page.waitForFunction(() => window.__xss === 1);
    }

    expect(await canary(page), 'canary fired: script ran').toBeUndefined();
    await expect(uiReply(page).locator('img[src="x"]')).toHaveCount(0);
    await expect(uiReply(page)).toContainText('onerror');
  });

  test('C2 javascript: link loses its href', async ({ page, request }) => {
    await showReply(page, request, '[click](javascript:window.__xss=1)');

    const link = uiReply(page).locator('a', { hasText: 'click' });
    await expect(link).toBeVisible();

    // control: give the link the unsafe URL back
    if (process.env.MUTATE) {
      await link.evaluate((a) => a.setAttribute('href', 'javascript:window.__xss=1'));
    }

    expect(await link.getAttribute('href'), 'link kept an href').toBeNull();
  });

  test('C3 script tag is shown as text and does not run', async ({ page, request }) => {
    await showReply(page, request, '<script>window.__xss=1</script>');

    // control: a script element created this way does run
    if (process.env.MUTATE) {
      await uiReply(page).evaluate((el) => {
        const script = document.createElement('script');
        script.textContent = 'window.__xss=1';
        el.appendChild(script);
      });
    }

    expect(await canary(page), 'canary fired: script ran').toBeUndefined();
    await expect(uiReply(page)).toContainText('<script>');
  });

  test('C4 iframe gets an empty sandbox', async ({ page, request }) => {
    await showReply(page, request, '<iframe src="/health"></iframe>');

    const frame = uiReply(page).locator('iframe[src="/health"]');
    await expect(frame).toHaveCount(1);

    // control: loosen the sandbox
    if (process.env.MUTATE) {
      await frame.evaluate((f) => f.setAttribute('sandbox', 'allow-scripts'));
    }

    await expect(frame).toHaveAttribute('sandbox', '');
  });
});

// a model reply with an html code block opens the preview panel by itself (desktop only)
const htmlBlock = (body) => ['```html', body, '```'].join('\n');
const previewFrame = (page) => page.locator('iframe[title="Content"]');
const previewOut = (page) => page.frameLocator('iframe[title="Content"]').locator('#out');

const PARENT_PROBE = `<p id="out">waiting</p>
<script>
  try { parent.__xss = 1; out.textContent = 'parent reached'; }
  catch (e) { out.textContent = 'parent blocked'; }
</script>`;

const NETWORK_PROBE = `<p id="out">ran</p>
<script>
  fetch('http://canary.invalid/ping').catch(() => {});
</script>`;

test.describe('html preview', () => {
  test.afterEach(async ({ request }) => {
    await setProvider(request, { reply: null, delayMs: 1500 });
  });

  test('P1 preview script cannot reach the parent page', async ({ page, request }) => {
    await showReply(page, request, htmlBlock(PARENT_PROBE));
    // either text proves the script ran, so this cannot pass on a dead frame
    await expect(previewOut(page)).toHaveText(/^parent (blocked|reached)$/);

    // control: make the frame same-origin and reload it
    if (process.env.MUTATE) {
      await previewFrame(page).evaluate((f) => {
        f.setAttribute('sandbox', `${f.getAttribute('sandbox')} allow-same-origin`);
        f.srcdoc = f.srcdoc;
      });
      await page.waitForFunction(() => window.__xss === 1);
    }

    expect(await canary(page), 'canary fired: frame reached the page').toBeUndefined();
    await expect(previewOut(page)).toHaveText('parent blocked');
  });

  test('P2 preview frame has the default sandbox flags', async ({ page, request }) => {
    await showReply(page, request, htmlBlock('<p id="out">hello</p>'));
    await expect(previewOut(page)).toHaveText('hello');

    // control: add a flag
    if (process.env.MUTATE) {
      await previewFrame(page).evaluate((f) =>
        f.setAttribute('sandbox', `${f.getAttribute('sandbox')} allow-popups`));
    }

    await expect(previewFrame(page)).toHaveAttribute('sandbox', 'allow-scripts allow-downloads allow-forms');
  });

});
