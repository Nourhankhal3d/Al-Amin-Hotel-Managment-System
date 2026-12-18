import { LIMITS } from '../constants/cancellationRisk.constants';
import type {
  CancellationRiskRequest,
  RiskPreset,
  RiskFormErrors,
  RiskFormField,
  RiskFormValues,
} from '../types/cancellationRisk.types';

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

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

/** Nights that start on Saturday or Sunday (the dataset's definition, same as the Lambda) */
export function weekendNights(checkIn: string, nights: number): number {
  let count = 0;
  for (let i = 0; i < nights; i += 1) {
    const day = new Date(`${addDays(checkIn, i)}T00:00:00Z`).getUTCDay();
    if (day === 6 || day === 0) count += 1;
  }
  return count;
}

/** Move check-in and keep the same number of nights (at least one) */
export function withCheckIn(values: RiskFormValues, checkIn: string): RiskFormValues {
  const nights = ISO_DATE.test(values.checkIn) && ISO_DATE.test(values.checkOut)
    ? daysBetween(values.checkIn, values.checkOut) : 0;
  if (!ISO_DATE.test(checkIn)) return { ...values, checkIn };
  return { ...values, checkIn, checkOut: addDays(checkIn, Math.min(Math.max(nights, 1), LIMITS.nights.max)) };
}

export function fromPreset(preset: RiskPreset): RiskFormValues {
  const today = todayInCairo();
  const checkIn = addDays(today, preset.leadDays);
  return {
    bookingDate: today,
    checkIn,
    checkOut: addDays(checkIn, preset.nights),
    adults: String(preset.adults),
    children: String(preset.children),
    specialRequests: String(preset.specialRequests),
    depositType: preset.depositType,
    bookingSource: preset.bookingSource,
    isRepeatedGuest: preset.isRepeatedGuest,
    previousCancellations: String(preset.previousCancellations),
    previousStays: String(preset.previousStays),
  };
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
