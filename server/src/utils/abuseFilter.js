// Basic configurable word-boundary abuse filter for Day 3.
// Note: This is NOT an AI moderation system — it checks against a configurable blocklist.

const DEFAULT_PROHIBITED_WORDS = [
  'abuse',
  'asshole',
  'bastard',
  'bitch',
  'bullshit',
  'crap',
  'damn',
  'dick',
  'dumbass',
  'fuck',
  'fucker',
  'fucking',
  'idiot',
  'moron',
  'shit',
  'slut',
  'stupid',
  'whore',
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getBlockedWords() {
  const fromEnv = (process.env.CHAT_BLOCKED_WORDS || '')
    .split(',')
    .map((word) => word.trim().toLowerCase())
    .filter(Boolean);

  return Array.from(new Set([...DEFAULT_PROHIBITED_WORDS, ...fromEnv]));
}

/**
 * Checks whether a chat message contains a prohibited word.
 * Uses word boundaries (\b) to avoid simple substring false positives (e.g. "class", "classic").
 */
function checkAbuse(text, customWordList = null) {
  if (typeof text !== 'string' || !text.trim()) {
    return { isBlocked: false, matchedWord: null };
  }

  const words = Array.isArray(customWordList) && customWordList.length > 0
    ? customWordList.map((w) => w.trim().toLowerCase()).filter(Boolean)
    : getBlockedWords();

  for (const word of words) {
    const pattern = new RegExp(`\\b${escapeRegex(word)}\\b`, 'i');
    if (pattern.test(text)) {
      return { isBlocked: true, matchedWord: word };
    }
  }

  return { isBlocked: false, matchedWord: null };
}

module.exports = { DEFAULT_PROHIBITED_WORDS, getBlockedWords, checkAbuse };
