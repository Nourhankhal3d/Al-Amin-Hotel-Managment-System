import { useMutation } from '@tanstack/react-query';
import { predictCancellation } from '../services/cancellationRisk.api';
import type { CancellationRiskRequest } from '../types/cancellationRisk.types';

export function usePredictCancellation() {
  return useMutation({
    mutationFn: (body: CancellationRiskRequest) => predictCancellation(body),
  });
}
