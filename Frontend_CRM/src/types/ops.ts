export type JobStatus = "pending" | "running" | "succeeded" | "failed";

export type PortalExportStatus =
  "pending" | "syncing" | "synced" | "error" | "disabled";

export type NotificationType =
  | "lead"
  | "match"
  | "appointment"
  | "task"
  | "contract"
  | "valuation"
  | "system";

export type Notification = {
  id: number;
  user: number;
  type: NotificationType | string;
  title: string;
  body: string;
  link_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  scheduled_at?: string | null;
};

export type AuditLog = {
  id: number;
  actor: number | null;
  actor_label?: string;
  action: string;
  model_name: string;
  object_id: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
  ip_address: string | null;
};
