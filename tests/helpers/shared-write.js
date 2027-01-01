const { randomUUID } = require('crypto');

// Saved messages of a chat, read as its owner: [{ id, role, content }], sorted by id.
async function savedMessages(ownerPage, chatId) {
  const res = await ownerPage.request.get(`/api/v1/chats/${chatId}`);
  if (!res.ok()) throw new Error(`read chat: ${res.status()}`);
  const { chat } = await res.json();
  return Object.values(chat.history.messages)
    .map(({ id, role, content }) => ({ id, role, content }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

// Hand-made follow-up to an existing chat, sent with this page's session cookie.
// parentId is the id of the reply it continues from.
async function postFollowUp(page, { chatId, parentId, content, model = 'fake-stream' }) {
  const userMessageId = randomUUID();
  const replyId = randomUUID();
  const res = await page.request.post('/api/chat/completions', {
    headers: { Origin: new URL(page.url()).origin },
    data: {
      model,
      stream: false,
      chat_id: chatId,
      id: replyId,
      parent_id: parentId,
      user_message: {
        id: userMessageId,
        parentId,
        childrenIds: [replyId],
        role: 'user',
        content,
        models: [model],
        timestamp: Math.floor(Date.now() / 1000),
      },
      messages: [{ role: 'user', content }],
    },
  });
  return { status: res.status(), body: await res.text(), userMessageId, replyId };
}

module.exports = { savedMessages, postFollowUp };
