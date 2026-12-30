/** The app's calls to /school (api-server routes/school.ts). */
import { apiJson } from '@/services/apiClient';
import type { ActivityCounts, SchoolPeriod, SchoolWaiting } from '@/services/schoolFollowUp';

export type MySchool = {
  waiting?: SchoolWaiting | null;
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

/** The sidebar row reads /school/me through react-query (it is not inside a screen). */
export const MY_SCHOOL_QUERY_KEY = ['school', 'me'] as const;

export type TeacherActivity = {
  id: string; firstName: string; lastName: string; isManager: boolean;
  gradeIds: string[]; subjectIds: string[]; counts: ActivityCounts;
};
export type SchoolActivity = { period: SchoolPeriod; fromDay: string; teachers: TeacherActivity[] };
export type PublishedItem = {
  kind: 'exam' | 'homework' | 'material' | 'resource';
  id: string; title: string; at: string;
  gradeId: string | null; subjectId: string | null; className: string | null;
};
export type TeacherOverview = {
  teacher: { id: string; firstName: string; lastName: string };
  period: SchoolPeriod; fromDay: string; counts: ActivityCounts;
  classes: { id: string; name: string; nameAr: string; gradeId: string; subjectIds: string[] }[];
  published: PublishedItem[];
};

export const getSchoolActivity = (schoolId: string, period: SchoolPeriod) =>
  apiJson<SchoolActivity>(`/school/${schoolId}/activity?period=${period}`);
export const getTeacherOverview = (schoolId: string, teacherId: string, period: SchoolPeriod) =>
  apiJson<TeacherOverview>(`/school/${schoolId}/teachers/${teacherId}?period=${period}`);

export type ReviewKind = 'evaluation' | 'homework' | 'saved_material' | 'class_resource' | 'teaching_plan';
export type ReviewStatus = 'pending' | 'commented' | 'approved';
export type ReviewSummary = {
  id: string; sourceKind: ReviewKind; sourceId: string; title: string; gradeId: string; subjectId: string;
  origin: 'teacher_sent' | 'manager_opened'; status: ReviewStatus; teacherNote: string;
  teacherId: string | null; teacherName: string; formerTeacher: boolean;
  createdAt: string; sourceUpdatedAt: string; approvedAt: string | null; commentCount: number;
};
export type ReviewComment = { id: string; side: 'teacher' | 'manager'; authorName: string; body: string; createdAt: string };
export type ReviewDetail = ReviewSummary & {
  snapshot: Record<string, unknown>; comments: ReviewComment[]; stale: boolean | null;
  viewer: 'manager' | 'teacher'; canComment: boolean; canApprove: boolean;
};

export const sendForReviewApi = (kind: ReviewKind, sourceId: string, note?: string) =>
  apiJson<{ review: ReviewSummary; created: boolean }>('/school/reviews', post({ kind, sourceId, note: note ?? '' }));
export const getMyReviews = () => apiJson<{ items: ReviewSummary[] }>('/school/reviews/mine');
export const getReview = (id: string) => apiJson<ReviewDetail>(`/school/reviews/${id}`);
export const commentOnReview = (id: string, body: string) =>
  apiJson<{ review: ReviewSummary; comment: ReviewComment }>(`/school/reviews/${id}/comments`, post({ body }));
export const approveReview = (id: string) => apiJson<{ review: ReviewSummary }>(`/school/reviews/${id}/approve`, post());
export const listSchoolReviews = (schoolId: string, status: ReviewStatus) =>
  apiJson<{ status: ReviewStatus; items: ReviewSummary[] }>(`/school/${schoolId}/reviews?status=${status}`);
export const openPublished = (schoolId: string, teacherId: string, kind: ReviewKind, sourceId: string) =>
  apiJson<{ review: ReviewSummary; created: boolean }>(`/school/${schoolId}/teachers/${teacherId}/reviews`, post({ kind, sourceId }));

export type AppraisalRating = { criterion: string; rating: number; note: string };
export type AppraisalSummary = {
  id: string; schoolId: string; teacherId: string | null; teacherName: string; managerName: string;
  status: 'draft' | 'final'; criteriaVersion: number; ratedCount: number; average: number | null;
  finalisedAt: string | null; createdAt: string; updatedAt: string;
  supersedesId: string | null; supersededById: string | null; supersededByStatus: 'draft' | 'final' | null; former: boolean;
};
export type AppraisalDetail = AppraisalSummary & {
  ratings: AppraisalRating[]; overallComment: string; viewer: 'manager' | 'teacher'; canEdit: boolean; canFinalise: boolean;
};

export const createAppraisal = (schoolId: string, teacherId: string, supersedesId?: string) =>
  apiJson<{ appraisal: AppraisalDetail }>(`/school/${schoolId}/teachers/${teacherId}/appraisals`, post(supersedesId ? { supersedesId } : undefined));
export const getAppraisal = (id: string) => apiJson<{ appraisal: AppraisalDetail }>(`/school/appraisals/${id}`);
export const saveAppraisal = (id: string, body: { ratings?: AppraisalRating[]; overallComment?: string }) =>
  apiJson<{ appraisal: AppraisalDetail }>(`/school/appraisals/${id}`, { method: 'PUT', body: JSON.stringify(body) });
export const finaliseAppraisal = (id: string) => apiJson<{ appraisal: AppraisalDetail }>(`/school/appraisals/${id}/finalise`, post());
export const listTeacherAppraisals = (schoolId: string, teacherId: string) =>
  apiJson<{ items: AppraisalSummary[] }>(`/school/${schoolId}/teachers/${teacherId}/appraisals`);
export const listMyAppraisals = () => apiJson<{ items: AppraisalSummary[] }>('/school/appraisals/mine');
