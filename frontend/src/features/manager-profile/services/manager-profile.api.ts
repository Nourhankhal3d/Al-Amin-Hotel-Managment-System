import { request } from '../../../core/api/apiClient';
import type {
  ManagerProfile,
  ManagerKPIs,
  ManagerActivityItem,
  EditProfilePayload,
  ChangePasswordPayload,
  ApiMeProfile,
  ApiMeStats,
  ApiMeActivity,
  ApiSingleResponse,
  ApiChangePasswordPayload,
  ApiUpdateMePayload,
} from '../types/manager-profile.types';

// ---------- Adapters from Contract v1.2 Schemas to UI Models ----------
function mapApiMeToProfile(api: any): ManagerProfile {
  const s = api?.staff || api?.data || api || {};
  return {
    id: s.id || s.staff_id || '',
    name: s.full_name || s.name || 'مدير الفندق',
    accountName: s.username || s.name || s.full_name || 'مدير الفندق',
    role: (s.staff_type === 'MANAGER' || s.role === 'manager') ? 'مدير الفندق' : (s.staff_type || s.role || 'مدير الفندق'),
    hotelName: 'Al Amin Hotel',
    location: 'أسوان، مصر',
    email: s.email || 'manager@alamin.com',
    phone: s.phone || '+201001234567',
    hireDate: s.hire_date || '2023-01-15',
    lastLogin: 'اليوم، 08:12 ص',
    status: s.is_active !== false && s.active !== false ? 'active' : 'inactive',
  };
}

function mapApiStatsToKPIs(stats: any): ManagerKPIs {
  const s = stats?.data || stats || {};
  const totalRooms = s.managed_rooms ?? 12;
  const occRate = s.occupancy_rate ?? 0;
  return {
    activeEmployees: s.active_employees ?? 6,
    activeEmployeesSub: 'جميع الأقسام',
    managedRooms: totalRooms,
    managedRoomsSub: `إشغال اليوم ${occRate}%`,
    generatedReports: s.audits_this_month ?? s.audits_total ?? 0,
    generatedReportsSub: 'هذا الشهر',
    managementTasks: s.decisions_this_month ?? 0,
    managementTasksSub: 'قرارات هذا الشهر',
  };
}

function mapApiActivityToItem(act: ApiMeActivity): ManagerActivityItem {
  let type: ManagerActivityItem['type'] = 'other';
  let tone: ManagerActivityItem['tone'] = 'green';
  let title = act.description;

  if (act.action === 'APPROVAL_DECISION') {
    type = 'payment';
    tone = 'green';
    title = 'قرار اعتماد إداري';
  } else if (act.action === 'PASSWORD_RESET') {
    type = 'maintenance';
    tone = 'gold';
    title = 'إعادة تعيين كلمة مرور';
  }

  let timeStr = '12:00';
  try {
    const d = new Date(act.created_at);
    timeStr = d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    timeStr = act.created_at;
  }

  return {
    id: act.id,
    type,
    title,
    description: act.description,
    time: timeStr,
    timestamp: act.created_at,
    tone,
  };
}

// ---------- Contract v1.2 Endpoints ----------

/**
 * GET /api/v1/auth/me
 */
export async function getManagerProfile(): Promise<ManagerProfile> {
  const res = await request<any>('/auth/me');
  return mapApiMeToProfile(res);
}

/**
 * PATCH /api/v1/auth/me
 * Payload: { full_name, phone, email }
 */
export async function updateManagerProfile(payload: EditProfilePayload): Promise<ManagerProfile> {
  const body: ApiUpdateMePayload = {
    full_name: payload.name.trim(),
    phone: payload.phone.trim(),
    email: payload.email.trim(),
  };

  const res = await request<ApiSingleResponse<ApiMeProfile> | ApiMeProfile>('/auth/me', {
    method: 'PATCH',
    body,
  });

  const profileData = 'data' in res && res.data ? res.data : (res as ApiMeProfile);
  return mapApiMeToProfile(profileData);
}

/**
 * POST /api/v1/auth/change-password
 * Payload: { current_password, new_password }
 */
export async function changeManagerPassword(
  payload: ChangePasswordPayload,
): Promise<{ success: boolean; message: string }> {
  const body: ApiChangePasswordPayload = {
    current_password: payload.currentPassword,
    new_password: payload.newPassword,
  };

  const res = await request<{ data?: { message?: string }; message?: string }>('/auth/change-password', {
    method: 'POST',
    body,
  });

  return {
    success: true,
    message: res.data?.message || res.message || 'Password changed successfully',
  };
}

/**
 * GET /api/v1/auth/me/stats
 */
export async function getManagerKPIs(): Promise<ManagerKPIs> {
  const res = await request<ApiSingleResponse<ApiMeStats> | ApiMeStats>('/auth/me/stats');
  const statsData = 'data' in res && res.data ? res.data : (res as ApiMeStats);
  return mapApiStatsToKPIs(statsData);
}

/**
 * GET /api/v1/auth/me/activities
 */
export async function getManagerActivities(): Promise<ManagerActivityItem[]> {
  const res = await request<ApiSingleResponse<ApiMeActivity[]> | ApiMeActivity[]>('/auth/me/activities');
  const list = 'data' in res && Array.isArray(res.data) ? res.data : (res as ApiMeActivity[]);
  return list.map(mapApiActivityToItem);
}

/** POST /auth/logout: kept in this feature so it doesn't import from features/auth (plan: no imports between features) */
export async function logoutRequest(): Promise<void> {
  await request<void>('/auth/logout', { method: 'POST' });
}
