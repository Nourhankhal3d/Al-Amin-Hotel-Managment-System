const CAIRO_ZONE = 'Africa/Cairo';

export interface CairoNow {
  /** yyyy-MM-dd بتوقيت القاهرة */
  date: string;
  /** 0 - 23 بتوقيت القاهرة */
  hour: number;
}

export function getCairoNow(now: Date = new Date()): CairoNow {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour')),
  };
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
}

export type WalkInEarlyFeeType = 'full' | 'half' | 'none';
export type WalkInActiveRule = WalkInEarlyFeeType | 'free' | null;

export interface WalkInPreview {
  activeRule: WalkInActiveRule;
  earlyFeeType: WalkInEarlyFeeType;
  baseAmount: number | undefined;
  earlyFee: number | undefined;
  total: number | undefined;
}

// Preview only; the server total is authoritative.
export function calculateWalkInPreview(
  cairoHour: number,
  days: number,
  pricePerNight: number | undefined,
  halfDayPrice: number | undefined,
): WalkInPreview {
  const activeRule: WalkInActiveRule = cairoHour < 3
    ? 'full'
    : cairoHour < 5
      ? 'half'
      : cairoHour < 12
        ? 'free'
        : null;
  const earlyFeeType: WalkInEarlyFeeType = activeRule === 'full'
    ? 'full'
    : activeRule === 'half'
      ? 'half'
      : 'none';

  if (pricePerNight === undefined) {
    return { activeRule, earlyFeeType, baseAmount: undefined, earlyFee: undefined, total: undefined };
  }

  const baseAmount = days * pricePerNight;
  const earlyFee = earlyFeeType === 'full'
    ? pricePerNight
    : earlyFeeType === 'half'
      ? halfDayPrice ?? 0
      : 0;
  return { activeRule, earlyFeeType, baseAmount, earlyFee, total: baseAmount + earlyFee };
}

/** السيرفر بياخد التاريخ بس ويثبّت الساعة 12:00 بتوقيت القاهرة */
export function toNoonIso(date: string): string {
  return `${date}T12:00:00+03:00`;
}