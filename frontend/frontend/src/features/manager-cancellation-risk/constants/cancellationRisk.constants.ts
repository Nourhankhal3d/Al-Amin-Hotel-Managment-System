import type { BookingSource, DepositType, RiskLevel } from '../types/cancellationRisk.types';
import type { RiskPreset } from '../types/cancellationRisk.types';

export const CANCELLATION_RISK_I18N = 'manager.cancellationRisk';

/**
 * Feature flag. The page (and its sidebar link) exist only when the build has
 * VITE_ENABLE_CANCELLATION_RISK=true (the Cloud-project build). Without it the system looks exactly
 * as before, so this can be merged before the product owner decides, and switched on later.
 */
export const CANCELLATION_RISK_ENABLED = import.meta.env.VITE_ENABLE_CANCELLATION_RISK === 'true';

export const DEPOSIT_OPTIONS: DepositType[] = ['no_deposit', 'non_refund', 'refundable'];
export const SOURCE_OPTIONS: BookingSource[] = ['direct', 'online_agency', 'travel_agent', 'corporate', 'group', 'other'];

/** Same limits as the Lambda, so the form catches mistakes before the request */
export const LIMITS = {
  adults: { min: 1, max: 10 },
  children: { min: 0, max: 10 },
  specialRequests: { min: 0, max: 5 },
  previousCancellations: { min: 0, max: 50 },
  previousStays: { min: 0, max: 100 },
  nights: { min: 1, max: 60 },
  maxNights: 60,
  maxLeadDays: 730,
} as const;

export const RISK_TONE: Record<RiskLevel, 'success' | 'warning' | 'danger'> = {
  low: 'success',
  medium: 'warning',
  high: 'danger',
};

export const RISK_BAR_TONE: Record<RiskLevel, 'success' | 'gold' | 'danger'> = {
  low: 'success',
  medium: 'gold',
  high: 'danger',
};

/** Facts about the model shown on the page (from cloud/ml/metrics.json) */
export const MODEL_FACTS = {
  trainingBookings: 117398,
  features: 17,
  accuracyPercent: 82,
  auc: 0.88,
} as const;

/** Check-in shortcuts: days after the booking date */
export const QUICK_CHECK_IN_DAYS = [
  { key: 'tomorrow', days: 1 },
  { key: 'week', days: 7 },
  { key: 'month', days: 30 },
  { key: 'threeMonths', days: 90 },
] as const;

/** Ready-made bookings that fill the whole form in one click (booking date = today) */
export const RISK_PRESETS: RiskPreset[] = [
  { id: 'nearDirect', leadDays: 3, nights: 2, adults: 2, children: 0, specialRequests: 1,
    depositType: 'no_deposit', bookingSource: 'direct', isRepeatedGuest: false, previousStays: 0, previousCancellations: 0 },
  { id: 'familyHoliday', leadDays: 45, nights: 5, adults: 2, children: 2, specialRequests: 1,
    depositType: 'no_deposit', bookingSource: 'online_agency', isRepeatedGuest: false, previousStays: 0, previousCancellations: 0 },
  { id: 'earlyOnline', leadDays: 200, nights: 3, adults: 2, children: 0, specialRequests: 0,
    depositType: 'no_deposit', bookingSource: 'online_agency', isRepeatedGuest: false, previousStays: 0, previousCancellations: 1 },
  { id: 'groupNonRefund', leadDays: 120, nights: 4, adults: 2, children: 0, specialRequests: 0,
    depositType: 'non_refund', bookingSource: 'group', isRepeatedGuest: false, previousStays: 0, previousCancellations: 0 },
  { id: 'loyalGuest', leadDays: 10, nights: 2, adults: 1, children: 0, specialRequests: 2,
    depositType: 'no_deposit', bookingSource: 'corporate', isRepeatedGuest: true, previousStays: 4, previousCancellations: 0 },
];
