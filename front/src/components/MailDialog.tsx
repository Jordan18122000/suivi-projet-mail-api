import { useEffect } from "react";
import { useApp } from "../context";
import { formatDate } from "../format";

export default function MailDialog({ messageId, onClose }: { messageId: string; onClose: () => void }) {
  const { mails, projectName } = useApp();
  const mail = mails.get(messageId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <button className="close ghost" onClick={onClose} aria-label="Fermer">✕</button>
        {mail ? (
          <>
            <h2>{mail.subject}</h2>
            <dl className="meta">
              <dt>De</dt><dd>{mail.sender}</dd>
              <dt>Reçu</dt><dd>{formatDate(mail.received_at)}</dd>
              <dt>Projet</dt>
              <dd>{mail.classification_status === "review" ? "À classer" : projectName(mail.project_id)}</dd>
              {mail.thread_id && (<><dt>Fil</dt><dd><code>{mail.thread_id}</code></dd></>)}
              <dt>Identifiant</dt><dd><code>{mail.message_id}</code></dd>
            </dl>
            <pre className="body">{mail.body}</pre>
          </>
        ) : (
          <p>
            Le mail <code>{messageId}</code> n’est pas dans la liste renvoyée par <code>GET /mails</code>.
          </p>
        )}
      </div>
    </div>
  );
}
