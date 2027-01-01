const { expect } = require('@playwright/test');
const sessions = new Map(); // email -> cookies, kept for the life of the worker

const responses = (page) => page.locator('#response-content-container');

const REPLY = 'This is a deterministic streamed reply from the fake provider for testing';

function stopButton(page) {
  return page.locator('button[aria-label="Stop"]');
}

async function revokeAccess(page, user) {
  await page.locator(`button[aria-label="Remove ${user}"]`).waitFor({ state: 'visible' });
  const saved = accessSaved(page);
  await page.locator(`button[aria-label="Remove ${user}"]`).click();
  await saved;
  await page.getByText('No access grants. Private to you.').waitFor({ state: 'visible' });
}

async function setProvider(request, config) {
  const response = await request.post('http://localhost:4000/__config', { data: config });
  expect(response.ok()).toBe(true);
}

async function closeDialog(page) {
  await page.locator('button[aria-label="Close"]').click();
  await page.getByRole('dialog', { name: 'Share Chat' }).waitFor({ state: 'hidden' });
}

async function grantChatAccess(page, user) {
  await page.locator('button', { hasText: ' Add Access' }).click();
  await page.getByRole('dialog', { name: 'Add Access' }).waitFor({ state: 'visible' });
  await page.getByText(`${user}`).waitFor({ state: 'visible' });
  await page.getByText(`${user}`).click();
  // await page.getByRole('button', { name: user }).waitFor({ state: 'visible' });
  await page.locator('button[aria-pressed="true"]', { hasText: user }).waitFor({ state: 'visible' });
  const saved = accessSaved(page);
  await page.locator('button[type="submit"]', { hasText: 'Add' }).click();
  // await page.pause();
  await saved;
}

// mode: 'continue' (Allow replies) or { label: 'Clone only' }
async function setSharingMode(page, mode) {
  const saved = accessSaved(page);
  await page.getByRole('combobox', { name: 'Sharing mode' }).selectOption(mode);
  await saved;
}

async function shareChat(page) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  // clear old contents so we don't read a previous copy
  await page.evaluate(() => navigator.clipboard.writeText(''));

  const chatId = page.url().split('/c/')[1];
  if (!await page.locator('button[aria-label="Close Sidebar"]').isVisible()) {
    await page.getByRole('button', { name: 'Open Sidebar' }).click();
  }

  // const chatList = await page.locator('#sidebar-chats-content');
  // await chatList.waitFor({ state: 'visible' });
  const targetChat = page.locator(`[data-sidebar-chat-id="${chatId}"]`);
  await targetChat.locator('#sidebar-chat-item-menu').click();
  // await targetChat.locator('button[role="menuitem"]', { hasText: 'Share' }).waitFor({ state: 'visible' });
  await page.getByRole('menuitem', { name: 'Share' }).waitFor({ state: 'visible' });
  await page.getByRole('menuitem', { name: 'Share' }).click();
  await page.getByRole('dialog', { name: 'Share Chat' }).waitFor({ state: 'visible' });
  await page.locator('#copy-and-share-chat-button').click();
  let copied = '';
  await expect
    .poll(async () => {
      copied = await page.evaluate(() => navigator.clipboard.readText());
      return copied;
    })
    .not.toBe('');

  return copied;
}

async function loginAndPageReturn(browser, email, password) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, email, password);
  return { context, page };
}

function toolsMenu(page) {
  return page.getByRole('menuitem', { name: /^Tools/ });
}

async function login(page, email = process.env.OWUI_EMAIL, password = process.env.OWUI_PASSWORD) {
  const userMenu = page.getByRole('button', { name: 'User menu' });
  const signIn = page.getByRole('button', { name: 'Sign in' });
  const saved = sessions.get(email);

  if (saved) await page.context().addCookies(saved);
  await page.goto(saved ? '/' : '/auth');
  await expect(userMenu.or(signIn)).toBeVisible();

  if (await signIn.isVisible()) {
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill(password);
    await signIn.click();
    await expect(userMenu, 'sign-in failed (rate limit or credentials)').toBeVisible();
    sessions.set(email, await page.context().cookies());
  }
}

async function selectModel(page, model) {
  await page.getByRole('button', { name: /^Selected model:/ }).click();
  await page.getByRole('option', { name: `Select ${model} model` }).click();
}
async function sendAnotherMessage(page, text) {
  const input = page.getByRole('textbox', { name: 'Send a Message' });
  await input.fill(text);
  await input.press('Enter');
}

async function sendMessage(page, text) {
  const input = page.getByRole('textbox', { name: 'How can I help you today?' });
  await input.fill(text);
  await input.press('Enter');
}

function fullReply(page) {
  return page.getByText(REPLY, { exact: true });
}

function uiReplies(page) {
  return page.locator('#response-content-container');
}
function uiReply(page) {
  return page.locator('#response-content-container').last();
}

function partialReply(page) {
  return page.locator('#response-content-container').getByText(/^This is a/);
}

function accessSaved(page) {
  return page.waitForResponse((r) => r.url().includes('/access/update') && r.ok());
}

function chatInput(page) {
  return page.getByRole('textbox', { name: 'How can I help you today?' });
}

function userAvatar(page) {
  return page.getByRole('button', { name: 'User menu' });
}

function signoutButton(page) {
  return page.locator('button', { hasText: 'Sign Out' });
}

module.exports = { setSharingMode, toolsMenu, setProvider, accessSaved, uiReplies, revokeAccess, closeDialog, grantChatAccess, shareChat, loginAndPageReturn, sendAnotherMessage, uiReply, REPLY, login, selectModel, sendMessage, fullReply, partialReply, stopButton, chatInput, userAvatar, signoutButton, responses };