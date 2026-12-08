import { useEffect, useState } from "react";
import { api, messageOf } from "../api";
import { useApp } from "../context";
import { toneOf } from "../format";
import type { ActionView } from "../types";
import ActionCard from "./ActionCard";

export default function ActionsView() {
  const { version } = useApp();
  const [includeDone, setIncludeDone] = useState(false);
  const [actions, setActions] = useState<ActionView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .actions(includeDone)
      .then((a) => {
        if (!alive) return;
        setActions(a);
        setError(null);
      })
      .catch((e) => alive && setError(messageOf(e)));
    return () => {
      alive = false;
    };
  }, [includeDone, version]);

  const overdue = actions?.filter((a) => toneOf(a) === "red").length ?? 0;

  return (
    <section>
      <div className="section-head">
        <h2>
          Actions {includeDone ? "" : "ouvertes"}
          {overdue > 0 && <span className="alert">{overdue} en retard</span>}
        </h2>
        <label className="toggle">
          <input type="checkbox" checked={includeDone} onChange={(e) => setIncludeDone(e.target.checked)} />
          Inclure les actions terminées
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      {actions === null && !error && <p className="muted">Chargement…</p>}
      {actions?.length === 0 && <p className="muted">Aucune action.</p>}
      <div className="list">
        {/* L'API renvoie les actions déjà triées par échéance. */}
        {actions?.map((a) => <ActionCard key={a.id} action={a} />)}
      </div>
    </section>
  );
}
