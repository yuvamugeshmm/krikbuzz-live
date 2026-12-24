const Ball = require('../models/Ball');
const { isGeminiConfigured, generateText } = require('./geminiService');

const MAX_COMMENTARY_LENGTH = 220;

const COMMENTARY_SYSTEM_INSTRUCTION = [
  'You are a concise cricket commentator.',
  'Write EXACTLY ONE short, exciting commentary sentence describing ONLY the exact ball data provided in JSON.',
  'STRICT RULES:',
  '- Do NOT invent player names, runs, wickets, extras, milestones, or events not in the ball data.',
  '- Do NOT mention "six" unless runs is 6.',
  '- Do NOT mention "four" or "boundary" unless runs is 4 or 6.',
  '- Do NOT mention "wicket", "out", or "dismissed" unless isWicket is true.',
  '- Keep it under 180 characters, plain text only, no quotes, no emojis.',
].join(' ');

let onCommentaryUpdated = null;

function setCommentaryBroadcastHandler(handler) {
  onCommentaryUpdated = typeof handler === 'function' ? handler : null;
}

/**
 * Deterministic template fallback used when Gemini is unavailable, slow, or returns invalid output.
 */
function buildTemplateCommentary(ball) {
  if (!ball) return 'A delivery is bowled.';

  const batter = ball.batter || 'The batter';
  const bowler = ball.bowler || 'The bowler';

  if (ball.isWicket) {
    const dismissal = ball.wicketType ? ` (${ball.wicketType})` : '';
    return `${batter} is dismissed${dismissal} off ${bowler}.`;
  }
  if (ball.extraType === 'wide') {
    return `An extra run from a wide delivery by ${bowler}.`;
  }
  if (ball.extraType === 'noball') {
    return ball.runs > 0
      ? `No-ball by ${bowler} and ${batter} takes ${ball.runs} run${ball.runs === 1 ? '' : 's'}.`
      : `An extra run from a no-ball by ${bowler}.`;
  }
  if (ball.extraType === 'bye') {
    return `${ball.extras} bye${ball.extras === 1 ? '' : 's'} past bat and keeper off ${bowler}.`;
  }
  if (ball.extraType === 'legbye') {
    return `${ball.extras} leg bye${ball.extras === 1 ? '' : 's'} off ${batter}'s pad.`;
  }
  if (ball.runs === 6) {
    return `A massive six! ${batter} clears the rope off ${bowler}.`;
  }
  if (ball.runs === 4) {
    return `A boundary! Four runs added by ${batter} off ${bowler}.`;
  }
  if (ball.runs === 3) {
    return `${batter} takes three runs off ${bowler}.`;
  }
  if (ball.runs === 2) {
    return `${batter} collects two runs off ${bowler}.`;
  }
  if (ball.runs === 1) {
    return `${batter} takes one run off ${bowler}.`;
  }
  return `A dot ball from ${bowler}.`;
}

/**
 * Validates that Gemini returned one clean, short, non-hallucinated commentary line.
 */
function validateCommentary(rawText, ball) {
  if (typeof rawText !== 'string') return null;

  const cleaned = rawText
    .replace(/\r?\n+/g, ' ')
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();

  if (!cleaned || cleaned.length < 6 || cleaned.length > MAX_COMMENTARY_LENGTH) {
    return null;
  }

  // Guard against obvious factual hallucinations contradicting stored ball data.
  if (!ball.isWicket && /\b(wicket|bowled out|dismissed|lbw|stumped|caught out|is out)\b/i.test(cleaned)) {
    return null;
  }
  if (ball.runs !== 6 && /\bsix\b/i.test(cleaned)) {
    return null;
  }
  if (ball.runs !== 4 && ball.runs !== 6 && /\b(boundary|four runs)\b/i.test(cleaned)) {
    return null;
  }

  return cleaned;
}

/**
 * Generates commentary asynchronously for an already-persisted & broadcast ball.
 * Never creates a new ball, never changes seq, and never blocks the simulator.
 */
async function generateCommentaryForBall(ball) {
  if (!ball || !ball.matchId || typeof ball.seq !== 'number') return null;

  // Prevent duplicate commentary generation for the same ball.
  const locked = await Ball.findOne({ matchId: ball.matchId, seq: ball.seq })
    .select('aiCommentaryDone commentary commentarySource')
    .lean();

  if (!locked || locked.aiCommentaryDone) {
    return null;
  }

  let commentaryText = null;
  let source = 'template';

  if (isGeminiConfigured()) {
    try {
      const ballFacts = {
        batter: ball.batter,
        bowler: ball.bowler,
        runs: ball.runs,
        extras: ball.extras,
        extraType: ball.extraType,
        totalRuns: ball.totalRuns,
        isLegal: ball.isLegal,
        isWicket: ball.isWicket,
        wicketType: ball.wicketType,
        over: `${ball.overNumber}.${ball.ballNumber}`,
      };

      const raw = await generateText({
        systemInstruction: COMMENTARY_SYSTEM_INSTRUCTION,
        prompt: `Ball data:\n${JSON.stringify(ballFacts)}`,
        temperature: 0.4,
        maxOutputTokens: 90,
      });

      const validated = validateCommentary(raw, ball);
      if (validated) {
        commentaryText = validated;
        source = 'gemini';
      }
    } catch {
      // Fallback handled right below.
    }
  }

  if (!commentaryText) {
    commentaryText = buildTemplateCommentary(ball);
    source = 'template';
  }

  // Atomic update ensures duplicate concurrent workers can never overwrite or double-broadcast.
  const updated = await Ball.findOneAndUpdate(
    { matchId: ball.matchId, seq: ball.seq, aiCommentaryDone: { $ne: true } },
    {
      $set: {
        commentary: commentaryText,
        commentarySource: source,
        aiCommentaryDone: true,
      },
    },
    { new: true }
  ).lean();

  if (!updated) {
    return null;
  }

  const updatePayload = {
    type: 'commentary',
    matchId: ball.matchId,
    seq: ball.seq,
    commentary: commentaryText,
    source,
  };

  if (onCommentaryUpdated) {
    onCommentaryUpdated(ball.matchId, updatePayload);
  }

  return updatePayload;
}

module.exports = {
  COMMENTARY_SYSTEM_INSTRUCTION,
  setCommentaryBroadcastHandler,
  buildTemplateCommentary,
  validateCommentary,
  generateCommentaryForBall,
};
