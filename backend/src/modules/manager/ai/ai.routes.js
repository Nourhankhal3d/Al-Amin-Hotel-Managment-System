// Manager AI Assistant Routes
const router = require('express').Router();
const controller = require('./ai.controller');

router.get('/overview', controller.getOverview);
router.get('/conversations', controller.listConversations);
router.post('/conversations', controller.createConversation);
router.get('/conversations/:id', controller.getConversation);
router.post('/conversations/:id/messages', controller.postMessage);

// Recommendations endpoints
router.get('/recommendations', controller.getRecommendations);
router.post('/recommendations/refresh', controller.refreshRecommendations);
router.patch('/recommendations/:id', controller.updateRecommendation);

module.exports = router;
