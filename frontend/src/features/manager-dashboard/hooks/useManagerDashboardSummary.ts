import { useDashboardOverview } from './useDashboardOverview';
import { useDashboardRevenue } from './useDashboardRevenue';
import { useDashboardIssues } from './useDashboardIssues';
import { useDashboardActivities } from './useDashboardActivities';
import { useDashboardShifts } from './useDashboardShifts';
import { useDashboardStaff } from './useDashboardStaff';
import type { DashboardSummary } from '../types/manager-dashboard.types';

export function useManagerDashboardSummary() {
  const overviewQuery = useDashboardOverview();
  const revenueQuery = useDashboardRevenue(7);
  const issuesQuery = useDashboardIssues(4);
  const activitiesQuery = useDashboardActivities(4);
  const shiftsQuery = useDashboardShifts();
  const staffQuery = useDashboardStaff(true);

  const isLoading = overviewQuery.isLoading && revenueQuery.isLoading;

  const isCriticalError = overviewQuery.isError && revenueQuery.isError;
  const isError = isCriticalError;

  const error = overviewQuery.error || revenueQuery.error;

  const refetch = async () => {
    await Promise.allSettled([
      overviewQuery.refetch(),
      revenueQuery.refetch(),
      issuesQuery.refetch(),
      activitiesQuery.refetch(),
      shiftsQuery.refetch(),
      staffQuery.refetch(),
    ]);
  };

  let data: DashboardSummary | undefined = undefined;

  if (overviewQuery.data && revenueQuery.data) {
    data = {
      kpis: overviewQuery.data.kpis,
      roomsOverview: overviewQuery.data.roomsOverview,
      revenue: revenueQuery.data,
      criticalIssues: issuesQuery.data ?? [],
      shifts: shiftsQuery.data ?? [],
      activities: activitiesQuery.data ?? [],
      staffActivity: staffQuery.data ?? {
        activeStaffCount: 0,
        staffList: [],
      },
    };
  }

  return {
    data,
    isLoading,
    isError,
    error,
    refetch,
    queries: {
      overview: overviewQuery,
      revenue: revenueQuery,
      issues: issuesQuery,
      activities: activitiesQuery,
      shifts: shiftsQuery,
      staff: staffQuery,
    },
  };
}
