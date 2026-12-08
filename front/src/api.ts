import type { ActionView, MailInput, MailView, ProjectView } from "./types";

export const API_URL = (import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Transforme une réponse d'erreur (BusinessError ou HTTPValidationError) en message lisible. */
function errorMessage(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d: { loc?: unknown[]; msg?: string }) => {
        const field = (d.loc ?? []).filter((p) => p !== "body").join(".");
        return field ? `${field} : ${d.msg}` : d.msg;
      })
      .join(" ; ");
  }
  return `Erreur ${status}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<{ data: T; status: number }> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    throw new ApiError(0, `API injoignable (${API_URL}). Le backend est-il lancé ?`);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(res.status, body));
  return { data: body as T, status: res.status };
}

const enc = encodeURIComponent;

export const api = {
  projects: async () => (await request<ProjectView[]>("/projects")).data,

  actions: async (includeDone: boolean) =>
    (await request<ActionView[]>(`/actions?include_done=${includeDone}`)).data,

  mails: async (reviewOnly: boolean) =>
    (await request<MailView[]>(`/mails?review_only=${reviewOnly}`)).data,

  /** created = true si 201, false si le message_id existait déjà (200). */
  importMail: async (mail: MailInput) => {
    const { data, status } = await request<MailView>("/mails", {
      method: "POST",
      body: JSON.stringify(mail),
    });
    return { mail: data, created: status === 201 };
  },

  assignMail: async (messageId: string, projectId: string | null) =>
    (
      await request<MailView>(`/mails/${enc(messageId)}/project`, {
        method: "PATCH",
        body: JSON.stringify({ project_id: projectId }),
      })
    ).data,

  confirmCompletion: async (actionId: string, mailId: string) =>
    (
      await request<ActionView>(`/actions/${enc(actionId)}/confirm-completion`, {
        method: "POST",
        body: JSON.stringify({ mail_id: mailId }),
      })
    ).data,

  recordTime: async (actionId: string, minutes: number) =>
    (
      await request<ActionView>(`/actions/${enc(actionId)}/actual-time`, {
        method: "PATCH",
        body: JSON.stringify({ minutes }),
      })
    ).data,
};

export function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
