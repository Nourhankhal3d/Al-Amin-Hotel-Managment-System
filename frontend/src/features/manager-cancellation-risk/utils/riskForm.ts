import { LIMITS } from '../constants/cancellationRisk.constants';
import type {
  CancellationRiskRequest,
  RiskFormErrors,
  RiskFormField,
  RiskFormValues,
} from '../types/cancellationRisk.types';

/** Today's date in Cairo as YYYY-MM-DD */
export function todayInCairo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

export function initialValues(): RiskFormValues {
  const today = todayInCairo();
  return {
    bookingDate: today,
    checkIn: addDays(today, 14),
    checkOut: addDays(today, 17),
    adults: '2',
    children: '0',
    specialRequests: '0',
    depositType: 'no_deposit',
    bookingSource: 'direct',
    isRepeatedGuest: false,
    previousCancellations: '0',
    previousStays: '0',
  };
}

const INT_FIELDS: Array<[RiskFormField, { min: number; max: number }]> = [
  ['adults', LIMITS.adults],
  ['children', LIMITS.children],
  ['specialRequests', LIMITS.specialRequests],
  ['previousCancellations', LIMITS.previousCancellations],
  ['previousStays', LIMITS.previousStays],
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns i18n error keys (under errors.*) per field; empty object = valid */
export function validate(values: RiskFormValues): RiskFormErrors {
  const errors: RiskFormErrors = {};
  for (const field of ['bookingDate', 'checkIn', 'checkOut'] as const) {
    if (!ISO_DATE.test(values[field])) errors[field] = 'dateRequired';
  }
  if (!errors.checkIn && !errors.checkOut && daysBetween(values.checkIn, values.checkOut) <= 0) {
    errors.checkOut = 'checkOutAfterCheckIn';
  } else if (!errors.checkIn && !errors.checkOut && daysBetween(values.checkIn, values.checkOut) > LIMITS.maxNights) {
    errors.checkOut = 'tooManyNights';
  }
  if (!errors.bookingDate && !errors.checkIn) {
    const lead = daysBetween(values.bookingDate, values.checkIn);
    if (lead < 0) errors.checkIn = 'checkInBeforeBooking';
    else if (lead > LIMITS.maxLeadDays) errors.checkIn = 'tooFarAhead';
  }
  for (const [field, range] of INT_FIELDS) {
    const text = String(values[field]).trim();
    const n = Number(text);
    if (text === '' || !Number.isInteger(n) || n < range.min || n > range.max) errors[field] = 'wholeNumber';
  }
  return errors;
}

export function toRequest(values: RiskFormValues): CancellationRiskRequest {
  return {
    booking_date: values.bookingDate,
    check_in: values.checkIn,
    check_out: values.checkOut,
    adults: Number(values.adults),
    children: Number(values.children),
    special_requests: Number(values.specialRequests),
    deposit_type: values.depositType,
    booking_source: values.bookingSource,
    is_repeated_guest: values.isRepeatedGuest,
    previous_cancellations: Number(values.previousCancellations),
    previous_stays: Number(values.previousStays),
  };
}

/** Lambda field names -> form field names (for 400 errors from the server) */
export const SERVER_FIELD: Record<string, RiskFormField> = {
  booking_date: 'bookingDate',
  check_in: 'checkIn',
  check_out: 'checkOut',
  adults: 'adults',
  children: 'children',
  special_requests: 'specialRequests',
  deposit_type: 'depositType',
  booking_source: 'bookingSource',
  is_repeated_guest: 'isRepeatedGuest',
  previous_cancellations: 'previousCancellations',
  previous_stays: 'previousStays',
};
