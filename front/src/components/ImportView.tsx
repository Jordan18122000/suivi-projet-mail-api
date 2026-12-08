import { useState } from "react";
import { api, messageOf } from "../api";
import { useApp } from "../context";
import type { MailInput, MailView } from "../types";
import MailLink from "./MailLink";

const TEMPLATE: MailInput = {
  message_id: "",
  subject: "",
  body: "",
  sender: "",
  thread_id: null,
  received_at: null,
};

export default function ImportView() {
  const { refresh, projectName } = useApp();
  const [text, setText] = useState(JSON.stringify(TEMPLATE, null, 2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ mail: MailView; created: boolean } | null>(null);

  async function submit() {
    setError(null);
    setResult(null);
    let mail: MailInput;
    try {
      mail = JSON.parse(text);
    } catch {
      setError("JSON invalide.");
      return;
    }
    setBusy(true);
    try {
      const r = await api.importMail(mail);
      setResult(r);
      refresh();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="section-head">
        <h2>Importer un mail</h2>
        <label className="file">
          Charger un fichier JSON
          <input
            type="file"
            accept="application/json,.json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setText(await f.text());
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p className="muted">
        Format attendu par <code>POST /mails</code>. Pour la démo, charge <code>examples/plan-recu.json</code>.
      </p>
      <textarea spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} rows={14} />
      <div className="row">
        <button className="primary" disabled={busy} onClick={submit}>Importer</button>
      </div>

      {error && <p className="error">{error}</p>}
      {result && (
        <div className="card result">
          <p>
            <strong>{result.created ? "Mail enregistré." : "Mail déjà enregistré pour ce message_id."}</strong>{" "}
            <MailLink id={result.mail.message_id} label={result.mail.subject} />
          </p>
          {result.mail.classification_status === "classified" ? (
            <p>Rattaché au projet <strong>{projectName(result.mail.project_id)}</strong>.</p>
          ) : (
            <p>
              Envoyé en revue manuelle
              {result.mail.candidate_project_ids.length > 0 &&
                ` (projets possibles : ${result.mail.candidate_project_ids.map(projectName).join(", ")})`}
              . Voir l’onglet « À classer ».
            </p>
          )}
        </div>
      )}
    </section>
  );
}
