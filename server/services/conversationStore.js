/* ==========================================================================
   MANDY Backend — In-Memory Multi-Conversation Store
   Maintains isolated message history per conversationId with bounded LRU cap.
   ========================================================================== */

const crypto = require('crypto');

const MAX_CONVERSATIONS = 200;
const MAX_MESSAGES_PER_CONVERSATION = Number(process.env.MAX_HISTORY_MESSAGES) || 40;
const CONVERSATION_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours of inactivity

const conversations = new Map();

function createId() {
  return `chat_${crypto.randomBytes(6).toString('hex')}`;
}

function pruneExpired() {
  const now = Date.now();
  for (const [id, entry] of conversations.entries()) {
    if (now - entry.updatedAt > CONVERSATION_TTL_MS) {
      conversations.delete(id);
    }
  }

  // Enforce max conversation count (oldest updated evicted first)
  while (conversations.size > MAX_CONVERSATIONS) {
    const oldestKey = conversations.keys().next().value;
    if (!oldestKey) break;
    conversations.delete(oldestKey);
  }
}

function getOrCreate(conversationId) {
  pruneExpired();
  const id = conversationId || createId();
  let entry = conversations.get(id);
  if (!entry) {
    entry = {
      id,
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  } else {
    // Refresh insertion order for simple LRU behavior
    conversations.delete(id);
    entry.updatedAt = Date.now();
  }
  conversations.set(id, entry);
  return entry;
}

function get(conversationId) {
  pruneExpired();
  return conversations.get(conversationId) || null;
}

function replaceMessages(conversationId, messages) {
  const entry = getOrCreate(conversationId);
  entry.messages = Array.isArray(messages)
    ? messages.slice(-MAX_MESSAGES_PER_CONVERSATION)
    : [];
  entry.updatedAt = Date.now();
  return entry;
}

function appendMessage(conversationId, message) {
  const entry = getOrCreate(conversationId);
  entry.messages.push({
    role: message.role === 'model' || message.role === 'assistant' ? 'model' : 'user',
    content: message.content || '',
    attachments: Array.isArray(message.attachments) ? message.attachments : [],
    timestamp: Date.now()
  });

  if (entry.messages.length > MAX_MESSAGES_PER_CONVERSATION) {
    entry.messages = entry.messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
  }

  entry.updatedAt = Date.now();
  return entry;
}

function removeLastModelMessage(conversationId) {
  const entry = get(conversationId);
  if (!entry) return null;

  while (entry.messages.length > 0 && entry.messages[entry.messages.length - 1].role === 'model') {
    entry.messages.pop();
  }

  entry.updatedAt = Date.now();
  return entry;
}

function reset(conversationId) {
  const existed = conversations.delete(conversationId);
  return existed;
}

function getStats() {
  pruneExpired();
  return {
    activeConversations: conversations.size,
    maxConversations: MAX_CONVERSATIONS
  };
}

module.exports = {
  createId,
  getOrCreate,
  get,
  replaceMessages,
  appendMessage,
  removeLastModelMessage,
  reset,
  getStats
};

