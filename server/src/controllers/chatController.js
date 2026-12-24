const { sendChatMessage, getChatMessages } = require('../services/chatService');

async function listChatMessages(req, res, next) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const messages = await getChatMessages(req.params.id, limit);
    return res.status(200).json({ messages });
  } catch (error) {
    return next(error);
  }
}

async function postChatMessage(req, res, next) {
  try {
    const { text } = req.body || {};
    const message = await sendChatMessage({
      matchId: req.params.id,
      user: req.user,
      text,
    });
    return res.status(201).json({ message });
  } catch (error) {
    return next(error);
  }
}

module.exports = { listChatMessages, postChatMessage };
