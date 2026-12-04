/** The app's calls to /school (api-server routes/school.ts). */
import { apiJson } from '@/services/apiClient';

export type MySchool = {
  school: { id: string; name: string } | null;
  pending: { schoolName: string; createdAt: string } | null;
  managesSchoolIds: string[];
};
export type JoinRequest = { id: string; teacherId: string; firstName: string; lastName: string; email: string | null; createdAt: string };
export type SchoolTeacher = { id: string; firstName: string; lastName: string; email: string | null; isManager: boolean };

const post = (body?: unknown): RequestInit =>
  body === undefined ? { method: 'POST' } : { method: 'POST', body: JSON.stringify(body) };

export const getMySchool = () => apiJson<MySchool>('/school/me');
export const askToJoin = (code: string) => apiJson<{ pending: MySchool['pending'] }>('/school/join', post({ code }));
export const withdrawJoin = () => apiJson<{ ok: true }>('/school/join', { method: 'DELETE' });
export const leaveSchool = () => apiJson<{ ok: true }>('/school/leave', post());

export const listRequests = (schoolId: string) => apiJson<{ items: JoinRequest[] }>(`/school/${schoolId}/requests`);
export const approveRequest = (schoolId: string, id: string) => apiJson<{ ok: true }>(`/school/${schoolId}/requests/${id}/approve`, post());
export const rejectRequest = (schoolId: string, id: string) => apiJson<{ ok: true }>(`/school/${schoolId}/requests/${id}/reject`, post());
export const listTeachers = (schoolId: string) =>
  apiJson<{ school: { id: string; name: string }; items: SchoolTeacher[] }>(`/school/${schoolId}/teachers`);
export const removeTeacher = (schoolId: string, teacherId: string) =>
  apiJson<{ ok: true }>(`/school/${schoolId}/teachers/${teacherId}`, { method: 'DELETE' });
export const addManager = (schoolId: string, userId: string) => apiJson<{ ok: true }>(`/school/${schoolId}/managers`, post({ userId }));
export const removeManager = (schoolId: string, userId: string) =>
  apiJson<{ ok: true }>(`/school/${schoolId}/managers/${userId}`, { method: 'DELETE' });
export const getSchoolCode = (schoolId: string) => apiJson<{ code: string }>(`/school/${schoolId}/code`);
export const rotateSchoolCode = (schoolId: string) => apiJson<{ code: string }>(`/school/${schoolId}/code`, post());
