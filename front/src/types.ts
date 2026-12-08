// Types alignés sur openapi.json v0.1.1
export type ActionStatus = "todo" | "waiting" | "done";
export type DeadlineStatus = "on_track" | "overdue" | "closed";
export type Priority = "high" | "normal" | "none";
export type NextStep = "follow_up" | "confirm_completion" | null;

export interface ActionView {
  id: string;
  project_id: string;
  title: string;
  kind: string;
  owner: string;
  waiting_on: string | null;
  status: ActionStatus;
  due_at: string;
  deadline_status: DeadlineStatus;
  priority: Priority;
  priority_reason: string;
  next_step: NextStep;
  source_mail_id: string;
  closure_candidate_mail_id: string | null;
  closure_mail_id: string | null;
  estimated_minutes: number;
  actual_minutes: number | null;
}

export interface Decision {
  text: string;
  source_mail_id: string;
}

export interface MailInput {
  message_id: string;
  subject: string;
  body: string;
  sender: string;
  thread_id?: string | null;
  received_at?: string | null;
}

export interface MailView extends MailInput {
  project_id: string | null;
  candidate_project_ids: string[];
  classification_status: "classified" | "review";
}

export interface ProjectView {
  id: string;
  name: string;
  decisions: Decision[];
  mails: MailView[];
  actions: ActionView[];
}
