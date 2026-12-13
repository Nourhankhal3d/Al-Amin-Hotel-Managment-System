import { http, HttpResponse } from 'msw';
import { guestSurveysHandlers } from './guestSurveys.handler';
import type { RoomStatus } from '../../types/common.types';
import { addDays } from '../../features/rooms/utils/walkInDates';

// شكل الغرفة كما يرجعه الـ API (معرّف هنا عشان الـ mocks ماتعتمدش على types الـ features)
interface Room {
  room_id: number;
  room_number: string;
  floor: number;
  /** 'VIP' or 'Normal'; null for a storage room */
  room_type: string | null;
  /** Guests the room takes (2, 3, 4); null when not decided yet (renovation) or for storage */
  capacity: number | null;
  status: RoomStatus;
  description: string;
  price_per_night: number;
  half_day_price: number;
  current_guest_name: string | null;
  view: 'nile' | 'garden' | 'city' | null;
  updated_at: string;
}
import type {
  CleaningTask,
  MaintenanceIssue,
  Payment,
} from '../../features/shift-handover/types/shift-handover.types';

const API = '/api/v1';

export const mockHandlers = {
  dashboard: '/dashboard',
  rooms: '/rooms',
  housekeeping: '/cleaning-tasks',
  maintenance: '/maintenance-issues',
  payments: '/payments',
  shiftHandover: '/shifts/current/handover',
  shiftSummary: '/shifts/current/summary',
  shiftReport: '/shifts/:shift_id/report',
} as const;

const now = '2026-10-09T08:00:00+03:00';

const mockShift = {
  shift_id: 41,
  staff_id: 1,
  shift_date: '2026-10-09',
  shift_type: 'morning',
  start_time: '07:00',
  end_time: '16:00',
  status: 'active' as 'active' | 'handed_over',
  handed_over_at: null as string | null,
  shift_notes: null as string | null,
};

// The hotel's 36 rooms as agreed with the Product Owner:
// [number, type, capacity, status, price per night (EGP)]
// - under_renovation: 108 110 208 210 308 310 (VIP, capacity not decided yet)
// - storage: 102 103 111 202 (not guest rooms: no type, no capacity)
const ROOM_ROWS: Array<[string, 'VIP' | 'Normal' | null, number | null, RoomStatus, number]> = [
  ['101', 'VIP', 3, 'available', 700], ['102', null, null, 'storage', 0], ['103', null, null, 'storage', 0],
  ['104', 'Normal', 3, 'occupied', 300], ['105', 'Normal', 2, 'available', 250], ['106', 'Normal', 3, 'available', 300],
  ['107', 'Normal', 2, 'reserved', 250], ['108', 'VIP', null, 'under_renovation', 700], ['109', 'Normal', 2, 'available', 500],
  ['110', 'VIP', null, 'under_renovation', 700], ['111', null, null, 'storage', 0], ['112', 'VIP', 2, 'available', 600],
  ['201', 'VIP', 3, 'occupied', 700], ['202', null, null, 'storage', 0], ['203', 'Normal', 3, 'available', 300],
  ['204', 'Normal', 3, 'available', 300], ['205', 'Normal', 2, 'available', 250], ['206', 'Normal', 3, 'occupied', 300],
  ['207', 'Normal', 2, 'cleaning', 250], ['208', 'VIP', null, 'under_renovation', 700], ['209', 'Normal', 2, 'available', 500],
  ['210', 'VIP', null, 'under_renovation', 700], ['211', 'Normal', 4, 'available', 450], ['212', 'VIP', 2, 'reserved', 600],
  ['301', 'VIP', 3, 'available', 700], ['302', 'Normal', 4, 'available', 450], ['303', 'Normal', 3, 'available', 300],
  ['304', 'Normal', 3, 'occupied', 300], ['305', 'Normal', 2, 'maintenance', 250], ['306', 'Normal', 3, 'available', 300],
  ['307', 'Normal', 2, 'available', 250], ['308', 'VIP', null, 'under_renovation', 700], ['309', 'Normal', 2, 'available', 500],
  ['310', 'VIP', null, 'under_renovation', 700], ['311', 'Normal', 4, 'cleaning', 450], ['312', 'VIP', 2, 'available', 600],
];

const GUESTS: Record<string, string> = { '104': 'محمود حسن', '201': 'سارة أحمد', '206': 'كريم عادل', '304': 'ليلى منصور' };

const rooms: Room[] = ROOM_ROWS.map(([number, type, capacity, status, price]) => ({
  room_id: Number(number),
  room_number: number,
  floor: Number(number[0]),
  room_type: type,
  capacity,
  status,
  description: status === 'storage' ? 'Storage room' : status === 'under_renovation' ? 'Under renovation' : '',
  price_per_night: price,
  half_day_price: price / 2,
  current_guest_name: GUESTS[number] ?? null,
  view: status === 'storage' ? null : 'nile',
  updated_at: now,
}));

const cleaningTasks: CleaningTask[] = [
  {
    task_id: '1',
    room_id: '207',
    priority: 'medium',
    status: 'pending',
    notes: 'Clean room after checkout',
    cleaner_name: 'Demo Cleaner',
    assigned_date: now,
    finished_date: null,
    shift_id: '41',
    assigned_by_staff_id: '1',
  },
];

const maintenanceTechnicians = [
  { staff_id: 'technician-1', name: 'سمير' },
  { staff_id: 'technician-2', name: 'محمود' },
];

const maintenanceIssues: MaintenanceIssue[] = [
  {
    issue_id: '1',
    room_id: '305',
    problem: 'Air conditioning inspection',
    priority: 'medium',
    status: 'open',
    notes: null,
    created_date: now,
    resolved_date: null,
    shift_id: '41',
    staff_id: '1',
    technician_id: 'technician-1',
    technician_name: 'سمير',
  },
];

const payments: Payment[] = [
  {
    payment_id: '900',
    reservation_id: '55',
    staff_id: '1',
    shift_id: '41',
    amount: 1500,
    payment_method: 'cash',
    notes: 'Demo payment',
    payment_datetime: now,
    payment_verified: false,
    reversal_of_payment_id: null,
  },
];

let shiftNotes: string | null = null;

function paginate<T>(items: T[], request: Request) {
  const url = new URL(request.url);
  const page = Math.max(
    1,
    Number(url.searchParams.get('page')) || 1,
  );
  const limit = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get('limit')) || 20),
  );
  const start = (page - 1) * limit;

  return {
    data: items.slice(start, start + limit),
    meta: {
      page,
      limit,
      total: items.length,
    },
  };
}

function errorResponse(
  code: string,
  message: string,
  status: number,
  extra: Record<string, unknown> = {},
) {
  return HttpResponse.json(
    { error: { code, message, ...extra } },
    { status },
  );
}

const DEBT_RESERVATION_ID = '55';

function paymentTotals(list: Payment[] = payments) {
  const cash = list
    .filter((p) => p.payment_method === 'cash')
    .reduce((sum, p) => sum + p.amount, 0);

  const instapay = list
    .filter((p) => p.payment_method === 'instapay')
    .reduce((sum, p) => sum + p.amount, 0);

  const vodafoneCash = list
    .filter((p) => p.payment_method === 'vodafone_cash')
    .reduce((sum, p) => sum + p.amount, 0);

  return {
    cash,
    instapay,
    vodafone_cash: vodafoneCash,
    total: cash + instapay + vodafoneCash,
  };
}

function roomsByStatus() {
  const counts: Record<Room['status'], number> = {
    available: 0,
    reserved: 0,
    occupied: 0,
    cleaning: 0,
    maintenance: 0,
    under_renovation: 0,
    storage: 0,
  };
  rooms.forEach((room) => {
    counts[room.status] += 1;
  });
  return counts;
}

// ================= mocks الكتابة وحالة read_only =================
// لتفعيل read_only: اعملي ملف .env.local فيه VITE_MOCK_READ_ONLY=true وأعيدي تشغيل npm run dev
const READ_ONLY = import.meta.env.VITE_MOCK_READ_ONLY === 'true';

let nextId = 1000;
const newId = () => nextId++;

const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const PAYMENT_METHODS = ['cash', 'instapay', 'vodafone_cash'];

function isPaymentMethod(value: string | undefined): value is Payment['payment_method'] {
  return value !== undefined && PAYMENT_METHODS.includes(value);
}

// الحجز التجريبي رقم 55: إجماليه 4500 (السيرفر هو اللي بيحسب الإجمالي، مش العميل)
const RESERVATION_TOTALS: Record<string, number> = { '55': 4500 };

const mockGuests: Record<string, { guest_id: string; name: string; phone: string; id_number: string }> = {
  '7': { guest_id: '7', name: 'محمود حسن', phone: '+201001234567', id_number: '**********4567' },
};
const mockGuestIdNumbers: Record<string, string> = { '7': 'DEMO1234567' };

const mockReservations = [
  {
    reservation_id: '55',
    guest_id: '7',
    room_id: '104',
    check_in: '2026-10-08T12:00:00+03:00',
    check_out: '2026-10-23T12:00:00+03:00',
    reservation_date: '2026-10-08T11:00:00+03:00',
    status: 'checked_in',
    half_day_extensions: 0,
    early_arrival: false,
    check_in_staff_id: '1',
    check_in_shift_id: '41',
    check_out_staff_id: null as string | null,
    check_out_shift_id: null as string | null,
  },
];

function toReservationDto(r: (typeof mockReservations)[number]) {
  const totals = reservationTotals(r.reservation_id) ?? {
    total_amount: 0,
    paid_amount: 0,
    remaining_amount: 0,
  };
  return { ...r, ...totals };
}

function reservationTotals(reservationId: string) {
  const total = RESERVATION_TOTALS[reservationId];
  if (total === undefined) return null;
  const paid = payments
    .filter((p) => p.reservation_id === reservationId)
    .reduce((sum, p) => sum + p.amount, 0);
  return {
    total_amount: total,
    paid_amount: Math.round(paid * 100) / 100,
    remaining_amount: Math.round((total - paid) * 100) / 100,
  };
}

function findRoomByParam(roomParam: string | number | undefined) {
  if (roomParam === undefined || roomParam === null || String(roomParam).trim() === '') {
    return undefined;
  }
  const value = String(roomParam);
  return rooms.find((r) => String(r.room_id) === value || r.room_number === value);
}

function recomputeMockRoomStatus(room: Room, note: string) {
  if (['occupied', 'under_renovation', 'storage'].includes(room.status)) return;
  const roomId = String(room.room_id);
  const openMaintenance = maintenanceIssues.some(
    (issue) => issue.room_id === roomId && issue.status !== 'resolved',
  );
  const pendingCleaning = cleaningTasks.some(
    (task) => task.room_id === roomId && task.status === 'pending',
  );
  const target: Room['status'] = openMaintenance
    ? 'maintenance'
    : pendingCleaning
      ? 'cleaning'
      : 'available';
  if (target === room.status) return;

  room.status = target;
  room.updated_at = now;
  roomHistory.push({
    history_id: newId(),
    room_id: room.room_id,
    status: target,
    notes: note,
    changed_at: now,
    shift_id: mockShift.shift_id,
  });
}

// أي كتابة: 403 في جلسة القراءة فقط، و409 بعد التسليم
function guardWrite() {
  if (READ_ONLY) {
    return errorResponse(
      'FORBIDDEN',
      'This session is read-only until your shift starts.',
      403,
    );
  }
  if (mockShift.status === 'handed_over') {
    return errorResponse(
      'SHIFT_CLOSED',
      'This shift was already handed over.',
      409,
    );
  }
  return null;
}

const ROOM_TRANSITIONS: Record<string, string[]> = {
  available: ['cleaning', 'maintenance'],
  reserved: [],
  occupied: [],
  cleaning: ['available', 'maintenance'],
  maintenance: ['available', 'cleaning'],
  // Out of service: only the manager / backend changes them
  under_renovation: [],
  storage: [],
};

const roomHistory: Array<{
  history_id: number;
  room_id: number;
  status: string;
  notes: string | null;
  changed_at: string;
  shift_id: number;
}> = [];

const idempotencyStore = new Map<
  string,
  { bodyText: string; status: number; payload: Record<string, unknown> }
>();

type PaymentBody = {
  reservation_id?: number;
  room_id?: string | number;
  amount?: number;
  payment_method?: string;
  notes?: string;
};

type WalkInBody = {
  guest_id?: string;
  new_guest?: { name?: string; phone?: string; id_number?: string };
  room_id?: string | number;
  check_in?: string;
  check_out?: string;
  early_arrival?: boolean;
  payment?: { amount?: number; payment_method?: string; notes?: string };
};

const writeHandlers = [
  http.post(`${API}/reservations/walk-in`, async ({ request }) => {
    const blocked = guardWrite();
    if (blocked) return blocked;

    const key = request.headers.get('Idempotency-Key');
    if (!key || key.length < 8 || key.length > 100) {
      return errorResponse('VALIDATION_ERROR', 'The Idempotency-Key header (8-100 chars) is required.', 400);
    }

    const bodyText = await request.text();
    const saved = idempotencyStore.get(key);
    if (saved) {
      if (saved.bodyText !== bodyText) {
        return errorResponse('CONFLICT', 'This Idempotency-Key was already used with a different body.', 409);
      }
      return HttpResponse.json(saved.payload, {
        status: saved.status,
        headers: { 'Idempotent-Replayed': 'true' },
      });
    }

    let body: WalkInBody;
    try {
      body = JSON.parse(bodyText) as WalkInBody;
    } catch {
      return errorResponse('VALIDATION_ERROR', 'Invalid JSON body.', 400);
    }

    if (Boolean(body.guest_id) === Boolean(body.new_guest)) {
      return errorResponse('VALIDATION_ERROR', 'Send exactly one of guest_id or new_guest.', 400);
    }
    if (!body.payment) return errorResponse('VALIDATION_ERROR', 'payment is required.', 400);

    const room = findRoomByParam(body.room_id);
    if (!room) return errorResponse('NOT_FOUND', 'Room not found.', 404);
    if (room.status !== 'available') {
      return errorResponse('CONFLICT', `Room is not available (current status: ${room.status}).`, 409);
    }

    if (!body.check_in || !body.check_out) {
      return errorResponse('VALIDATION_ERROR', 'check_in and check_out must be valid dates.', 400);
    }
    const checkInDate = new Date(body.check_in);
    const checkOutDate = new Date(body.check_out);
    if (!Number.isFinite(checkInDate.getTime()) || !Number.isFinite(checkOutDate.getTime())) {
      return errorResponse('VALIDATION_ERROR', 'check_in and check_out must be valid dates.', 400);
    }
    const cairoDate = (date: Date) => {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Cairo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
      return `${get('year')}-${get('month')}-${get('day')}`;
    };
    const checkInDay = cairoDate(checkInDate);
    const checkOutDay = cairoDate(checkOutDate);
    const nights = Math.round(
      (Date.parse(`${checkOutDay}T00:00:00Z`) - Date.parse(`${checkInDay}T00:00:00Z`)) / 86_400_000,
    );
    if (nights < 1) {
      return errorResponse('VALIDATION_ERROR', 'check_out must be at least one day after check_in.', 400);
    }

    const currentTime = new Date();
    const currentParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(currentTime);
    const currentHour = Number(currentParts.find((part) => part.type === 'hour')?.value);
    const today = cairoDate(currentTime);
    const stayDay = currentHour >= 12 ? today : addDays(today, -1);
    if (checkInDay < stayDay) {
      return errorResponse('VALIDATION_ERROR', 'check_in cannot be in the past.', 400);
    }
    if (checkInDay !== today) {
      return errorResponse('CONFLICT', 'Too early: change the reservation dates first.', 409);
    }
    if (currentHour < 12 && body.early_arrival !== true) {
      return errorResponse('CONFLICT', 'Guest arrived before scheduled time. Confirm early arrival to proceed.', 409);
    }
    if (currentHour >= 12 && body.early_arrival === true) {
      return errorResponse('CONFLICT', 'Arrival is not early; do not send early_arrival: true.', 409);
    }

    let guestId = body.guest_id ? String(body.guest_id) : undefined;
    let guest = guestId ? mockGuests[guestId] : undefined;
    if (guestId && !guest) return errorResponse('NOT_FOUND', 'Guest not found.', 404);

    let normalizedId = '';
    if (body.new_guest) {
      const name = body.new_guest.name?.trim() ?? '';
      const phone = body.new_guest.phone?.trim() ?? '';
      normalizedId = body.new_guest.id_number?.replace(/[\s-]/g, '').toUpperCase() ?? '';
      if (!name) return errorResponse('VALIDATION_ERROR', 'Name is required.', 400);
      if (!/^\+?\d{7,15}$/.test(phone)) {
        return errorResponse('VALIDATION_ERROR', 'Invalid phone number.', 400);
      }
      if (!/^[A-Z0-9]{7,30}$/.test(normalizedId)) {
        return errorResponse('VALIDATION_ERROR', 'Invalid ID number.', 400);
      }
      const duplicateGuestId = Object.entries(mockGuestIdNumbers)
        .find(([, idNumber]) => idNumber === normalizedId)?.[0];
      if (duplicateGuestId) {
        return errorResponse(
          'CONFLICT',
          'A guest with this ID number already exists.',
          409,
          { guest_id: duplicateGuestId },
        );
      }
      guestId = String(newId());
      guest = {
        guest_id: guestId,
        name,
        phone,
        id_number: `${'*'.repeat(Math.max(0, normalizedId.length - 4))}${normalizedId.slice(-4)}`,
      };
    }
    if (!guestId || !guest) return errorResponse('NOT_FOUND', 'Guest not found.', 404);

    const paymentAmount = body.payment.amount;
    const paymentMethod = body.payment.payment_method;
    if (
      typeof paymentAmount !== 'number'
      || !Number.isFinite(paymentAmount)
      || paymentAmount <= 0
      || Math.round(paymentAmount * 100) / 100 !== paymentAmount
    ) {
      return errorResponse('VALIDATION_ERROR', 'payment.amount must be greater than 0 with at most 2 decimal places.', 400);
    }
    if (!isPaymentMethod(paymentMethod)) {
      return errorResponse('VALIDATION_ERROR', 'Invalid payment method.', 400);
    }
    if ((body.payment.notes?.length ?? 0) > 500) {
      return errorResponse('VALIDATION_ERROR', 'payment.notes must be at most 500 characters.', 400);
    }

    const earlyFee = currentHour < 3
      ? room.price_per_night
      : currentHour < 5
        ? room.half_day_price
        : 0;
    const total = nights * room.price_per_night + earlyFee;
    if (paymentAmount > total) {
      return errorResponse('VALIDATION_ERROR', `payment.amount must not be more than the remaining amount (${total.toFixed(2)}).`, 400);
    }

    const createdAt = new Date().toISOString();
    const reservationId = String(newId());
    const paymentId = String(newId());
    const payment: Payment = {
      payment_id: paymentId,
      reservation_id: reservationId,
      staff_id: '1',
      shift_id: String(mockShift.shift_id),
      amount: paymentAmount,
      payment_method: paymentMethod,
      notes: body.payment.notes?.trim() || null,
      payment_datetime: createdAt,
      payment_verified: false,
      reversal_of_payment_id: null,
    };
    const reservation = {
      reservation_id: reservationId,
      guest_id: guestId,
      room_id: String(room.room_id),
      check_in: body.check_in,
      check_out: body.check_out,
      reservation_date: createdAt,
      status: 'checked_in',
      half_day_extensions: 0,
      early_arrival: body.early_arrival === true,
      check_in_staff_id: '1',
      check_in_shift_id: String(mockShift.shift_id),
      check_out_staff_id: null,
      check_out_shift_id: null,
    };
    const payload = {
      ...reservation,
      total_amount: total,
      paid_amount: paymentAmount,
      remaining_amount: Math.round((total - paymentAmount) * 100) / 100,
      guest,
      room,
      payments: [payment],
    };

    mockReservations.push(reservation);
    RESERVATION_TOTALS[reservationId] = total;
    payments.unshift(payment);
    if (body.new_guest && guest) {
      mockGuests[guest.guest_id] = guest;
      mockGuestIdNumbers[guest.guest_id] = normalizedId;
    }
    room.status = 'occupied';
    room.current_guest_name = guest?.name ?? null;
    room.updated_at = createdAt;
    roomHistory.push({
      history_id: newId(),
      room_id: room.room_id,
      status: 'occupied',
      notes: 'Walk-in guest checked in',
      changed_at: createdAt,
      shift_id: mockShift.shift_id,
    });

    idempotencyStore.set(key, { bodyText, status: 201, payload });
    return HttpResponse.json(payload, { status: 201 });
  }),

  // ---- read_only: لو مفعّلة، الاستجابات دي بتحل محل العادية. لو لأ، بنكمّل للـ handler اللي بعدها ----
  http.post(`${API}/auth/login`, () => {
    if (READ_ONLY) {
      return HttpResponse.json({
        access_token: 'mock-access-token',
        expires_in: 900,
        staff: {
          staff_id: 1,
          name: 'Demo Receptionist',
          default_shift_type: 'morning',
        },
        shift: null,
        read_only: true,
      });
    }
    return undefined;
  }),

  http.get(`${API}/auth/me`, () =>
    HttpResponse.json({
      staff: {
        staff_id: 1,
        name: 'Demo Receptionist',
        default_shift_type: 'morning',
      },
      shift: READ_ONLY ? null : { ...mockShift },
      read_only: READ_ONLY,
    }),
  ),

  http.get(`${API}/shifts/current`, () => {
    if (READ_ONLY) {
      return errorResponse('NOT_FOUND', 'No active shift.', 404);
    }
    return undefined;
  }),

  http.get(`${API}/shifts/current/summary`, () => {
    if (READ_ONLY) {
      return errorResponse('NOT_FOUND', 'No active shift.', 404);
    }
    return undefined;
  }),

  http.patch(`${API}/shifts/current/handover`, () => {
    if (READ_ONLY) {
      return errorResponse(
        'FORBIDDEN',
        'This session is read-only until your shift starts.',
        403,
      );
    }
    return undefined;
  }),

  // ---- الغرف ----
  http.patch(`${API}/rooms/:room_id/status`, async ({ params, request }) => {
    const blocked = guardWrite();
    if (blocked) return blocked;

    const body = (await request.json().catch(() => ({}))) as {
      status?: string;
      notes?: string;
    };

    if (
      !body.status ||
      !['available', 'cleaning', 'maintenance'].includes(body.status)
    ) {
      return errorResponse(
        'VALIDATION_ERROR',
        'status must be available, cleaning or maintenance.',
        400,
      );
    }

    const room = rooms.find((r) => r.room_id === Number(params.room_id));
    if (!room) return errorResponse('NOT_FOUND', 'Room not found.', 404);

    if (!ROOM_TRANSITIONS[room.status].includes(body.status)) {
      return errorResponse(
        'INVALID_STATUS_TRANSITION',
        `A room in '${room.status}' status cannot be changed to '${body.status}'.`,
        409,
      );
    }

    room.status = body.status as Room['status'];
    const row = {
      history_id: newId(),
      room_id: room.room_id,
      status: room.status,
      notes: body.notes ?? null,
      changed_at: now,
      shift_id: mockShift.shift_id,
    };
    roomHistory.push(row);
    return HttpResponse.json(row);
  }),

  http.get(`${API}/rooms/:room_id/status-history`, ({ params, request }) => {
    const items = roomHistory
      .filter((h) => h.room_id === Number(params.room_id))
      .reverse();
    return HttpResponse.json(paginate(items, request));
  }),

  // ---- مهام التنظيف ----
  http.post(`${API}/cleaning-tasks`, async ({ request }) => {
    const blocked = guardWrite();
    if (blocked) return blocked;

    const body = (await request.json().catch(() => ({}))) as {
      room_id?: string | number;
      priority?: string;
      cleaner_name?: string;
      notes?: string;
    };

    if (!body.room_id || !body.priority || !PRIORITIES.includes(body.priority)) {
      return errorResponse(
        'VALIDATION_ERROR',
        'room_id and a valid priority are required.',
        400,
      );
    }
    const room = findRoomByParam(body.room_id);
    if (!room) {
      return errorResponse('NOT_FOUND', 'Room not found.', 404);
    }
    if (room.status === 'occupied') {
      return errorResponse(
        'INVALID_STATUS_TRANSITION',
        'A cleaning task cannot be created while the room is occupied.',
        409,
      );
    }
    if (room.status === 'under_renovation' || room.status === 'storage') {
      return errorResponse(
        'INVALID_STATUS_TRANSITION',
        'Room is out of service.',
        409,
      );
    }

    const cleanerName = body.cleaner_name?.trim() || null;
    const task: CleaningTask = {
      task_id: String(newId()),
      room_id: String(room.room_id),
      priority: body.priority as CleaningTask['priority'],
      status: 'pending',
      notes: body.notes?.trim() || null,
      cleaner_name: cleanerName,
      assigned_date: now,
      finished_date: null,
      shift_id: String(mockShift.shift_id),
      assigned_by_staff_id: cleanerName ? '1' : null,
    };
    cleaningTasks.unshift(task);
    recomputeMockRoomStatus(room, 'Cleaning request created');
    return HttpResponse.json(task, { status: 201 });
  }),

  http.get(`${API}/cleaning-tasks/:task_id`, ({ params }) => {
    const task = cleaningTasks.find((t) => t.task_id === String(params.task_id));
    if (!task) return errorResponse('NOT_FOUND', 'Task not found.', 404);
    return HttpResponse.json(task);
  }),

  http.patch(`${API}/cleaning-tasks/:task_id`, async ({ params, request }) => {
    const blocked = guardWrite();
    if (blocked) return blocked;

    const body = (await request.json().catch(() => ({}))) as {
      cleaner_name?: string;
      priority?: string;
      notes?: string;
      status?: string;
    };

    if (
      Object.keys(body).length === 0 ||
      (body.status !== undefined && body.status !== 'done') ||
      (body.priority !== undefined && !PRIORITIES.includes(body.priority))
    ) {
      return errorResponse('VALIDATION_ERROR', 'Invalid update.', 400);
    }

    const task = cleaningTasks.find((t) => t.task_id === String(params.task_id));
    if (!task) return errorResponse('NOT_FOUND', 'Task not found.', 404);

    if (body.cleaner_name !== undefined) task.cleaner_name = body.cleaner_name;
    if (body.priority !== undefined) {
      task.priority = body.priority as CleaningTask['priority'];
    }
    if (body.notes !== undefined) task.notes = body.notes;
    if (body.status === 'done') {
      task.status = 'done';
      task.finished_date = now;
    }
    return HttpResponse.json(task);
  }),

  // ---- مشاكل الصيانة ----
  http.post(`${API}/maintenance-issues`, async ({ request }) => {
    const blocked = guardWrite();
    if (blocked) return blocked;

    const body = (await request.json().catch(() => ({}))) as {
      room_id?: string | number;
      problem?: string;
      priority?: string;
      notes?: string;
      technician_id?: string;
    };

    const problem = body.problem?.trim() ?? '';
    if (
      !body.room_id ||
      !problem ||
      problem.length > 300 ||
      !body.priority ||
      !PRIORITIES.includes(body.priority)
    ) {
      return errorResponse(
        'VALIDATION_ERROR',
        'room_id, problem and a valid priority are required.',
        400,
      );
    }
    const room = findRoomByParam(body.room_id);
    if (!room) {
      return errorResponse('NOT_FOUND', 'Room not found.', 404);
    }
    if (room.status === 'under_renovation' || room.status === 'storage') {
      return errorResponse(
        'INVALID_STATUS_TRANSITION',
        'Room is out of service.',
        409,
      );
    }

    const technician = body.technician_id
      ? maintenanceTechnicians.find((item) => item.staff_id === body.technician_id)
      : undefined;
    if (body.technician_id && !technician) {
      return errorResponse('VALIDATION_ERROR', 'Invalid maintenance technician.', 400);
    }

    const issue: MaintenanceIssue = {
      issue_id: String(newId()),
      room_id: String(room.room_id),
      problem,
      priority: body.priority as MaintenanceIssue['priority'],
      status: 'open',
      notes: body.notes?.trim() || null,
      created_date: now,
      resolved_date: null,
      shift_id: String(mockShift.shift_id),
      staff_id: '1',
      technician_id: technician?.staff_id ?? null,
      technician_name: technician?.name ?? null,
    };
    maintenanceIssues.unshift(issue);
    recomputeMockRoomStatus(room, 'Maintenance issue reported');
    return HttpResponse.json(issue, { status: 201 });
  }),

  http.get(`${API}/maintenance-issues/technicians`, () =>
    HttpResponse.json({ data: maintenanceTechnicians }),
  ),

  http.get(`${API}/maintenance-issues/:issue_id`, ({ params }) => {
    const issue = maintenanceIssues.find(
      (i) => i.issue_id === String(params.issue_id),
    );
    if (!issue) return errorResponse('NOT_FOUND', 'Issue not found.', 404);
    return HttpResponse.json(issue);
  }),

  http.patch(`${API}/maintenance-issues/:issue_id`, async ({ params, request }) => {
    const blocked = guardWrite();
    if (blocked) return blocked;

    const body = (await request.json().catch(() => ({}))) as {
      priority?: string;
      notes?: string;
      status?: string;
      technician_id?: string | null;
    };

    if (
      Object.keys(body).length === 0 ||
      (body.status !== undefined &&
        !['in_progress', 'resolved'].includes(body.status)) ||
      (body.priority !== undefined && !PRIORITIES.includes(body.priority)) ||
      (body.technician_id !== undefined &&
        body.technician_id !== null &&
        body.technician_id !== '' &&
        !maintenanceTechnicians.some((item) => item.staff_id === body.technician_id))
    ) {
      return errorResponse('VALIDATION_ERROR', 'Invalid update.', 400);
    }

    const issue = maintenanceIssues.find(
      (i) => i.issue_id === String(params.issue_id),
    );
    if (!issue) return errorResponse('NOT_FOUND', 'Issue not found.', 404);

    if (issue.status === 'resolved' && body.status !== undefined) {
      return errorResponse(
        'CONFLICT',
        'A resolved issue cannot be reopened.',
        409,
      );
    }

    if (body.priority !== undefined) {
      issue.priority = body.priority as MaintenanceIssue['priority'];
    }
    if (body.notes !== undefined) issue.notes = body.notes;
    if (body.technician_id !== undefined) {
      const technician = body.technician_id
        ? maintenanceTechnicians.find((item) => item.staff_id === body.technician_id)
        : undefined;
      issue.technician_id = technician?.staff_id ?? null;
      issue.technician_name = technician?.name ?? null;
    }
    if (body.status !== undefined) {
      issue.status = body.status as MaintenanceIssue['status'];
      if (body.status === 'resolved') issue.resolved_date = now;
    }
    return HttpResponse.json(issue);
  }),

  // ---- المدفوعات ----
  http.get(`${API}/reservations/:reservation_id/payments`, ({ params }) => {
    const id = String(params.reservation_id);
    const totals = reservationTotals(id);
    if (!totals) return errorResponse('NOT_FOUND', 'Reservation not found.', 404);
    return HttpResponse.json({
      data: payments.filter((p) => p.reservation_id === id),
      ...totals,
    });
  }),

  http.get(`${API}/payments/room-balance/:room_id`, ({ params }) => {
    const roomParam = String(params.room_id);
    const room = rooms.find((r) => String(r.room_id) === roomParam);
    const totals = reservationTotals('55');
    return HttpResponse.json({
      reservation_id: '55',
      room_id: String(room?.room_id ?? '104'),
      room_number: room?.room_number ?? '104',
      guest_name: 'محمود حسن',
      ...(totals || { total_amount: 4500, paid_amount: 1500, remaining_amount: 3000 }),
    });
  }),

  http.post(`${API}/payments`, async ({ request }) => {
    const blocked = guardWrite();
    if (blocked) return blocked;

    const key = request.headers.get('Idempotency-Key');
    if (!key || key.length < 8 || key.length > 100) {
      return errorResponse(
        'VALIDATION_ERROR',
        'The Idempotency-Key header (8-100 chars) is required.',
        400,
      );
    }

    const bodyText = await request.text();
    const saved = idempotencyStore.get(key);
    if (saved) {
      if (saved.bodyText !== bodyText) {
        return errorResponse(
          'VALIDATION_ERROR',
          'This Idempotency-Key was already used with a different body.',
          400,
        );
      }
      return HttpResponse.json(saved.payload, {
        status: saved.status,
        headers: { 'Idempotent-Replayed': 'true' },
      });
    }

    let body: PaymentBody = {};
    try {
      body = JSON.parse(bodyText) as PaymentBody;
    } catch {
      return errorResponse('VALIDATION_ERROR', 'Invalid JSON body.', 400);
    }

    let reservation: (typeof mockReservations)[number] | undefined;
    if (body.reservation_id) {
      reservation = mockReservations.find((r) => r.reservation_id === String(body.reservation_id));
      if (!reservation) return errorResponse('NOT_FOUND', 'Reservation not found.', 404);
    } else if (body.room_id) {
      const room = findRoomByParam(body.room_id);
      if (!room) return errorResponse('NOT_FOUND', 'Reservation not found.', 404);
      const matches = mockReservations.filter(
        (r) => r.room_id === String(room.room_id) && ['checked_in', 'confirmed'].includes(r.status),
      );
      if (matches.length === 0) return errorResponse('NOT_FOUND', 'Reservation not found.', 404);
      if (matches.length > 1) {
        return errorResponse(
          'AMBIGUOUS_RESERVATION',
          'More than one reservation matches this room. Send reservation_id.',
          409,
        );
      }
      reservation = matches[0];
    } else {
      return errorResponse(
        'VALIDATION_ERROR',
        'reservation_id or room_id is required.',
        400,
      );
    }

    if (!['confirmed', 'checked_in'].includes(reservation.status)) {
      return errorResponse('CONFLICT', 'Reservation is not open for payments.', 409);
    }

    const totals = reservationTotals(reservation.reservation_id);
    if (!totals) return errorResponse('NOT_FOUND', 'Reservation not found.', 404);

    if (
      !body.payment_method ||
      !PAYMENT_METHODS.includes(body.payment_method)
    ) {
      return errorResponse('VALIDATION_ERROR', 'Invalid payment_method.', 400);
    }
    if (
      typeof body.amount !== 'number' ||
      !Number.isFinite(body.amount) ||
      body.amount <= 0 ||
      Math.round(body.amount * 100) / 100 !== body.amount
    ) {
      return errorResponse(
        'VALIDATION_ERROR',
        'amount must be greater than 0 with at most 2 decimal places.',
        400,
      );
    }
    if (Math.round(body.amount * 100) > Math.round(totals.remaining_amount * 100)) {
      return errorResponse(
        'VALIDATION_ERROR',
        `amount must be greater than 0 and not more than the remaining amount (${totals.remaining_amount.toFixed(2)}).`,
        400,
      );
    }

    const payment: Payment = {
      payment_id: String(newId()),
      reservation_id: reservation.reservation_id,
      staff_id: '1',
      shift_id: String(mockShift.shift_id),
      amount: body.amount,
      payment_method: body.payment_method as Payment['payment_method'],
      notes: body.notes ?? null,
      payment_datetime: now,
      payment_verified: false,
      reversal_of_payment_id: null,
    };
    payments.unshift(payment);

    const after = reservationTotals(reservation.reservation_id);
    const payload = {
      payment,
      paid_amount: after?.paid_amount ?? 0,
      remaining_amount: after?.remaining_amount ?? 0,
    };
    idempotencyStore.set(key, { bodyText, status: 201, payload });
    return HttpResponse.json(payload, { status: 201 });
  }),
];

export const handlers = [
  ...guestSurveysHandlers,
  ...writeHandlers,

  // Development-only mock login. Not real authentication.
  http.post(`${API}/auth/login`, async ({ request }) => {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
    };

    if (!body.username?.trim() || !body.password) {
      return errorResponse(
        'VALIDATION_ERROR',
        'Username and password are required.',
        400,
      );
    }

    return HttpResponse.json({
      access_token: 'mock-access-token',
      expires_in: 900,
      staff: {
        staff_id: 1,
        name: 'Demo Receptionist',
        default_shift_type: 'morning',
      },
      shift: { ...mockShift },
      read_only: false,
    });
  }),

  http.post(`${API}/auth/refresh`, () =>
    HttpResponse.json({
      access_token: 'mock-refreshed-access-token',
      expires_in: 900,
    }),
  ),

  http.get(`${API}/dashboard`, () =>
    HttpResponse.json({
      total_rooms: rooms.length,
      rooms_by_status: roomsByStatus(),
      rooms_needing_cleaning: cleaningTasks.filter(
        (task) => task.status === 'pending',
      ).length,
      open_maintenance_issues: maintenanceIssues.filter(
        (issue) => issue.status !== 'resolved',
      ).length,
      shift_payments_total: paymentTotals(),
    }),
  ),

  http.get(`${API}/rooms`, ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const roomType = url.searchParams.get('room_type');

    const filtered = rooms.filter((room) => {
      return (
        (!status || room.status === status) &&
        (!roomType || room.room_type === roomType)
      );
    });

    return HttpResponse.json(paginate(filtered, request));
  }),

  http.get(`${API}/reservations`, ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const roomParam = url.searchParams.get('room_id');
    const guestId = url.searchParams.get('guest_id');
    const checkInFrom = url.searchParams.get('check_in_from');
    const checkInTo = url.searchParams.get('check_in_to');

    const targetRoom = roomParam
      ? rooms.find((r) => String(r.room_id) === roomParam || r.room_number === roomParam)
      : undefined;

    const filtered = mockReservations
      .filter((r) => {
        if (status && r.status !== status) return false;
        if (guestId && r.guest_id !== guestId) return false;
        if (roomParam) {
          const targetId = targetRoom ? String(targetRoom.room_id) : null;
          if (!targetId || r.room_id !== targetId) return false;
        }
        const checkInTime = Date.parse(r.check_in);
        if (checkInFrom && checkInTime < Date.parse(checkInFrom)) return false;
        if (checkInTo && checkInTime > Date.parse(checkInTo)) return false;
        return true;
      })
      .map(toReservationDto);

    return HttpResponse.json(paginate(filtered, request));
  }),

  http.get(`${API}/reservations/:reservation_id`, ({ params }) => {
    const id = String(params.reservation_id);
    const roomMatch = rooms.find((r) => String(r.room_id) === id || r.room_number === id);
    const reservation =
      mockReservations.find((r) => r.reservation_id === id) ??
      (roomMatch
        ? mockReservations.find((r) => r.room_id === String(roomMatch.room_id) && r.status === 'checked_in') ??
          mockReservations.find((r) => r.room_id === String(roomMatch.room_id) && r.status === 'confirmed')
        : undefined);

    if (!reservation) {
      return errorResponse('NOT_FOUND', 'Reservation not found.', 404);
    }

    const room = rooms.find((r) => String(r.room_id) === reservation.room_id) ?? null;
    const guest = mockGuests[reservation.guest_id] ?? null;
    const resPayments = payments
      .filter((p) => p.reservation_id === reservation.reservation_id);

    return HttpResponse.json({
      ...toReservationDto(reservation),
      guest,
      room,
      payments: resPayments,
    });
  }),

  http.get(`${API}/cleaning-tasks`, ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const priority = url.searchParams.get('priority');
    const roomId = url.searchParams.get('room_id');

    const filtered = cleaningTasks.filter((task) => {
      return (
        (!status || task.status === status) &&
        (!priority || task.priority === priority) &&
        (!roomId || task.room_id === roomId)
      );
    });

    return HttpResponse.json(paginate(filtered, request));
  }),

  http.get(`${API}/maintenance-issues`, ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const priority = url.searchParams.get('priority');
    const roomId = url.searchParams.get('room_id');
    const technicianId = url.searchParams.get('technician_id');

    const filtered = maintenanceIssues.filter((issue) => {
      return (
        (!status || issue.status === status) &&
        (!priority || issue.priority === priority) &&
        (!roomId || issue.room_id === roomId) &&
        (!technicianId || issue.technician_id === technicianId)
      );
    });

    return HttpResponse.json(paginate(filtered, request));
  }),

  http.get(`${API}/payments`, ({ request }) =>
    HttpResponse.json(paginate(payments, request)),
  ),

  http.get(`${API}/shifts/current`, () => {
    if (mockShift.status !== 'active') {
      return errorResponse(
        'NOT_FOUND',
        'No active shift.',
        404,
      );
    }

    return HttpResponse.json({ ...mockShift });
  }),

  http.get(`${API}/shifts/current/summary`, () => {
    if (mockShift.status !== 'active') {
      return errorResponse(
        'NOT_FOUND',
        'No active shift.',
        404,
      );
    }

    return HttpResponse.json({
      shift: { ...mockShift, shift_notes: shiftNotes },
      payments: paymentTotals(),
      // Same split as the handover PDF: reservation 55 (room 104) was checked in during an earlier shift,
      // so its payments count as "debts" (المديونية); the rest is this shift's revenue.
      revenue: paymentTotals(payments.filter((p) => p.reservation_id !== DEBT_RESERVATION_ID)),
      collections_total: paymentTotals(payments.filter((p) => p.reservation_id === DEBT_RESERVATION_ID)).total,
      check_ins: 1,
      check_outs: 0,
      rooms_handled: [101, 104, 207],
      cleaning_tasks: [...cleaningTasks],
      maintenance_issues: [...maintenanceIssues],
      pending: {
        cleaning_tasks: cleaningTasks.filter(
          (task) => task.status === 'pending',
        ),
        maintenance_issues: maintenanceIssues.filter(
          (issue) => issue.status !== 'resolved',
        ),
        unverified_payments: payments.filter(
          (payment) => !payment.payment_verified,
        ),
      },
    });
  }),

  http.patch(
    `${API}/shifts/current/handover`,
    async ({ request }) => {
      if (mockShift.status === 'handed_over') {
        return errorResponse(
          'SHIFT_CLOSED',
          'This shift has already been handed over.',
          409,
        );
      }

      let body: { shift_notes?: string } = {};

      try {
        body = (await request.json()) as {
          shift_notes?: string;
        };
      } catch {
        // The request body is optional in the API contract.
      }

      if ((body.shift_notes?.length ?? 0) > 2000) {
        return errorResponse(
          'VALIDATION_ERROR',
          'Shift notes must not exceed 2000 characters.',
          400,
        );
      }

      shiftNotes = body.shift_notes ?? null;
      mockShift.shift_notes = shiftNotes;
      mockShift.status = 'handed_over';
      mockShift.handed_over_at = now;

      // Contract: handover returns the Shift object itself.
      return HttpResponse.json({ ...mockShift });
    },
  ),

  http.get(`${API}/shifts/:shift_id/report`, ({ params }) => {
    if (mockShift.status !== 'handed_over') {
      return errorResponse(
        'NOT_FOUND',
        'The report is generated at handover.',
        404,
      );
    }

    if (Number(params.shift_id) !== mockShift.shift_id) {
      return errorResponse(
        'NOT_FOUND',
        'Shift report not found.',
        404,
      );
    }

    // Minimal demo PDF bytes; not a real generated shift report.
    const pdf = [
      '%PDF-1.1',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Contents 4 0 R >> endobj',
      '4 0 obj << /Length 0 >> stream',
      '',
      'endstream endobj',
      'trailer << /Root 1 0 R >>',
      '%%EOF',
    ].join('\n');

    return new HttpResponse(pdf, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition':
          'attachment; filename="shift-report.pdf"',
      },
    });
  }),
];