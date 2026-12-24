const { answerMatchQuestion } = require('../services/askMatchService');

async function askMatch(req, res, next) {
  try {
    const { question } = req.body || {};
    const result = await answerMatchQuestion({
      matchId: req.params.id,
      question,
    });
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

module.exports = { askMatch };
