// Cancellation-risk prediction (Cloud project: API Gateway -> Lambda -> SageMaker endpoint).
// Field names follow the Lambda contract in cloud/lambda/predict_cancellation/lambda_function.py.

export type DepositType = 'no_deposit' | 'non_refund' | 'refundable';
export type BookingSource = 'direct' | 'online_agency' | 'travel_agent' | 'corporate' | 'group' | 'other';
export type RiskLevel = 'low' | 'medium' | 'high';

export interface CancellationRiskRequest {
  booking_date: string; // YYYY-MM-DD
  check_in: string;
  check_out: string;
  adults: number;
  children: number;
  special_requests: number;
  deposit_type: DepositType;
  booking_source: BookingSource;
  is_repeated_guest: boolean;
  previous_cancellations: number;
  previous_stays: number;
}

/** What the model actually received (computed by the Lambda from the request) */
export interface ModelInputs {
  lead_time: number;
  stays_in_weekend_nights: number;
  stays_in_week_nights: number;
  arrival_month: number;
  [feature: string]: number;
}

export interface CancellationRiskResult {
  probability: number; // 0..1
  percent: number; // 0..100
  risk_level: RiskLevel;
  inputs: ModelInputs;
}

/** Form state: numbers are kept as text while the user types */
export interface RiskFormValues {
  bookingDate: string;
  checkIn: string;
  checkOut: string;
  adults: string;
  children: string;
  specialRequests: string;
  depositType: DepositType;
  bookingSource: BookingSource;
  isRepeatedGuest: boolean;
  previousCancellations: string;
  previousStays: string;
}

export type RiskFormField = keyof RiskFormValues;
export type RiskFormErrors = Partial<Record<RiskFormField, string>>;

/** A ready-made booking used to fill the form in one click */
export interface RiskPreset {
  id: string;
  leadDays: number;
  nights: number;
  adults: number;
  children: number;
  specialRequests: number;
  depositType: DepositType;
  bookingSource: BookingSource;
  isRepeatedGuest: boolean;
  previousStays: number;
  previousCancellations: number;
}
