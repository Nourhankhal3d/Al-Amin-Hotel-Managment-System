import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createExpense, financeQueryKeys } from '../services/manager-finance.api';
import type { CreateExpenseDto } from '../types/manager-finance.dto';

export function useCreateExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateExpenseDto) => createExpense(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...financeQueryKeys.all, 'expenses'] });
      void queryClient.invalidateQueries({ queryKey: financeQueryKeys.dailyClosing() });
      void queryClient.invalidateQueries({ queryKey: financeQueryKeys.hourlyRevenue() });
      void queryClient.invalidateQueries({ queryKey: financeQueryKeys.summary() });
    },
  });
}
