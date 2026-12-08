import { useState } from "react";
import { api, messageOf } from "../api";
import { useApp } from "../context";
import { formatDate } from "../format";
import type { MailView } from "../types";
import ActionCard from "./ActionCard";
import MailLink from "./MailLink";

export default function ProjectsView() {
  const { projects } = useApp();
  const [selected, setSelected] = useState<string | null>(null);
  const project = projects.find((p) => p.id === selected) ?? projects[0];

  if (!project) return <p className="muted">Aucun projet.</p>;

  const open = project.actions.filter((a) => a.status !== "done");
  const done = project.actions.filter((a) => a.status === "done");

  return (
    <section className="projects">
      <aside>
        {projects.map((p) => (
          <button
            key={p.id}
            className={p.id === project.id ? "project-tab active" : "project-tab"}
            onClick={() => setSelected(p.id)}
          >
            <strong>{p.name}</strong>
            <span className="muted">{p.id} · {p.actions.filter((a) => a.status !== "done").length} ouvertes</span>
          </button>
        ))}
      </aside>

      <div className="project-body">
        <h2>{project.name}</h2>

        <h3 className="block-title">Décisions</h3>
        {project.decisions.length === 0 ? (
          <p className="muted">Aucune décision.</p>
        ) : (
          <ul className="decisions">
            {project.decisions.map((d, i) => (
              <li key={i}>
                {d.text} <MailLink id={d.source_mail_id} label="source" />
              </li>
            ))}
          </ul>
        )}

        <h3 className="block-title">Actions ouvertes</h3>
        {open.length === 0 && <p className="muted">Aucune action ouverte.</p>}
        <div className="list">{open.map((a) => <ActionCard key={a.id} action={a} showProject={false} />)}</div>

        {done.length > 0 && (
          <>
            <h3 className="block-title">Historique</h3>
            <div className="list">{done.map((a) => <ActionCard key={a.id} action={a} showProject={false} />)}</div>
          </>
        )}

        <h3 className="block-title">Mails ({project.mails.length})</h3>
        <ul className="mails">
          {project.mails.map((m) => <ProjectMail key={m.message_id} mail={m} />)}
        </ul>
      </div>
    </section>
  );
}

function ProjectMail({ mail }: { mail: MailView }) {
  const { refresh } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <li>
      <div className="mail-line">
        <MailLink id={mail.message_id} label={mail.subject} />
        <span className="muted">{mail.sender} · {formatDate(mail.received_at)}</span>
        <button
          className="ghost small"
          disabled={busy}
          title="Retirer ce mail du projet et le renvoyer en revue manuelle"
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await api.assignMail(mail.message_id, null);
              refresh();
            } catch (e) {
              // 409 : le mail justifie une action du projet, il ne peut pas être retiré.
              setError(messageOf(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Renvoyer en revue
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </li>
  );
}
