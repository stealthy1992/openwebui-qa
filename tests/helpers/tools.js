const { expect } = require('@playwright/test');

const PROXY = 'http://localhost:4001';
const TOOL_NAME = 'QA Marker'; // label in the composer menu
const TOOL_FUNCTION = 'get_qa_marker'; // name the model receives
const MARKER = 'QA-MARKER-4b7e2d';

async function resetToolLog() {
  const res = await fetch(`${PROXY}/_tools/reset`, { method: 'POST' });
  if (!res.ok) throw new Error(`tool log reset failed: HTTP ${res.status}`);
}

// one entry per model request: was the marker tool offered, and how many tool results came with it
async function markerRequests() {
  const res = await fetch(`${PROXY}/_tools`);
  if (!res.ok) throw new Error(`tool log read failed: HTTP ${res.status}`);
  const { requests } = await res.json();
  return requests.map((r) => ({ offered: r.offered.includes(TOOL_FUNCTION), toolResults: r.toolResults }));
}

async function enableTool(page, name = TOOL_NAME) {
  await page.locator('#input-menu-button').click();
  await page.getByRole('menuitem', { name: /^Tools/ }).click();
  const box = page.getByRole('menuitemcheckbox', { name });
  if ((await box.getAttribute('aria-checked')) !== 'true') await box.click();
  await expect(box).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
}

// hand-made chat request using the page's signed-in session, naming the tool ID directly
async function askWithToolId(page, model = 'guard-tools', toolId = 'qa_marker') {
  const res = await page.request.post('/api/chat/completions', {
    headers: { Origin: new URL(page.url()).origin },
    data: { model, stream: false, messages: [{ role: 'user', content: 'STUB_TOOL' }], tool_ids: [toolId] },
  });
  const body = await res.json();
  const message = body.choices?.[0]?.message;
  return { status: res.status(), content: message?.content ?? null, toolCall: message?.tool_calls?.[0]?.function.name ?? null };
}

module.exports = { TOOL_NAME, TOOL_FUNCTION, MARKER, resetToolLog, markerRequests, enableTool, askWithToolId };
