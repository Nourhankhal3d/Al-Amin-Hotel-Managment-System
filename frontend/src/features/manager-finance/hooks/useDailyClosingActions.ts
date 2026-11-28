import { useMutation, useQueryClient } from '@tanstack/react-query';
import { closeDailyDay, openDailyDay, financeQueryKeys } from '../services/manager-finance.api';

export function useDailyClosingActions() {
  const queryClient = useQueryClient();

  const closeMutation = useMutation({
    mutationFn: (notes?: string) => closeDailyDay(notes),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: financeQueryKeys.dailyClosing() });
      void queryClient.invalidateQueries({ queryKey: financeQueryKeys.summary() });
      void queryClient.invalidateQueries({ queryKey: financeQueryKeys.payments() });
    },
  });

  const openMutation = useMutation({
    mutationFn: (notes?: string) => openDailyDay(notes),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: financeQueryKeys.dailyClosing() });
      void queryClient.invalidateQueries({ queryKey: financeQueryKeys.summary() });
    },
  });

  return {
    closeDay: closeMutation,
    openDay: openMutation,
  };
}
