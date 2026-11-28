// Manager AI Assistant Controller
const aiService = require('./ai.service');

async function getOverview(req, res, next) {
  try {
    const data = await aiService.getOverview();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function listConversations(req, res, next) {
  try {
    const managerId = req.staff._id;
    const data = await aiService.listConversations(managerId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function createConversation(req, res, next) {
  try {
    const managerId = req.staff._id;
    const lang = req.query.lang || 'ar';
    const data = await aiService.createConversation(managerId, lang);
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
}

async function getConversation(req, res, next) {
  try {
    const managerId = req.staff._id;
    const { id } = req.params;
    const data = await aiService.getConversationById(id, managerId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

async function postMessage(req, res, next) {
  try {
    const managerId = req.staff._id;
    const { id } = req.params;
    const { content } = req.body || {};
    const lang = req.query.lang || 'ar';

    const data = await aiService.postMessage({
      conversationId: id,
      managerId,
      content,
      lang,
    });

    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOverview,
  listConversations,
  createConversation,
  getConversation,
  postMessage,
};
