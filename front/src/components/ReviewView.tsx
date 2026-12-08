import { useEffect, useState } from "react";
import { api, messageOf } from "../api";
import { useApp } from "../context";
import { formatDate } from "../format";
import type { MailView } from "../types";
import MailLink from "./MailLink";

export default function ReviewView() {
  const { version } = useApp();
  const [mails, setMails] = useState<MailView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .mails(true)
      .then((m) => {
        if (!alive) return;
        setMails(m);
        setError(null);
      })
      .catch((e) => alive && setError(messageOf(e)));
    return () => {
      alive = false;
    };
  }, [version]);

  return (
    <section>
      <div className="section-head">
        <h2>Mails à classer</h2>
      </div>
      <p className="muted">Messages ambigus ou sans code projet. Choisis le projet de rattachement.</p>
      {error && <p className="error">{error}</p>}
      {mails === null && !error && <p className="muted">Chargement…</p>}
      {mails?.length === 0 && <p className="muted">Rien à classer.</p>}
      <div className="list">{mails?.map((m) => <ReviewCard key={m.message_id} mail={m} />)}</div>
    </section>
  );
}

function ReviewCard({ mail }: { mail: MailView }) {
  const { projects, projectName, refresh } = useApp();
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const others = projects.filter((p) => !mail.candidate_project_ids.includes(p.id));

  async function assign(projectId: string) {
    setBusy(true);
    setError(null);
    try {
      await api.assignMail(mail.message_id, projectId);
      refresh();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <article className="card">
      <h3><MailLink id={mail.message_id} label={mail.subject} /></h3>
      <p className="sub">{mail.sender} · {formatDate(mail.received_at)}</p>
      <p className="excerpt">{mail.body.length > 240 ? mail.body.slice(0, 240) + "…" : mail.body}</p>

      <div className="assign">
        {mail.candidate_project_ids.length > 0 && <span className="muted">Projets possibles :</span>}
        {mail.candidate_project_ids.map((id) => (
          <button key={id} className="primary" disabled={busy} onClick={() => assign(id)}>
            {projectName(id)}
          </button>
        ))}
        {others.length > 0 && (
          <>
            <select value={other} onChange={(e) => setOther(e.target.value)} aria-label="Autre projet">
              <option value="">Autre projet…</option>
              {others.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <button disabled={busy || !other} onClick={() => assign(other)}>Affecter</button>
          </>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </article>
  );
}
