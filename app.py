import os
import re
import sqlite3
from contextlib import asynccontextmanager, closing, contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import median
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints

@asynccontextmanager
async def lifespan(app: FastAPI):
    seed()
    yield


app = FastAPI(title="Suivi Projet Mail API", version="0.1.1", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "SPM_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(","),
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type"],
)
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
PROJECTS = {"ATLAS": "Atlas", "ORION": "Orion"}
PLAN_RECEIVED = re.compile(
    r"\b(?:voici le plan|plan (?:est )?en pièce jointe|vous trouverez le plan)\b",
    re.IGNORECASE,
)


class Mail(BaseModel):
    message_id: Text
    subject: Text
    body: Text
    sender: Text
    thread_id: Text | None = None
    received_at: AwareDatetime | None = None


class Assignment(BaseModel):
    project_id: Text | None


class ActualTime(BaseModel):
    minutes: int = Field(strict=True, gt=0, le=1440)


class BusinessError(BaseModel):
    detail: str


class MailView(Mail):
    project_id: str | None
    candidate_project_ids: list[str]
    classification_status: Literal["classified", "review"]


class ActionView(BaseModel):
    id: str
    project_id: str
    title: str
    kind: str
    owner: str
    waiting_on: str | None
    status: Literal["todo", "waiting", "done"]
    due_at: AwareDatetime
    deadline_status: Literal["on_track", "overdue", "closed"]
    priority: Literal["high", "normal", "none"]
    priority_reason: str
    next_step: Literal["follow_up", "confirm_completion"] | None
    source_mail_id: str
    closure_candidate_mail_id: str | None
    closure_mail_id: str | None
    estimated_minutes: int
    actual_minutes: int | None


class Decision(BaseModel):
    text: str
    source_mail_id: str


class ProjectView(BaseModel):
    id: str
    name: str
    decisions: list[Decision]
    mails: list[MailView]
    actions: list[ActionView]


@contextmanager
def database():
    path = Path(os.getenv("SPM_DB", "data/demo.sqlite3"))
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        yield db


def now():
    return datetime.now(timezone.utc)


def insert_mail(db, mail, project_id, candidates):
    db.execute(
        """INSERT INTO mails VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            mail.message_id, mail.subject, mail.body, mail.sender,
            mail.thread_id, (mail.received_at or now()).astimezone(timezone.utc).isoformat(),
            project_id, ",".join(candidates),
        ),
    )


def seed():
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS mails (
            message_id TEXT PRIMARY KEY, subject TEXT, body TEXT, sender TEXT,
            thread_id TEXT, received_at TEXT, project_id TEXT, candidates TEXT
        )""")
        db.execute("""CREATE TABLE IF NOT EXISTS actions (
            id TEXT PRIMARY KEY, project_id TEXT, title TEXT, kind TEXT,
            owner TEXT, waiting_on TEXT, due_at TEXT,
            source_mail_id TEXT REFERENCES mails(message_id),
            closure_mail_id TEXT REFERENCES mails(message_id),
            default_minutes INTEGER, actual_minutes INTEGER
        )""")
        if db.execute("SELECT 1 FROM actions LIMIT 1").fetchone():
            return {"seeded": False}
        start = now()
        for action_id, project, title, kind, owner, contact, days, minutes, body in [
            ("atlas-plan", "ATLAS", "Recevoir le plan fournisseur", "relance",
             "Léa", "plans@fournisseur.example", -2, 10,
             "Nous vous transmettrons le plan de montage à la date convenue."),
            ("atlas-devis", "ATLAS", "Envoyer le devis révisé", "devis",
             "Hugo", None, 2, 45, "Le périmètre est validé. Hugo prépare le devis révisé."),
            ("orion-validation", "ORION", "Obtenir la validation client", "validation",
             "Léa", "validation@client.example", 3, 15,
             "La version B est retenue pour revue. Nous attendons votre validation."),
        ]:
            mail_id = f"{action_id}-initial"
            insert_mail(db, Mail(
                message_id=mail_id, subject=f"[{project}] {title}", body=body,
                sender=contact or "hugo@equipe.example", thread_id=action_id,
                received_at=start - timedelta(days=4),
            ), project, [project])
            db.execute(
                "INSERT INTO actions VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)",
                (action_id, project, title, kind, owner, contact,
                 (start + timedelta(days=days)).isoformat(), mail_id, minutes),
            )
    return {"seeded": True}


def mail_view(row):
    fields = dict(row)
    fields["candidate_project_ids"] = row["candidates"].split(",") if row["candidates"] else []
    fields["classification_status"] = "classified" if row["project_id"] else "review"
    return MailView(**fields)


def closure_candidate(db, action):
    if action["id"] != "atlas-plan" or action["closure_mail_id"]:
        return None
    source = db.execute(
        "SELECT * FROM mails WHERE message_id = ?", (action["source_mail_id"],)
    ).fetchone()
    mails = db.execute(
        """SELECT * FROM mails WHERE project_id = ? AND thread_id = ?
           AND lower(sender) = ? AND received_at > ?
           ORDER BY received_at DESC, message_id""",
        (action["project_id"], source["thread_id"], action["waiting_on"], source["received_at"]),
    )
    return next(
        (mail["message_id"] for mail in mails if PLAN_RECEIVED.search(mail["body"])), None
    )


def action_view(db, row, reference):
    candidate = closure_candidate(db, row)
    done = row["closure_mail_id"] is not None
    overdue = not done and datetime.fromisoformat(row["due_at"]) < reference
    samples = db.execute(
        """SELECT actual_minutes FROM actions
           WHERE kind = ? AND id != ? AND actual_minutes IS NOT NULL""",
        (row["kind"], row["id"]),
    ).fetchall()
    return ActionView(
        **dict(row),
        status="done" if done else "waiting" if row["waiting_on"] else "todo",
        deadline_status="closed" if done else "overdue" if overdue else "on_track",
        priority="none" if done else "high" if overdue else "normal",
        priority_reason=(
            "Action clôturée" if done else "Échéance dépassée" if overdue
            else "Échéance à venir"
        ),
        next_step="confirm_completion" if candidate else
        "follow_up" if overdue and row["waiting_on"] else None,
        closure_candidate_mail_id=candidate,
        estimated_minutes=round(median([sample[0] for sample in samples]))
        if samples else row["default_minutes"],
    )


@app.get("/projects", response_model=list[ProjectView])
def projects():
    reference = now()
    with database() as db:
        db.execute("BEGIN")
        decisions = {
            "ATLAS": [Decision(text="Périmètre du devis validé.", source_mail_id="atlas-devis-initial")],
            "ORION": [Decision(text="Version B retenue pour revue.", source_mail_id="orion-validation-initial")],
        }
        return [
            ProjectView(
                id=project, name=name, decisions=decisions[project],
                mails=[mail_view(row) for row in db.execute(
                    "SELECT * FROM mails WHERE project_id = ? ORDER BY received_at DESC, message_id",
                    (project,),
                )],
                actions=[action_view(db, row, reference) for row in db.execute(
                    "SELECT * FROM actions WHERE project_id = ? ORDER BY due_at, id", (project,)
                )],
            )
            for project, name in PROJECTS.items()
        ]


@app.get("/actions", response_model=list[ActionView])
def actions(include_done: bool = False):
    reference = now()
    with database() as db:
        db.execute("BEGIN")
        rows = db.execute("SELECT * FROM actions ORDER BY due_at, id")
        return [action_view(db, row, reference) for row in rows
                if include_done or not row["closure_mail_id"]]


@app.get("/mails", response_model=list[MailView])
def mails(review_only: bool = False):
    with database() as db:
        rows = db.execute("SELECT * FROM mails ORDER BY received_at DESC, message_id")
        return [mail_view(row) for row in rows if not review_only or not row["project_id"]]


@app.post(
    "/mails", response_model=MailView, status_code=201,
    responses={
        201: {"description": "Mail enregistré."},
        200: {"model": MailView, "description": "Mail déjà enregistré pour ce message_id."},
    },
)
def import_mail(mail: Mail, response: Response):
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        existing = db.execute(
            "SELECT * FROM mails WHERE message_id = ?", (mail.message_id,)
        ).fetchone()
        if existing:
            response.status_code = 200
            return mail_view(existing)
        content = f"{mail.subject}\n{mail.body}"
        candidates = [code for code in PROJECTS if re.search(rf"\b{code}\b", content, re.I)]
        if not candidates and mail.thread_id:
            candidates = [row[0] for row in db.execute(
                """SELECT DISTINCT project_id FROM mails
                   WHERE thread_id = ? AND project_id IS NOT NULL ORDER BY project_id""",
                (mail.thread_id,),
            )]
        insert_mail(db, mail, candidates[0] if len(candidates) == 1 else None, candidates)
        return mail_view(db.execute(
            "SELECT * FROM mails WHERE message_id = ?", (mail.message_id,)
        ).fetchone())


@app.patch(
    "/mails/{message_id}/project", response_model=MailView,
    responses={
        404: {"model": BusinessError, "description": "Mail ou projet introuvable."},
        409: {"model": BusinessError, "description": "Le mail justifie une action du projet."},
    },
)
def assign_mail(message_id: str, assignment: Assignment):
    if assignment.project_id is not None and assignment.project_id not in PROJECTS:
        raise HTTPException(404, "Projet introuvable.")
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        linked = db.execute(
            """SELECT 1 FROM actions WHERE (source_mail_id = ? OR closure_mail_id = ?)
               AND project_id IS NOT ?""", (message_id, message_id, assignment.project_id)
        ).fetchone()
        if linked:
            raise HTTPException(409, "Ce mail justifie une action du projet.")
        row = db.execute(
            """UPDATE mails SET project_id = ?
               WHERE message_id = ? RETURNING *""", (assignment.project_id, message_id)
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Mail introuvable.")
        return mail_view(row)


class Confirmation(BaseModel):
    mail_id: Text


@app.post(
    "/actions/{action_id}/confirm-completion", response_model=ActionView,
    responses={
        404: {"model": BusinessError, "description": "Action introuvable."},
        409: {"model": BusinessError, "description": "Mail différent de la proposition de clôture."},
    },
)
def complete(action_id: str, confirmation: Confirmation):
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM actions WHERE id = ?", (action_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Action introuvable.")
        if row["closure_mail_id"] == confirmation.mail_id:
            return action_view(db, row, now())
        if closure_candidate(db, row) != confirmation.mail_id:
            raise HTTPException(409, "Ce mail ne correspond plus à la proposition de clôture.")
        row = db.execute(
            "UPDATE actions SET closure_mail_id = ? WHERE id = ? RETURNING *",
            (confirmation.mail_id, action_id),
        ).fetchone()
        return action_view(db, row, now())


@app.patch(
    "/actions/{action_id}/actual-time", response_model=ActionView,
    responses={404: {"model": BusinessError, "description": "Action introuvable."}},
)
def record_time(action_id: str, actual: ActualTime):
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "UPDATE actions SET actual_minutes = ? WHERE id = ? RETURNING *",
            (actual.minutes, action_id),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Action introuvable.")
        return action_view(db, row, now())
