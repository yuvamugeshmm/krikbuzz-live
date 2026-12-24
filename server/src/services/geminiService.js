const config = require('../config/env');

let cachedClient = null;
let cachedApiKey = null;

class GeminiError extends Error {
  constructor(message, code = 'AI_ERROR') {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
  }
}

function sanitizeLogMessage(message) {
  const raw = String(message || 'Gemini request failed');
  return raw
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/key=[^\s&]+/gi, 'key=[REDACTED]');
}

function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY || config.geminiApiKey);
}

function getGeminiModel() {
  return process.env.GEMINI_MODEL || config.geminiModel || 'gemini-3.5-flash-lite';
}

function getGeminiTimeoutMs() {
  const fromEnv = Number(process.env.GEMINI_TIMEOUT_MS);
  if (Number.isFinite(fromEnv) && fromEnv > 0) return fromEnv;
  return config.geminiTimeoutMs || 8000;
}

async function getClient() {
  const apiKey = process.env.GEMINI_API_KEY || config.geminiApiKey;
  if (!apiKey) {
    throw new GeminiError('Gemini API key is not configured.', 'AI_NOT_CONFIGURED');
  }

  if (cachedClient && cachedApiKey === apiKey) {
    return cachedClient;
  }

  // Dynamic import supports both ESM and CommonJS builds of @google/genai.
  const sdk = await import('@google/genai');
  const GoogleGenAI = sdk.GoogleGenAI || sdk.default?.GoogleGenAI;
  if (!GoogleGenAI) {
    throw new GeminiError('GoogleGenAI SDK could not be loaded.', 'AI_ERROR');
  }

  cachedClient = new GoogleGenAI({ apiKey });
  cachedApiKey = apiKey;
  return cachedClient;
}

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new GeminiError(`Gemini request timed out after ${timeoutMs}ms.`, 'AI_TIMEOUT'));
    }, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

function classifyError(error) {
  if (error instanceof GeminiError) return error;
  const msg = sanitizeLogMessage(error?.message);
  if (/timeout|timed out|abort/i.test(msg)) {
    return new GeminiError(msg, 'AI_TIMEOUT');
  }
  if (/429|quota|rate limit|resource_exhausted/i.test(msg)) {
    return new GeminiError('Gemini API quota exceeded.', 'AI_QUOTA_EXCEEDED');
  }
  return new GeminiError(msg, 'AI_ERROR');
}

/**
 * Sends a prompt to Gemini with timeout, safe error classification, and zero secret logging.
 */
async function generateText({
  systemInstruction,
  prompt,
  temperature = 0.2,
  maxOutputTokens = 256,
  responseMimeType = null,
  timeoutMs = null,
}) {
  const effectiveTimeout = timeoutMs || getGeminiTimeoutMs();

  try {
    const ai = await getClient();
    const requestConfig = {
      temperature,
      maxOutputTokens,
    };

    if (systemInstruction) {
      requestConfig.systemInstruction = systemInstruction;
    }
    if (responseMimeType) {
      requestConfig.responseMimeType = responseMimeType;
    }

    const response = await withTimeout(
      ai.models.generateContent({
        model: getGeminiModel(),
        contents: prompt,
        config: requestConfig,
      }),
      effectiveTimeout
    );

    const text = typeof response?.text === 'string' ? response.text.trim() : '';
    if (!text) {
      throw new GeminiError('Gemini returned an empty response.', 'AI_INVALID_RESPONSE');
    }

    return text;
  } catch (error) {
    const classified = classifyError(error);
    console.warn(`[Gemini] ${classified.code}: ${sanitizeLogMessage(classified.message)}`);
    throw classified;
  }
}

/**
 * Parses a JSON object returned by Gemini (strips optional markdown code fences).
 */
function parseJsonResponse(rawText) {
  if (typeof rawText !== 'string') return null;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

module.exports = {
  GeminiError,
  isGeminiConfigured,
  getGeminiModel,
  getGeminiTimeoutMs,
  generateText,
  parseJsonResponse,
  sanitizeLogMessage,
};
