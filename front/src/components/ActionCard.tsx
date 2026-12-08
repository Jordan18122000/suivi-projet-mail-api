import { useState } from "react";
import { api, messageOf } from "../api";
import { useApp } from "../context";
import { PRIORITY_LABEL, STATUS_LABEL, formatDate, formatMinutes, relativeDue, toneOf } from "../format";
import type { ActionView } from "../types";
import MailLink from "./MailLink";

export default function ActionCard({ action, showProject = true }: { action: ActionView; showProject?: boolean }) {
  const { refresh, projectName } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const tone = toneOf(action);
  const done = action.status === "done";

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (ok) setNotice(ok);
      refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`card action tone-${tone}`}>
      <div className="action-head">
        <div>
          <h3>{action.title}</h3>
          <p className="sub">
            {showProject && <>{projectName(action.project_id)} · </>}
            {action.kind} · Responsable : <strong>{action.owner}</strong>
          </p>
        </div>
        <div className="badges">
          <span className={`badge status-${action.status}`}>{STATUS_LABEL[action.status]}</span>
          {action.priority !== "none" && (
            <span className={`badge prio-${action.priority}`} title={action.priority_reason}>
              {PRIORITY_LABEL[action.priority]}
            </span>
          )}
        </div>
      </div>

      {action.status === "waiting" && action.waiting_on && (
        <p className="waiting">En attente de <strong>{action.waiting_on}</strong></p>
      )}

      <dl className="facts">
        <dt>Échéance</dt>
        <dd>
          {formatDate(action.due_at)}
          {!done && <span className={`due due-${tone}`}> · {relativeDue(action.due_at)}</span>}
        </dd>
        {action.priority_reason && (<><dt>Motif</dt><dd>{action.priority_reason}</dd></>)}
        <dt>Origine</dt>
        <dd><MailLink id={action.source_mail_id} /></dd>
        {action.closure_mail_id && (<><dt>Clôture</dt><dd><MailLink id={action.closure_mail_id} /></dd></>)}
      </dl>

      {action.next_step === "follow_up" && <FollowUp action={action} />}

      {action.next_step === "confirm_completion" && action.closure_candidate_mail_id && (
        <div className="next confirm">
          <p>
            Réponse reçue, à vérifier : <MailLink id={action.closure_candidate_mail_id} />
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(() => api.confirmCompletion(action.id, action.closure_candidate_mail_id!), "Action clôturée.")
            }
          >
            Confirmer la clôture
          </button>
        </div>
      )}

      <TimeForm action={action} busy={busy} onSave={(m) => run(() => api.recordTime(action.id, m), "Temps enregistré.")} />

      {error && <p className="error">{error}</p>}
      {notice && <p className="ok">{notice}</p>}
    </article>
  );
}

function FollowUp({ action }: { action: ActionView }) {
  const [copied, setCopied] = useState(false);
  const who = action.waiting_on ?? "l’interlocuteur";
  const draft =
    `Bonjour,\n\nSauf erreur de ma part, nous n’avons pas encore reçu : ${action.title.toLowerCase()}. ` +
    `L’échéance était fixée au ${formatDate(action.due_at)}.\n` +
    `Pouvez-vous nous indiquer quand nous pourrons en disposer ?\n\nMerci,\n${action.owner}`;

  return (
    <div className="next follow">
      <p>Relance suggérée auprès de <strong>{who}</strong>.</p>
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(draft);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Brouillon copié ✓" : "Copier un brouillon de relance"}
      </button>
    </div>
  );
}

function TimeForm({ action, busy, onSave }: { action: ActionView; busy: boolean; onSave: (m: number) => void }) {
  const [value, setValue] = useState(action.actual_minutes?.toString() ?? "");
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 1 && n <= 1440;

  return (
    <form
      className="time"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave(n);
      }}
    >
      <span>
        Temps estimé <strong>{formatMinutes(action.estimated_minutes)}</strong> · réel{" "}
        <strong>{formatMinutes(action.actual_minutes)}</strong>
      </span>
      <label>
        <span className="sr-only">Temps réel en minutes</span>
        <input
          type="number"
          min={1}
          max={1440}
          step={1}
          placeholder="min"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <button type="submit" disabled={busy || !valid}>
        {action.actual_minutes == null ? "Saisir" : "Corriger"}
      </button>
    </form>
  );
}
