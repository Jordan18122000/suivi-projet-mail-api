import type { ActionStatus, ActionView, Priority } from "./types";

export const STATUS_LABEL: Record<ActionStatus, string> = {
  todo: "À faire",
  waiting: "En attente",
  done: "Terminée",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: "Priorité haute",
  normal: "Priorité normale",
  none: "",
};

/**
 * Couleur d'une action. Le rouge prime (échéance dépassée), puis l'orange
 * pour une action en attente d'un tiers, sinon vert. Les actions terminées
 * (status done, deadline_status closed) sont neutres.
 */
export type Tone = "red" | "orange" | "green" | "neutral";
export function toneOf(a: ActionView): Tone {
  if (a.status === "done" || a.deadline_status === "closed") return "neutral";
  if (a.deadline_status === "overdue") return "red";
  if (a.status === "waiting") return "orange";
  return "green";
}

// Les dates de l'API incluent le fuseau : on les affiche dans le fuseau du navigateur.
const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFmt.format(new Date(iso)) : "—";
}

const DAY = 86_400_000;
export function relativeDue(iso: string, now = Date.now()): string {
  const days = Math.round((new Date(iso).getTime() - now) / DAY);
  if (days === 0) return "aujourd’hui";
  const n = Math.abs(days);
  const unit = n > 1 ? "jours" : "jour";
  return days < 0 ? `dépassée de ${n} ${unit}` : `dans ${n} ${unit}`;
}

export function formatMinutes(m: number | null): string {
  if (m == null) return "—";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, "0")}` : `${h} h`;
}
