import axios from 'axios';
import type { CancellationRiskRequest, CancellationRiskResult } from '../types/cancellationRisk.types';

// The prediction is served by AWS (API Gateway -> Lambda -> SageMaker), not by the hotel backend.
// VITE_PREDICT_API_URL = the full API Gateway URL of POST /predict, e.g.
//   https://abc123.execute-api.us-east-1.amazonaws.com/predict
// Without it, the app calls /ml/predict, which the mocks answer in development (VITE_USE_MOCKS=true).
export const PREDICT_URL: string = import.meta.env.VITE_PREDICT_API_URL || '/ml/predict';

export class PredictionError extends Error {
  constructor(public code: string, public field?: string, message?: string) {
    super(message ?? code);
  }
}

export async function predictCancellation(body: CancellationRiskRequest): Promise<CancellationRiskResult> {
  try {
    // no auth header on purpose: the endpoint is public behind AWS WAF and holds no hotel data
    const response = await axios.post<CancellationRiskResult>(PREDICT_URL, body, { timeout: 30000 });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const data = error.response?.data as { error?: string; field?: string; message?: string } | undefined;
      if (error.response?.status === 400) throw new PredictionError('VALIDATION_ERROR', data?.field, data?.message);
      if (error.response?.status === 403) throw new PredictionError('BLOCKED');
      if (error.code === 'ECONNABORTED') throw new PredictionError('TIMEOUT');
      if (!error.response) throw new PredictionError('NETWORK');
    }
    throw new PredictionError('MODEL_UNAVAILABLE');
  }
}
