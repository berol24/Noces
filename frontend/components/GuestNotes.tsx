"use client";

import { useEffect, useState } from "react";
import type { WeddingConfig } from "@/wedding.config";
import { api } from "@/lib/api";
import { downloadGuestbook, type GuestBookNote } from "@/lib/guestbook-pdf";

type Note = GuestBookNote & { id: string };

export function GuestNotes() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [config, setConfig] = useState<WeddingConfig | null>(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    api<{ notes: Note[] }>("/api/weddings/me/notes")
      .then((body) => setNotes(body.notes))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Impossible de lire les messages"));
    api<{ wedding: { config: WeddingConfig } | null }>("/api/weddings/me")
      .then((body) => setConfig(body.wedding?.config ?? null))
      .catch(() => setConfig(null));
  }, []);

  async function download() {
    if (!notes?.length || progress !== null) return;
    setProgress(0);
    try {
      await downloadGuestbook(config, notes, setProgress);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Le livre d'or n'a pas pu être préparé");
    } finally {
      setProgress(null);
    }
  }

  return (
    <main className="setup">
      <div className="page-tools" style={{ width: "100%", margin: "0 0 28px" }}>
        <a className="line-btn" href="/commencer" style={{ width: "auto", marginTop: 0 }}>Retour</a>
      </div>
      <h1 className="names" style={{ fontSize: "clamp(40px, 8vw, 64px)" }}>Messages</h1>
      <p className="note">Les mots laissés dans le livre d'or. Les invités ne voient pas cette page.</p>
      {notes && notes.length > 0 && progress === null ? (
        <button className="line-btn" type="button" onClick={() => void download()}>
          Télécharger le livre d'or
        </button>
      ) : null}
      {progress !== null ? (
        <div className="album-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="album-progress-track">
            <span style={{ width: `${progress}%` }} />
          </div>
          <p className="album-progress-value">{progress} %</p>
        </div>
      ) : null}
      {error ? <p className="warning">{error}</p> : null}
      {notes === null && !error ? <p className="note">Chargement…</p> : null}
      {notes && notes.length === 0 ? <p className="note">Aucun message pour le moment.</p> : null}
      {notes && notes.length > 0 ? (
        <ul className="note-list">
          {notes.map((note) => (
            <li key={note.id}>
              <strong>{note.name}</strong>
              {note.kind === "meal" && note.menu ? <em>{note.menu}</em> : null}
              {note.message ? <span>{note.message}</span> : null}
              {note.createdAt ? <span className="note">{new Date(note.createdAt).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}
