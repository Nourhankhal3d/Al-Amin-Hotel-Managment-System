import { delay, http, HttpResponse } from 'msw';

// Development mock for POST /ml/predict (the cancellation-risk page) so the page works without AWS.
// The real numbers come from the SageMaker model through API Gateway + Lambda (VITE_PREDICT_API_URL).
// This is only a rough hand-made score with the same direction as the model, NOT the model itself.

interface Body {
  booking_date?: string;
  check_in?: string;
  check_out?: string;
  adults?: number;
  children?: number;
  special_requests?: number;
  deposit_type?: string;
  booking_source?: string;
  is_repeated_guest?: boolean;
  previous_cancellations?: number;
  previous_stays?: number;
}

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86400000;

export const cancellationRiskHandlers = [
  http.post('/ml/predict', async ({ request }) => {
    await delay(600);
    const b = (await request.json()) as Body;
    if (!b.check_in || !b.check_out) {
      return HttpResponse.json({ error: 'VALIDATION_ERROR', field: b.check_in ? 'check_out' : 'check_in', message: 'required' }, { status: 400 });
    }
    const booking = b.booking_date ?? new Date().toISOString().slice(0, 10);
    const lead = Math.max(0, day(b.check_in) - day(booking));
    const nights = Math.max(1, day(b.check_out) - day(b.check_in));
    let weekend = 0;
    for (let i = 0; i < nights; i += 1) {
      const wd = new Date((day(b.check_in) + i) * 86400000).getUTCDay();
      if (wd === 6 || wd === 0) weekend += 1;
    }
    const source: Record<string, number> = { direct: -0.9, online_agency: 0.35, travel_agent: 0.1, corporate: -0.8, group: 0.2, other: -0.5 };
    let z = -1.2 + Math.min(lead, 365) / 90 + (source[b.booking_source ?? 'direct'] ?? 0)
      - 0.55 * (b.special_requests ?? 0) - (b.is_repeated_guest ? 0.9 : 0)
      + 1.1 * Math.min(b.previous_cancellations ?? 0, 3) - 0.4 * Math.min(b.previous_stays ?? 0, 5);
    if (b.deposit_type === 'non_refund') z += 5;
    const p = 1 / (1 + Math.exp(-z));
    const level = p >= 0.6 ? 'high' : p >= 0.3 ? 'medium' : 'low';
    return HttpResponse.json({
      probability: Number(p.toFixed(4)),
      percent: Math.round(p * 100),
      risk_level: level,
      inputs: {
        lead_time: lead,
        stays_in_weekend_nights: weekend,
        stays_in_week_nights: nights - weekend,
        arrival_month: Number(b.check_in.slice(5, 7)),
      },
    });
  }),
];
