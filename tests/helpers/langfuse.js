const crypto = require('crypto');
const { expect } = require('@playwright/test');

const HOST = process.env.LANGFUSE_HOST || 'http://localhost:3300';

async function request(path, options = {}) {
  const { LANGFUSE_PUBLIC_KEY: pk, LANGFUSE_SECRET_KEY: sk } = process.env;
  if (!pk || !sk) throw new Error('Set LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY');
  const res = await fetch(HOST + path, {
    ...options,
    headers: {
      Authorization: `Basic ${Buffer.from(`${pk}:${sk}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Langfuse ${path.split('?')[0]} -> HTTP ${res.status}`);
  return res.json();
}

// Same id the filter builds with Langfuse.create_trace_id(seed=chat_id)
function traceIdFor(chatId) {
  return crypto.createHash('sha256').update(chatId).digest('hex').slice(0, 32);
}

// chat-reply generations of one chat, oldest first
async function getReplies(chatId) {
  const { data } = await request(`/api/public/v2/observations?traceId=${traceIdFor(chatId)}&fields=core,basic,io`);
  return data
    .filter((o) => o.name === 'chat-reply')
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

// The SDK sends in batches, so poll until the expected number has arrived
async function waitForReplies(chatId, count) {
  let replies = [];
  await expect.poll(async () => (replies = await getReplies(chatId)).length, { timeout: 30_000 }).toBe(count);
  return replies;
}

async function addScore(chatId, name, value) {
  return request('/api/public/scores', {
    method: 'POST',
    body: JSON.stringify({ traceId: traceIdFor(chatId), name, value }),
  });
}

module.exports = { traceIdFor, getReplies, waitForReplies, addScore };