import { createContext, useContext } from "react";
import type { MailView, ProjectView } from "./types";

export interface AppCtx {
  /** Incrémenté après chaque écriture : les vues rechargent leurs données. */
  version: number;
  refresh: () => void;
  mails: Map<string, MailView>;
  projects: ProjectView[];
  projectName: (id: string | null) => string;
  openMail: (messageId: string) => void;
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp hors du fournisseur");
  return ctx;
}
