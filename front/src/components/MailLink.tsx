import { useApp } from "../context";

/** Lien vers un mail : ouvre le message d'origine dans une fenêtre. */
export default function MailLink({ id, label }: { id: string; label?: string }) {
  const { mails, openMail } = useApp();
  const text = label ?? mails.get(id)?.subject ?? id;
  return (
    <button className="link" onClick={() => openMail(id)} title={`Ouvrir le mail ${id}`}>
      ✉ {text}
    </button>
  );
}
