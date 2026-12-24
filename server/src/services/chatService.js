const Match = require('../models/Match');
const ChatMessage = require('../models/ChatMessage');
const AppError = require('../utils/AppError');
const { moderateChatMessage } = require('./moderationService');
const { createRollingRateLimiter } = require('../utils/rateLimiter');

const MAX_CHAT_LENGTH = 300;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10000;

const chatRateLimiter = createRollingRateLimiter({
  maxRequests: RATE_LIMIT_MAX,
  windowMs: RATE_LIMIT_WINDOW_MS,
});

let onChatPersisted = null;

function setChatBroadcastHandler(handler) {
  onChatPersisted = typeof handler === 'function' ? handler : null;
}

function formatChatMessage(doc) {
  return {
    id: String(doc._id || doc.id),
    matchId: doc.matchId,
    userId: String(doc.userId),
    name: doc.userName,
    text: doc.text,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
  };
}

async function sendChatMessage({ matchId, user, text }) {
  const matchExists = await Match.exists({ matchId });
  if (!matchExists) {
    throw new AppError(`Match "${matchId}" not found.`, 404);
  }

  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (!cleanText) {
    throw new AppError('Chat message cannot be empty.', 400);
  }
  if (cleanText.length > MAX_CHAT_LENGTH) {
    throw new AppError(
      `Chat message must be at most ${MAX_CHAT_LENGTH} characters long.`,
      400
    );
  }

  // Check rolling rate limit BEFORE recording (rejected messages are never counted).
  const limitStatus = chatRateLimiter.checkLimit(user.id);
  if (!limitStatus.allowed) {
    throw new AppError('Too many messages. Please wait before sending again.', 429);
  }

  // AI chat moderation with hard word-filter fallback (HTTP 422, never stored/broadcast/counted).
  const moderation = await moderateChatMessage(cleanText);
  if (!moderation.allowed) {
    throw new AppError('Your message contains prohibited language.', 422);
  }

  const saved = await ChatMessage.create({
    matchId,
    userId: user.id,
    userName: user.name,
    text: cleanText,
  });

  // Only count accepted messages toward the user's rolling 10-second rate limit.
  chatRateLimiter.recordSuccess(user.id);

  const formatted = formatChatMessage(saved);

  // Broadcast ONLY after successful MongoDB storage.
  if (onChatPersisted) {
    onChatPersisted(matchId, formatted);
  }

  return formatted;
}

async function getChatMessages(matchId, limit = 50) {
  const matchExists = await Match.exists({ matchId });
  if (!matchExists) {
    throw new AppError(`Match "${matchId}" not found.`, 404);
  }

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const messagesDesc = await ChatMessage.find({ matchId })
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  return messagesDesc.reverse().map(formatChatMessage);
}

function resetChatRateLimits() {
  chatRateLimiter.reset();
}

module.exports = {
  MAX_CHAT_LENGTH,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
  setChatBroadcastHandler,
  sendChatMessage,
  getChatMessages,
  resetChatRateLimits,
  formatChatMessage,
};
