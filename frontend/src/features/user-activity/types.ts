export interface UserActivity {
  id: number;
  userId: number | null;
  fullName: string | null;
  email: string | null;
  role: string | null;
  branchCode: string | null;
  branchName: string | null;
  action: string;
  description: string;
  ipAddress: string | null;
  createdAt: string;
}

export interface UserActivitySummary {
  today: number;
  signInsToday: number;
  documentActionsToday: number;
}

export interface UserActivityListResponse {
  data: UserActivity[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  summary: UserActivitySummary;
}

export interface UserActivityFilters {
  search?: string;
  action?: string;
  page?: number;
  limit?: number;
}

export const DEFAULT_ACTIVITY_PAGE = 1;
export const DEFAULT_ACTIVITY_PAGE_SIZE = 10;
export const ACTIVITY_PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

export const USER_ACTIVITY_ACTIONS = [
  { value: "SIGNED_IN", label: "Signed in" },
  { value: "SIGNED_OUT", label: "Signed out" },
  { value: "UPLOADED_DOCUMENT", label: "Document uploaded" },
  { value: "APPROVED_DOCUMENT", label: "Document approved" },
  { value: "REJECTED_DOCUMENT", label: "Document rejected" },
  { value: "SUBMITTED_CASH", label: "Cash submitted" },
  { value: "CREATED_USER", label: "User created" },
  { value: "UPDATED_USER", label: "User updated" },
  { value: "CHANGED_USER_STATUS", label: "Status changed" },
  { value: "DEACTIVATED_USER", label: "User deactivated" },
  { value: "REACTIVATED_USER", label: "User reactivated" },
  { value: "TRANSFERRED_USER", label: "Branch transfer" },
  { value: "RESET_PASSWORD", label: "Password reset" },
  { value: "REQUESTED_PASSWORD_RESET", label: "Password reset requested" },
] as const;
