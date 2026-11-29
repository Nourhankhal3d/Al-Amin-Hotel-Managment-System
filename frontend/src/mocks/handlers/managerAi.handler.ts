import { http, HttpResponse, delay, passthrough } from 'msw';

// Mock for the manager's AI pages: smart recommendations and the AI assistant (chat).
// Not in the API contract yet: same names as the proposal in features/manager-ai-*/types.
// The real server reads the hotel's numbers and asks the AI; here the answers are written in advance
// from one demo snapshot, so the cards, the recommendations and the chat all tell the same story.
const API = '/api/v1/manager/ai';

type Lang = 'ar' | 'en';
type Text = Record<Lang, string>;
const langOf = (request: Request): Lang => (new URL(request.url).searchParams.get('lang') === 'en' ? 'en' : 'ar');

// (SNAPSHOT removed as assistant endpoints now passthrough to live backend)

function errorResponse(code: string, message: string, status: number, field?: string) {
  return HttpResponse.json({ error: { code, message, ...(field ? { details: { field } } : {}) } }, { status });
}

// ---------------- Recommendations ----------------
type Category = 'HOUSEKEEPING' | 'MAINTENANCE' | 'FRONT_DESK' | 'FINANCE' | 'GUEST_SATISFACTION' | 'ROOM_MANAGEMENT';
type Priority = 'HIGH' | 'MEDIUM' | 'LOW';
type Review = 'NEW' | 'REVIEWED' | 'LATER';

interface Seed {
  category: Category;
  priority: Priority;
  title: Text;
  summary: Text;
  reason: Text;
  benefit: Text;
  stats: Text[];
  actions: Text[];
}

interface MockRecommendation extends Seed {
  id: string;
  review_status: Review;
  manager_notes: string | null;
  generated_at: string;
}

const SEEDS: Seed[] = [
  {
    category: 'HOUSEKEEPING',
    priority: 'HIGH',
    title: { ar: 'زيادة عدد موظفي التنظيف في الوردية المسائية', en: 'Add housekeepers to the evening shift' },
    summary: { ar: 'إعادة توزيع فريق النظافة خلال ساعات المغادرة المسائية.', en: 'Move part of the cleaning team to the evening check-out hours.' },
    reason: { ar: 'ارتفاع عدد الغرف المنتظرة للتنظيف.', en: 'More rooms are waiting to be cleaned.' },
    benefit: { ar: 'تقليل وقت تجهيز الغرف بنسبة متوقعة ٢٥٪.', en: 'Rooms ready about 25% faster.' },
    stats: [
      { ar: '٣ غرف بانتظار التنظيف · متوسط الانتظار ٤٢ دقيقة', en: '3 rooms waiting for cleaning · 42 min average wait' },
      { ar: '٦٠٪ من المغادرات اليوم بين ٤ و٧ مساءً', en: '60% of today’s check-outs are between 4 and 7 PM' },
    ],
    actions: [
      { ar: 'مراجعة توزيع الموارد الحالي.', en: 'Review how the team is spread across shifts.' },
      { ar: 'تحديد مسؤول للتنفيذ.', en: 'Name a person in charge.' },
      { ar: 'متابعة المؤشر خلال الوردية القادمة.', en: 'Follow the numbers during the next shift.' },
    ],
  },
  {
    category: 'MAINTENANCE',
    priority: 'HIGH',
    title: { ar: 'إجراء صيانة وقائية للتكييف في الطابق الثاني', en: 'Preventive air-conditioning check on the 2nd floor' },
    summary: { ar: 'جدولة فحص وقائي لوحدات التكييف قبل ذروة الإشغال.', en: 'Schedule a check of the AC units before peak occupancy.' },
    reason: { ar: 'تكرار بلاغات الأعطال.', en: 'The same faults keep being reported.' },
    benefit: { ar: 'خفض الأعطال المفاجئة وتحسين رضا النزلاء.', en: 'Fewer sudden breakdowns and happier guests.' },
    stats: [
      { ar: '٤ بلاغات تكييف في الطابق الثاني خلال ٣٠ يومًا', en: '4 AC reports on the 2nd floor in 30 days' },
      { ar: '٢ شكوى من التكييف في استبيانات النزلاء', en: '2 guest-survey complaints about the AC' },
    ],
    actions: [
      { ar: 'فحص وحدات الغرف ٢٠١ إلى ٢١٢.', en: 'Check the units in rooms 201 to 212.' },
      { ar: 'تحديد فني مسؤول وموعد للفحص.', en: 'Assign a technician and a date.' },
      { ar: 'متابعة البلاغات بعد أسبوعين.', en: 'Review the reports again in two weeks.' },
    ],
  },
  {
    category: 'FRONT_DESK',
    priority: 'MEDIUM',
    title: { ar: 'زيادة عدد موظفي الاستقبال خلال فترة الذروة', en: 'More front-desk staff at peak hours' },
    summary: { ar: 'تعزيز مكتب الاستقبال بين الساعة الثانية والخامسة مساءً.', en: 'Add a receptionist between 2 and 5 PM.' },
    reason: { ar: 'ارتفاع ضغط تسجيل الوصول.', en: 'Check-in pressure is rising.' },
    benefit: { ar: 'تقليل متوسط انتظار النزيل عند الوصول.', en: 'Shorter waiting time at check-in.' },
    stats: [
      { ar: '٨ وصولات متوقعة · متوسط الانتظار ٩ دقائق', en: '8 expected arrivals · 9 min average wait' },
    ],
    actions: [
      { ar: 'مراجعة جدول ورديات الاستقبال.', en: 'Review the front-desk shift plan.' },
      { ar: 'إضافة موظف في فترة الذروة.', en: 'Add one receptionist at peak time.' },
    ],
  },
  {
    category: 'GUEST_SATISFACTION',
    priority: 'LOW',
    title: { ar: 'تقديم عروض خاصة للنزلاء المتكررين', en: 'Special offers for returning guests' },
    summary: { ar: 'إعداد مزايا بسيطة للحجوزات المتكررة في الزيارة القادمة.', en: 'Prepare small perks for guests who book again.' },
    reason: { ar: 'زيادة معدل العودة.', en: 'More guests are coming back.' },
    benefit: { ar: 'رفع ولاء النزلاء والحجوزات المباشرة.', en: 'More loyal guests and more direct bookings.' },
    stats: [
      { ar: '١٨ نزيلًا متكررًا · متوسط رضا ٤٫٨', en: '18 returning guests · 4.8 average satisfaction' },
    ],
    actions: [
      { ar: 'تحديد ميزة بسيطة (إفطار مجاني أو تسجيل خروج متأخر).', en: 'Pick a simple perk (free breakfast or late check-out).' },
      { ar: 'إبلاغ الاستقبال بالعرض.', en: 'Tell the front desk about the offer.' },
    ],
  },
  {
    category: 'FINANCE',
    priority: 'MEDIUM',
    title: { ar: 'مراجعة أسعار الغرف خلال موسم الذروة', en: 'Review room prices for the peak season' },
    summary: { ar: 'مراجعة الأسعار اليومية وفق الإشغال المتوقع.', en: 'Adjust daily prices to the expected occupancy.' },
    reason: { ar: 'ارتفاع نسبة الإشغال.', en: 'Occupancy is high.' },
    benefit: { ar: 'تحسين العائد اليومي مع الحفاظ على التنافسية.', en: 'Better daily revenue while staying competitive.' },
    stats: [
      { ar: 'الإشغال ٨٢٪ · الإيرادات أعلى من أمس بنسبة ٨٪', en: '82% occupancy · revenue 8% above yesterday' },
    ],
    actions: [
      { ar: 'مقارنة الأسعار بالفنادق القريبة.', en: 'Compare prices with nearby hotels.' },
      { ar: 'تعديل سعر الغرف المزدوجة في عطلة نهاية الأسبوع.', en: 'Update the weekend price of double rooms.' },
    ],
  },
];

let nextId = 1;
const newId = () => `6719b4a1f2e8c90014ef${String(7000 + nextId++)}`;
const generate = (): MockRecommendation[] => SEEDS.map((seed) => ({
  ...seed,
  id: newId(),
  review_status: 'NEW',
  manager_notes: null,
  generated_at: new Date().toISOString(),
}));
let recommendations = generate();

function toApi(item: MockRecommendation, lang: Lang) {
  return {
    recommendation_id: item.id,
    category: item.category,
    priority: item.priority,
    title: item.title[lang],
    summary: item.summary[lang],
    reason: item.reason[lang],
    expected_benefit: item.benefit[lang],
    supporting_stats: item.stats.map((stat) => stat[lang]),
    suggested_actions: item.actions.map((action) => action[lang]),
    review_status: item.review_status,
    manager_notes: item.manager_notes,
    generated_at: item.generated_at,
  };
}

const listResponse = (lang: Lang) => HttpResponse.json({
  data: recommendations.map((item) => toApi(item, lang)),
  meta: { generated_at: recommendations[0]?.generated_at ?? null },
});

// ---------------- Assistant mock data removed; requests now passthrough to live backend ----------------

export const managerAiHandlers = [
  // ---- Recommendations ----
  http.get(`${API}/recommendations`, ({ request }) => listResponse(langOf(request))),

  http.post(`${API}/recommendations/refresh`, async ({ request }) => {
    await delay(900);
    // A new run keeps the manager's notes on recommendations that are still there
    const notes = new Map(recommendations.map((item) => [item.title.en, item]));
    recommendations = generate().map((item) => {
      const before = notes.get(item.title.en);
      return before ? { ...item, review_status: before.review_status, manager_notes: before.manager_notes } : item;
    });
    return listResponse(langOf(request));
  }),

  http.patch(`${API}/recommendations/:id`, async ({ params, request }) => {
    const found = recommendations.find((item) => item.id === params.id);
    if (!found) return errorResponse('NOT_FOUND', 'Recommendation not found', 404);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.review_status !== 'REVIEWED' && body.review_status !== 'LATER') {
      return errorResponse('VALIDATION_ERROR', 'review_status must be REVIEWED or LATER', 400, 'review_status');
    }
    const notes = typeof body.manager_notes === 'string' ? body.manager_notes.trim() : '';
    if (notes.length > 500) return errorResponse('VALIDATION_ERROR', 'manager_notes is too long', 400, 'manager_notes');
    found.review_status = body.review_status;
    found.manager_notes = notes || null;
    return HttpResponse.json({ data: toApi(found, langOf(request)) });
  }),

  // ---- Assistant (Forwarded to live backend) ----
  http.get(`${API}/overview`, () => passthrough()),
  http.get(`${API}/conversations`, () => passthrough()),
  http.get(`${API}/conversations/:id`, () => passthrough()),
  http.post(`${API}/conversations`, () => passthrough()),
  http.post(`${API}/conversations/:id/messages`, () => passthrough()),
];
