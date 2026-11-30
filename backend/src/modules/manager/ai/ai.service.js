// Manager AI Assistant Orchestrator Service
// Analyzes intent, extracts verified analytics from database, invokes Gemini, and persists conversations.

const crypto = require('crypto');
const { DateTime } = require('luxon');
const ManagerAiConversation = require('./conversation.model');
const analytics = require('./analytics.service');
const { generateConsultantResponse } = require('./gemini.service');
const { ZONE, cairoDate } = require('../../../utils/time');
const { E } = require('../../../utils/errors');

/**
 * Automatically detects the language of a user message.
 * If Arabic characters are present, returns 'ar'; if Latin characters are present, returns 'en'; defaults to 'ar'.
 */
function detectLanguage(text) {
  if (!text || typeof text !== 'string') return 'ar';
  const arabicRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  if (arabicRegex.test(text)) return 'ar';
  const latinRegex = /[a-zA-Z]/;
  if (latinRegex.test(text)) return 'en';
  return 'ar';
}

/**
 * Maps query text to targeted analytics data and topic using actual Cairo current date and timezone.
 */
async function resolveQuestionContext(question, conversationHistory = []) {
  let q = (question || '').toLowerCase();

  // If question is a short follow-up, incorporate the last user turn from history to preserve context
  if (Array.isArray(conversationHistory) && conversationHistory.length > 0) {
    const lastUserTurn = [...conversationHistory].reverse().find((m) => m.role === 'USER');
    if (lastUserTurn?.content) {
      q += ' ' + String(lastUserTurn.content).toLowerCase();
    }
  }

  const cairoNow = DateTime.now().setZone(ZONE);
  const currentYear = cairoNow.year;

  // 1. Check for explicit historical months mentioned by the user
  const hasJan = q.includes('january') || q.includes('يناير');
  const hasFeb = q.includes('february') || q.includes('فبراير');
  const hasOct = q.includes('october') || q.includes('أكتوبر') || q.includes('اكتوبر');
  const hasNov = q.includes('november') || q.includes('نوفمبر');
  const hasDec = q.includes('december') || q.includes('ديسمبر');

  if (hasJan && hasFeb) {
    const periodA = { start: `${currentYear}-01-01`, end: `${currentYear}-01-31` };
    const periodB = { start: `${currentYear}-02-01`, end: `${currentYear}-02-28` };
    const comparisonData = await analytics.comparePeriods(periodA, periodB);
    return {
      type: 'comparison',
      topic: `Monthly Performance Comparison (January ${currentYear} vs February ${currentYear}) [Cairo Time: ${cairoNow.toFormat('yyyy-MM-dd')}]`,
      data: comparisonData,
    };
  }

  // 2. Relative date queries using actual current date in Cairo timezone
  const isMonthComparison = q.includes('last month') || q.includes('الشهر الماضي') || q.includes('الشهر السابق');
  const isWeekComparison = q.includes('last week') || q.includes('الأسبوع الماضي') || q.includes('الاسبوع الماضي');
  const isGenericComparison = q.includes('compare') || q.includes('مقارنة') ||
                              q.includes('improving') || q.includes('declining') ||
                              q.includes('تراجع') || q.includes('تحسن') || q.includes('تطور الأداء');

  if (isMonthComparison) {
    const prevMonth = cairoNow.minus({ months: 1 });
    const periodA = { start: prevMonth.startOf('month').toFormat('yyyy-MM-dd'), end: prevMonth.endOf('month').toFormat('yyyy-MM-dd') };
    const periodB = { start: cairoNow.startOf('month').toFormat('yyyy-MM-dd'), end: cairoNow.toFormat('yyyy-MM-dd') };
    const comparisonData = await analytics.comparePeriods(periodA, periodB);
    return {
      type: 'comparison',
      topic: `Month-over-Month Comparison (${prevMonth.toFormat('MMMM yyyy')} vs ${cairoNow.toFormat('MMMM yyyy')} to-date) [Current Cairo Date: ${cairoNow.toFormat('yyyy-MM-dd')}]`,
      data: comparisonData,
    };
  }

  if (isWeekComparison) {
    const lastWeek = cairoNow.minus({ weeks: 1 });
    const periodA = { start: lastWeek.startOf('week').toFormat('yyyy-MM-dd'), end: lastWeek.endOf('week').toFormat('yyyy-MM-dd') };
    const periodB = { start: cairoNow.startOf('week').toFormat('yyyy-MM-dd'), end: cairoNow.toFormat('yyyy-MM-dd') };
    const comparisonData = await analytics.comparePeriods(periodA, periodB);
    return {
      type: 'comparison',
      topic: `Week-over-Week Comparison [Current Cairo Date: ${cairoNow.toFormat('yyyy-MM-dd')}]`,
      data: comparisonData,
    };
  }

  if (isGenericComparison) {
    // Relative 30-day window comparison based on today in Cairo
    const periodA = { start: cairoNow.minus({ days: 60 }).toFormat('yyyy-MM-dd'), end: cairoNow.minus({ days: 31 }).toFormat('yyyy-MM-dd') };
    const periodB = { start: cairoNow.minus({ days: 30 }).toFormat('yyyy-MM-dd'), end: cairoNow.toFormat('yyyy-MM-dd') };
    const comparisonData = await analytics.comparePeriods(periodA, periodB);
    return {
      type: 'comparison',
      topic: `Recent 30-Day Period vs Previous 30-Day Period [Current Cairo Date: ${cairoNow.toFormat('yyyy-MM-dd')}]`,
      data: comparisonData,
    };
  }

  // 3. Guest Behavior & Customer Analysis
  const isGuestTopic = q.includes('guest') || q.includes('نزيل') || q.includes('نزلاء') ||
                       q.includes('returning') || q.includes('repeat') || q.includes('متكرر') ||
                       q.includes('retention') || q.includes('احتفاظ') || q.includes('stay duration') ||
                       q.includes('مدة الإقامة') || q.includes('زيارة') || q.includes('ولاء');

  if (isGuestTopic) {
    const guestData = await analytics.getGuestBehaviorAnalysis();
    // Strictly anonymized metrics: Zero PII, no guest names, phones, or identifiers transmitted
    const anonymizedGuests = {
      total_unique_guests: guestData.total_unique_guests,
      repeat_guests_count: guestData.repeat_guests_count,
      single_visit_guests_count: guestData.single_visit_guests_count,
      repeat_guest_rate_pct: guestData.repeat_guest_rate_pct,
      average_stay_duration_nights: guestData.average_stay_duration_nights,
      sample_size_assessment: guestData.sample_size_assessment,
      most_frequent_guests: (guestData.most_frequent_guests || []).map((g, idx) => ({
        guest_reference: `Frequent Guest #${idx + 1}`,
        visits_count: g.visits_count,
        total_nights: g.total_nights,
        total_spent_egp: g.total_spent_egp,
      })),
    };
    return {
      type: 'guests',
      topic: `Guest Behavior & Customer Retention Analysis [Current Cairo Date: ${cairoNow.toFormat('yyyy-MM-dd')}]`,
      data: anonymizedGuests,
    };
  }

  // 4. Strengths & Weaknesses
  const isStrengthsWeaknesses = q.includes('strength') || q.includes('weakness') ||
                               q.includes('نقاط القوة') || q.includes('نقاط الضعف') ||
                               q.includes('مشاكل') || q.includes('problems') || q.includes('bottleneck') ||
                               q.includes('تحديات');

  if (isStrengthsWeaknesses) {
    const swData = await analytics.getStrengthsAndWeaknesses();
    return {
      type: 'strengths_weaknesses',
      topic: `Hotel Strengths and Weaknesses Evaluation [Current Cairo Date: ${cairoNow.toFormat('yyyy-MM-dd')}]`,
      data: swData,
    };
  }

  // 5. Business Recommendations
  const isRecommendations = q.includes('recommend') || q.includes('توصيات') || q.includes('مقترحات') ||
                           q.includes('marketing') || q.includes('تسويق') || q.includes('actions') ||
                           q.includes('تحسين الأداء') || q.includes('خطط') || q.includes('حلول');

  if (isRecommendations) {
    const recData = await analytics.getBusinessRecommendations();
    return {
      type: 'recommendations',
      topic: `Strategic Hotel Management Recommendations [Current Cairo Date: ${cairoNow.toFormat('yyyy-MM-dd')}]`,
      data: recData,
    };
  }

  // 6. Default Overview & Operational Snapshot
  const overview = await analytics.getOverviewSnapshot();
  const inventory = await analytics.getRoomInventoryDetails();
  const operational = await analytics.getOperationalHealth();

  return {
    type: 'overview',
    topic: `Current Hotel Operational Snapshot [Cairo Time: ${cairoNow.toFormat('yyyy-MM-dd HH:mm')}]`,
    data: overview,
    inventory,
    operational,
  };
}

/**
 * Format conversation document to API contract shape
 */
function formatConversation(doc) {
  if (!doc) return null;
  const messages = Array.isArray(doc.messages) ? doc.messages : [];
  return {
    conversation_id: String(doc._id),
    title: doc.title || 'محادثة إدارية',
    question_count: messages.filter((m) => m.role === 'USER').length,
    updated_at: doc.updated_at ? doc.updated_at.toISOString() : new Date().toISOString(),
    messages: messages.map((m) => ({
      message_id: m.message_id || String(m._id || crypto.randomUUID()),
      role: m.role,
      content: m.content,
      created_at: m.created_at ? m.created_at.toISOString() : new Date().toISOString(),
    })),
  };
}

/**
 * 1. GET /api/v1/manager/ai/overview
 */
async function getOverview() {
  return analytics.getOverviewSnapshot();
}

/**
 * 2. GET /api/v1/manager/ai/conversations
 * Excludes empty conversations; sorted newest first.
 */
async function listConversations(managerId) {
  const docs = await ManagerAiConversation.find({
    manager_id: managerId,
    'messages.0': { $exists: true }, // Exclude empty conversations
  })
    .sort({ updated_at: -1 })
    .lean();

  return docs.map((doc) => {
    const messages = doc.messages || [];
    return {
      conversation_id: String(doc._id),
      title: doc.title || 'محادثة إدارية',
      question_count: messages.filter((m) => m.role === 'USER').length,
      updated_at: doc.updated_at ? doc.updated_at.toISOString() : new Date().toISOString(),
    };
  });
}

/**
 * 3. POST /api/v1/manager/ai/conversations
 * Creates a new empty conversation for the manager.
 */
async function createConversation(managerId, lang = 'ar') {
  const defaultTitle = lang === 'en' ? 'New conversation' : 'محادثة جديدة';
  const created = await ManagerAiConversation.create({
    manager_id: managerId,
    title: defaultTitle,
    messages: [],
    updated_at: new Date(),
  });

  return formatConversation(created);
}

/**
 * 4. GET /api/v1/manager/ai/conversations/:id
 * Privacy enforced: ensures conversation belongs to managerId.
 */
async function getConversationById(conversationId, managerId) {
  const conv = await ManagerAiConversation.findOne({
    _id: conversationId,
    manager_id: managerId,
  }).lean();

  if (!conv) {
    throw E.notFound('Conversation not found');
  }

  return formatConversation(conv);
}

/**
 * 5. POST /api/v1/manager/ai/conversations/:id/messages
 * Validates, queries verified analytics, invokes Gemini, saves atomically, returns conversation.
 */
async function postMessage({ conversationId, managerId, content, lang = 'ar' }) {
  try {
    console.log('[AI Service] postMessage called with:', { conversationId, managerId, contentLength: content?.length });

    const cleanContent = (content || '').trim();
    if (!cleanContent || cleanContent.length > 500) {
      throw E.badRequest('Question content must be between 1 and 500 characters', 'VALIDATION_ERROR');
    }

    let conv;
    if (conversationId === 'new') {
      console.log('[AI Service] Creating new conversation');
      // Direct initialization
      const title = cleanContent.length > 40 ? cleanContent.slice(0, 40) + '...' : cleanContent;
      conv = await ManagerAiConversation.create({
        manager_id: managerId,
        title,
        messages: [],
        updated_at: new Date(),
      });
    } else {
      console.log('[AI Service] Finding existing conversation');
      conv = await ManagerAiConversation.findOne({
        _id: conversationId,
        manager_id: managerId,
      });

      if (!conv) {
        throw E.notFound('Conversation not found');
      }
    }

    // 1. Detect language automatically from user question
    console.log('[AI Service] Detecting language');
    const messageLang = detectLanguage(cleanContent);

    // 2. Retrieve verified deterministic database analytics based on question intent and history context
    console.log('[AI Service] Resolving question context');
    const contextData = await resolveQuestionContext(cleanContent, conv.messages || []);
    console.log('[AI Service] Context data type:', contextData.type);

    // 3. Invoke Gemini (or grounded deterministic generator if API key not set)
    console.log('[AI Service] Calling Gemini API');
    const assistantReply = await generateConsultantResponse({
      contextData,
      conversationHistory: conv.messages || [],
      currentQuestion: cleanContent,
      lang: messageLang,
    });
    console.log('[AI Service] Got Gemini response, length:', assistantReply?.length);

  // 4. Atomically save user message and assistant answer
  const userMsgId = crypto.randomUUID();
  const assistantMsgId = crypto.randomUUID();
  const now = new Date();

  const userMsg = {
    message_id: userMsgId,
    role: 'USER',
    content: cleanContent,
    created_at: now,
  };

  const assistantMsg = {
    message_id: assistantMsgId,
    role: 'ASSISTANT',
    content: assistantReply,
    created_at: new Date(now.getTime() + 1000), // Slightly later timestamp
  };

  conv.messages.push(userMsg);
  conv.messages.push(assistantMsg);

  // Set title from first question if it was the default title
  if (conv.messages.length === 2 && (!conv.title || conv.title === 'محادثة جديدة' || conv.title === 'New conversation')) {
    conv.title = cleanContent.length > 40 ? cleanContent.slice(0, 40) + '...' : cleanContent;
  }

  console.log('[AI Service] Saving conversation');
  conv.updated_at = now;
  await conv.save();

  console.log('[AI Service] Formatting response');
  return formatConversation(conv);
  } catch (error) {
    console.error('[AI Service] ERROR in postMessage:', error.message);
    console.error('[AI Service] Error stack:', error.stack);
    throw error;
  }
}

module.exports = {
  detectLanguage,
  resolveQuestionContext,
  formatConversation,
  getOverview,
  listConversations,
  createConversation,
  getConversationById,
  postMessage,
};
