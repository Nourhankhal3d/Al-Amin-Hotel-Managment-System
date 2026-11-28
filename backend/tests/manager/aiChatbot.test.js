const express = require('express');
const request = require('supertest');
const {
  Staff,
  Session,
  Room,
  Reservation,
  Payment,
  CleaningTask,
  MaintenanceIssue,
  Guest,
} = require('../../src/db/models');
const ManagerAiConversation = require('../../src/modules/manager/ai/conversation.model');
const analyticsService = require('../../src/modules/manager/ai/analytics.service');
const aiRoutes = require('../../src/modules/manager/ai/ai.routes');
const { authenticate } = require('../../src/middleware/auth');
const requireRole = require('../../src/middleware/requireRole');
const { toPiastres } = require('../../src/utils/money');
const { makeToken } = require('../helpers/managerAuth');

// Create test app mounting the AI routes with real auth middleware
const testApp = express();
testApp.use(express.json());
testApp.use('/api/v1/manager/ai', authenticate, requireRole('manager', 'admin'), aiRoutes);

jest.setTimeout(60000);

describe('Manager AI-Powered Business Analytics Chatbot', () => {
  let mgrToken;
  let mgrStaff;
  let recToken;
  const mgrAuth = () => ({ Authorization: `Bearer ${mgrToken}` });
  const recAuth = () => ({ Authorization: `Bearer ${recToken}` });
  const BASE = '/api/v1/manager/ai';

  beforeEach(async () => {
    await Promise.all([
      Staff.deleteMany({}),
      Session.deleteMany({}),
      Room.deleteMany({}),
      Reservation.deleteMany({}),
      Payment.collection.deleteMany({}),
      CleaningTask.deleteMany({}),
      MaintenanceIssue.deleteMany({}),
      Guest.deleteMany({}),
      ManagerAiConversation.deleteMany({}),
    ]);

    const mgr = await makeToken('manager');
    mgrToken = mgr.token;
    mgrStaff = mgr.staff;
    recToken = (await makeToken('receptionist')).token;
  });

  describe('1. Access Control & Security', () => {
    test('GET /overview without token returns 401', async () => {
      const res = await request(testApp).get(`${BASE}/overview`);
      expect(res.status).toBe(401);
    });

    test('GET /overview with receptionist role returns 403', async () => {
      const res = await request(testApp).get(`${BASE}/overview`).set(recAuth());
      expect(res.status).toBe(403);
    });

    test('GET /overview with manager role returns 200', async () => {
      const res = await request(testApp).get(`${BASE}/overview`).set(mgrAuth());
      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();
    });
  });

  describe('2. Real-Time Overview Snapshot', () => {
    test('Calculates actual room counts, maintenance, cleaning, and revenue from DB', async () => {
      // Create rooms
      const r1 = await Room.create({
        room_number: '101',
        room_type: 'single',
        floor: 1,
        price_per_night: toPiastres(1000),
        half_day_price: toPiastres(300),
        status: 'occupied',
      });
      await Room.create({
        room_number: '102',
        room_type: 'double',
        floor: 1,
        price_per_night: toPiastres(1500),
        half_day_price: toPiastres(450),
        status: 'available',
      });
      await Room.create({
        room_number: '103',
        room_type: 'suite',
        floor: 1,
        price_per_night: toPiastres(2500),
        half_day_price: toPiastres(750),
        status: 'maintenance',
      });

      // Create guest & reservation
      const guest = await Guest.create({
        name: 'Ahmed Ali',
        name_search: 'ahmed ali',
        phone: '01012345678',
        id_number_enc: 'enc-data',
        id_number_hash: 'hash-guest-1',
        id_number_last4: '1234',
      });

      const resv = await Reservation.create({
        guest_id: guest._id,
        room_id: r1._id,
        check_in_at: new Date(),
        check_out_at: new Date(Date.now() + 86400000),
        nights: 1,
        status: 'checked_in',
        price_per_night_snapshot: toPiastres(1000),
        half_day_price_snapshot: toPiastres(300),
        total_amount: toPiastres(1000),
      });

      // Create Payment today
      await Payment.create({
        reservation_id: resv._id,
        staff_id: mgrStaff._id,
        shift_id: mgrStaff._id, // placeholder ID
        amount: toPiastres(1000),
        payment_method: 'cash',
        payment_datetime: new Date(),
        payment_type: 'payment',
      });

      // Create open maintenance and pending cleaning task
      await MaintenanceIssue.create({
        room_id: r1._id,
        problem: 'Air conditioner leaking',
        priority: 'high',
        status: 'open',
      });

      await CleaningTask.create({
        room_id: r1._id,
        priority: 'medium',
        status: 'pending',
      });

      const res = await request(testApp).get(`${BASE}/overview`).set(mgrAuth());
      expect(res.status).toBe(200);
      const snapshot = res.body.data;
      expect(snapshot.total_rooms).toBe(3);
      expect(snapshot.occupied_rooms).toBe(1);
      expect(snapshot.available_rooms).toBe(1);
      expect(snapshot.maintenance_requests).toBe(1);
      expect(snapshot.cleaning_requests).toBe(1);
      expect(snapshot.revenue_today).toBe(1000); // 1000 EGP (100000 piastres / 100)
    });

    test('Handles empty database gracefully without crashing', async () => {
      const res = await request(testApp).get(`${BASE}/overview`).set(mgrAuth());
      expect(res.status).toBe(200);
      expect(res.body.data.total_rooms).toBe(0);
      expect(res.body.data.occupied_rooms).toBe(0);
      expect(res.body.data.available_rooms).toBe(0);
      expect(res.body.data.revenue_today).toBe(0);
    });
  });

  describe('3. Deterministic Analytics Engine', () => {
    test('Period performance calculates true occupancy, ADR, and RevPAR', async () => {
      // Create 2 rooms
      const r1 = await Room.create({
        room_number: '201',
        room_type: 'single',
        floor: 2,
        price_per_night: toPiastres(800),
        half_day_price: toPiastres(250),
        status: 'available',
      });
      const r2 = await Room.create({
        room_number: '202',
        room_type: 'double',
        floor: 2,
        price_per_night: toPiastres(1200),
        half_day_price: toPiastres(350),
        status: 'available',
      });

      const guest = await Guest.create({
        name: 'Sara Nour',
        name_search: 'sara nour',
        phone: '01112345678',
        id_number_enc: 'enc-2',
        id_number_hash: 'hash-guest-2',
        id_number_last4: '5678',
      });

      const start = '2026-01-01';
      const end = '2026-01-10'; // 10 days, 2 rooms = 20 available room nights

      await Reservation.create({
        guest_id: guest._id,
        room_id: r1._id,
        check_in_at: new Date('2026-01-02T14:00:00Z'),
        check_out_at: new Date('2026-01-06T12:00:00Z'),
        nights: 4,
        status: 'checked_out',
        price_per_night_snapshot: toPiastres(800),
        half_day_price_snapshot: toPiastres(250),
        total_amount: toPiastres(3200),
      });

      const perf = await analyticsService.getPeriodPerformance(start, end);
      expect(perf.totalRooms).toBe(2);
      expect(perf.daysInPeriod).toBe(10);
      expect(perf.availableRoomNights).toBe(20);
      expect(perf.occupiedRoomNights).toBe(4);
      expect(perf.occupancyRate).toBe(20); // 4 / 20 = 20%
      expect(perf.totalRevenueEgp).toBe(3200);
      expect(perf.adr).toBe(800); // 3200 / 4
      expect(perf.revpar).toBe(160); // 3200 / 20
    });

    test('Period comparison returns deltas and trends', async () => {
      const p1Start = new Date('2026-01-01');
      const p1End = new Date('2026-01-31');
      const p2Start = new Date('2026-02-01');
      const p2End = new Date('2026-02-28');

      const comparison = await analyticsService.comparePeriods(p1Start, p1End, p2Start, p2End);
      expect(comparison).toBeDefined();
      expect(comparison.period1).toBeDefined();
      expect(comparison.period2).toBeDefined();
      expect(comparison.delta).toBeDefined();
    });

    test('Guest behavior analysis correctly identifies repeat vs unique guests', async () => {
      const g1 = await Guest.create({
        name: 'Guest One',
        name_search: 'guest one',
        phone: '01000000001',
        id_number_enc: 'enc-g1',
        id_number_hash: 'hash-g1',
        id_number_last4: '0001',
      });
      const g2 = await Guest.create({
        name: 'Guest Two',
        name_search: 'guest two',
        phone: '01000000002',
        id_number_enc: 'enc-g2',
        id_number_hash: 'hash-g2',
        id_number_last4: '0002',
      });

      const room = await Room.create({
        room_number: '301',
        room_type: 'single',
        floor: 3,
        price_per_night: toPiastres(500),
        half_day_price: toPiastres(150),
        status: 'available',
      });

      // g1 stays twice, g2 stays once
      await Reservation.create({
        guest_id: g1._id,
        room_id: room._id,
        check_in_at: new Date('2026-01-01'),
        check_out_at: new Date('2026-01-03'),
        nights: 2,
        status: 'checked_out',
        price_per_night_snapshot: toPiastres(500),
        half_day_price_snapshot: toPiastres(150),
        total_amount: toPiastres(1000),
      });

      await Reservation.create({
        guest_id: g1._id,
        room_id: room._id,
        check_in_at: new Date('2026-02-01'),
        check_out_at: new Date('2026-02-04'),
        nights: 3,
        status: 'checked_out',
        price_per_night_snapshot: toPiastres(500),
        half_day_price_snapshot: toPiastres(150),
        total_amount: toPiastres(1500),
      });

      await Reservation.create({
        guest_id: g2._id,
        room_id: room._id,
        check_in_at: new Date('2026-02-10'),
        check_out_at: new Date('2026-02-12'),
        nights: 2,
        status: 'checked_out',
        price_per_night_snapshot: toPiastres(500),
        half_day_price_snapshot: toPiastres(150),
        total_amount: toPiastres(1000),
      });

      const behavior = await analyticsService.getGuestBehaviorAnalysis();
      expect(behavior.totalUniqueGuests).toBe(2);
      expect(behavior.repeatGuests).toBe(1); // g1
      expect(behavior.repeatRate).toBe(50); // 1 / 2 = 50%
      // Verify zero PII: guest names and phones must NOT be exposed
      expect(behavior.topFrequentGuests[0].guest_reference).toBe('Frequent Guest #1');
      expect(behavior.topFrequentGuests[0].name).toBeUndefined();
      expect(behavior.topFrequentGuests[0].phone).toBeUndefined();
      expect(behavior.topFrequentGuests[0].stay_count).toBe(2);
      expect(behavior.sample_size_assessment.is_statistically_significant).toBe(false);
    });

    test('Daily, monthly, yearly, and custom-period analytics calculate correct room-nights', async () => {
      // 2 rooms in inventory
      const roomA = await Room.create({
        room_number: '401',
        room_type: 'single',
        floor: 4,
        price_per_night: toPiastres(1000),
        half_day_price: toPiastres(300),
        status: 'available',
      });
      const roomB = await Room.create({
        room_number: '402',
        room_type: 'double',
        floor: 4,
        price_per_night: toPiastres(1500),
        half_day_price: toPiastres(450),
        status: 'available',
      });

      // Daily analytics: 1 day (2026-06-15 to 2026-06-15) -> 2 available room nights
      const dailyPerf = await analyticsService.getPeriodPerformance('2026-06-15', '2026-06-15');
      expect(dailyPerf.total_rooms).toBe(2);
      expect(dailyPerf.days_in_period).toBe(1);
      expect(dailyPerf.available_room_nights).toBe(2);

      // Monthly analytics: 30 days (2026-06-01 to 2026-06-30) -> 60 available room nights
      const monthlyPerf = await analyticsService.getPeriodPerformance('2026-06-01', '2026-06-30');
      expect(monthlyPerf.days_in_period).toBe(30);
      expect(monthlyPerf.available_room_nights).toBe(60);

      // Yearly analytics: 365 days (2026-01-01 to 2026-12-31) -> 730 available room nights
      const yearlyPerf = await analyticsService.getPeriodPerformance('2026-01-01', '2026-12-31');
      expect(yearlyPerf.days_in_period).toBe(365);
      expect(yearlyPerf.available_room_nights).toBe(730);
    });

    test('Missing historical data is reported as Unavailable rather than confirmed zeros', async () => {
      // Create a reservation in November 2026
      const room = await Room.create({
        room_number: '501',
        room_type: 'single',
        floor: 5,
        price_per_night: toPiastres(500),
        half_day_price: toPiastres(150),
        status: 'available',
      });
      const guest = await Guest.create({
        name: 'Synthetic Guest',
        name_search: 'synthetic guest',
        phone: '01099999999',
        id_number_enc: 'enc-syn',
        id_number_hash: 'hash-syn',
        id_number_last4: '9999',
      });
      await Reservation.create({
        guest_id: guest._id,
        room_id: room._id,
        check_in_at: new Date('2026-11-20'),
        check_out_at: new Date('2026-11-22'),
        nights: 2,
        status: 'checked_out',
        price_per_night_snapshot: toPiastres(500),
        half_day_price_snapshot: toPiastres(150),
        total_amount: toPiastres(1000),
      });

      // Query a period prior to earliest system record (e.g. 2025-01-01 to 2025-01-31)
      const missingPerf = await analyticsService.getPeriodPerformance('2025-01-01', '2025-01-31');
      expect(missingPerf.is_missing_historical_data).toBe(true);
      expect(missingPerf.occupancy_rate_pct).toBeNull();
      expect(missingPerf.occupancy_display).toContain('Unavailable');
      expect(missingPerf.total_revenue_egp).toBeNull();
      expect(missingPerf.revenue_display).toContain('Unavailable');

      // Compare missing period with active period
      const comp = await analyticsService.comparePeriods('2025-01-01', '2025-01-31', '2026-11-01', '2026-11-30');
      expect(comp.comparison.comparison_reliability).toBe('unreliable_due_to_missing_data');
      expect(comp.comparison.trend).toBe('unavailable_due_to_missing_data');
    });

    test('Language detection accurately distinguishes Arabic and English queries', () => {
      const { detectLanguage } = require('../../src/modules/manager/ai/ai.service');
      expect(detectLanguage('ما هي نسبة الإشغال اليوم وما توصياتك؟')).toBe('ar');
      expect(detectLanguage('What is the current room occupancy rate?')).toBe('en');
      expect(detectLanguage('What is RevPAR? نسبة الإشغال؟')).toBe('ar'); // mixed with Arabic -> Arabic
      expect(detectLanguage('ADR and RevPAR breakdown for November')).toBe('en');
    });
  });

  describe('4. Conversation Management API', () => {
    test('POST /conversations creates a new conversation', async () => {
      const res = await request(testApp).post(`${BASE}/conversations`).set(mgrAuth());
      expect(res.status).toBe(201);
      expect(res.body.data.conversation_id).toBeDefined();
      expect(res.body.data.messages).toEqual([]);
    });

    test('GET /conversations lists conversations for the authenticated manager', async () => {
      // Create conversation with a message
      const conv = await ManagerAiConversation.create({
        manager_id: mgrStaff._id,
        title: 'تحليل الإشغال',
        messages: [{ role: 'USER', content: 'ما هو الإشغال؟' }],
      });

      const res = await request(testApp).get(`${BASE}/conversations`).set(mgrAuth());
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].conversation_id).toBe(conv._id.toString());
      expect(res.body.data[0].title).toBe('تحليل الإشغال');
    });

    test('GET /conversations/:id returns conversation detail', async () => {
      const conv = await ManagerAiConversation.create({
        manager_id: mgrStaff._id,
        title: 'تقرير مالي',
        messages: [
          { role: 'USER', content: 'كم الإيراد اليوم؟' },
          { role: 'ASSISTANT', content: 'الإيراد اليوم هو 0 ج.م.' },
        ],
      });

      const res = await request(testApp).get(`${BASE}/conversations/${conv._id}`).set(mgrAuth());
      expect(res.status).toBe(200);
      expect(res.body.data.conversation_id).toBe(conv._id.toString());
      expect(res.body.data.messages.length).toBe(2);
    });

    test('GET /conversations/:id returns 404 for non-existent or other manager conversation', async () => {
      const otherMgr = await makeToken('manager');
      const otherConv = await ManagerAiConversation.create({
        manager_id: otherMgr.staff._id,
        title: 'محادثة خاصة',
        messages: [],
      });

      const res = await request(testApp).get(`${BASE}/conversations/${otherConv._id}`).set(mgrAuth());
      expect(res.status).toBe(404);
    });
  });

  describe('5. Messaging & AI Interaction', () => {
    test('POST /conversations/:id/messages rejects empty or invalid content with 400', async () => {
      const conv = await ManagerAiConversation.create({
        manager_id: mgrStaff._id,
        title: 'محادثة',
        messages: [],
      });

      const resEmpty = await request(testApp)
        .post(`${BASE}/conversations/${conv._id}/messages`)
        .set(mgrAuth())
        .send({ content: '   ' });
      expect(resEmpty.status).toBe(400);

      const resLong = await request(testApp)
        .post(`${BASE}/conversations/${conv._id}/messages`)
        .set(mgrAuth())
        .send({ content: 'A'.repeat(501) });
      expect(resLong.status).toBe(400);
    });

    test('POST /conversations/:id/messages processes query, generates grounded response, and saves atomically', async () => {
      const conv = await ManagerAiConversation.create({
        manager_id: mgrStaff._id,
        title: 'محادثة جديدة',
        messages: [],
      });

      const res = await request(testApp)
        .post(`${BASE}/conversations/${conv._id}/messages`)
        .set(mgrAuth())
        .send({ content: 'ما هو ملخص حالة الفندق والعمليات اليوم؟' });

      expect(res.status).toBe(201);
      expect(res.body.data.messages.length).toBe(2);
      expect(res.body.data.messages[0].role).toBe('USER');
      expect(res.body.data.messages[0].content).toBe('ما هو ملخص حالة الفندق والعمليات اليوم؟');
      expect(res.body.data.messages[1].role).toBe('ASSISTANT');
      expect(res.body.data.messages[1].content).toBeTruthy();

      // Verify persisted in database
      const updated = await ManagerAiConversation.findById(conv._id);
      expect(updated.messages.length).toBe(2);
      expect(updated.title).toBe('ما هو ملخص حالة الفندق والعمليات اليوم؟');
    });
  });
});
