import { useCallback, useEffect, useMemo, useState } from "react";
import { api, messageOf } from "./api";
import { Ctx, type AppCtx } from "./context";
import type { MailView, ProjectView } from "./types";
import ActionsView from "./components/ActionsView";
import ProjectsView from "./components/ProjectsView";
import ReviewView from "./components/ReviewView";
import ImportView from "./components/ImportView";
import MailDialog from "./components/MailDialog";

type Tab = "actions" | "projects" | "review" | "import";

export default function App() {
  const [tab, setTab] = useState<Tab>("actions");
  const [version, setVersion] = useState(0);
  const [mails, setMails] = useState<MailView[]>([]);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [openMailId, setOpenMailId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let alive = true;
    Promise.all([api.mails(false), api.projects()])
      .then(([m, p]) => {
        if (!alive) return;
        setMails(m);
        setProjects(p);
        setError(null);
      })
      .catch((e) => alive && setError(messageOf(e)));
    return () => {
      alive = false;
    };
  }, [version]);

  const ctx: AppCtx = useMemo(() => {
    const byId = new Map(mails.map((m) => [m.message_id, m]));
    const names = new Map(projects.map((p) => [p.id, p.name]));
    return {
      version,
      refresh,
      mails: byId,
      projects,
      projectName: (id) => (id ? names.get(id) ?? id : "Sans projet"),
      openMail: setOpenMailId,
    };
  }, [version, refresh, mails, projects]);

  const reviewCount = mails.filter((m) => m.classification_status === "review").length;

  return (
    <Ctx.Provider value={ctx}>
      <header className="topbar">
        <h1>Suivi projet mail</h1>
        <nav>
          <TabButton current={tab} value="actions" onSelect={setTab}>Actions</TabButton>
          <TabButton current={tab} value="projects" onSelect={setTab}>Projets</TabButton>
          <TabButton current={tab} value="review" onSelect={setTab}>
            À classer {reviewCount > 0 && <span className="count">{reviewCount}</span>}
          </TabButton>
          <TabButton current={tab} value="import" onSelect={setTab}>Importer un mail</TabButton>
        </nav>
        <button className="ghost" onClick={refresh} title="Recharger les données">↻ Actualiser</button>
      </header>

      <main>
        {error && <p className="error banner">{error}</p>}
        {tab === "actions" && <ActionsView />}
        {tab === "projects" && <ProjectsView />}
        {tab === "review" && <ReviewView />}
        {tab === "import" && <ImportView />}
      </main>

      {openMailId && <MailDialog messageId={openMailId} onClose={() => setOpenMailId(null)} />}
    </Ctx.Provider>
  );
}

function TabButton(props: {
  current: Tab;
  value: Tab;
  onSelect: (t: Tab) => void;
  children: React.ReactNode;
}) {
  const active = props.current === props.value;
  return (
    <button
      className={active ? "tab active" : "tab"}
      aria-current={active ? "page" : undefined}
      onClick={() => props.onSelect(props.value)}
    >
      {props.children}
    </button>
  );
}
