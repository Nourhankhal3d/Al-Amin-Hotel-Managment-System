import { request } from '../../../core/api/apiClient';

export interface SubManagerProfileData {
  name: string;
  email: string;
  phone: string;
  role: string;
  department: string;
  stats: {
    managedEmployees: number;
    managedRooms: number;
    managedFloors: number;
    reportsCreated: number;
    managementTasks: {
      total: number;
      completed: number;
    };
  };
}

export const subManagerProfileQueryKeys = {
  all: ['submanager-profile'] as const,
  profile: () => [...subManagerProfileQueryKeys.all, 'profile'] as const,
};

export function getSubManagerProfile(): Promise<SubManagerProfileData> {
  return request<SubManagerProfileData>('/sub-manager/profile');
}
