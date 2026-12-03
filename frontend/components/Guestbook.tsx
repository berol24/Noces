"use client";

import { useEffect, useState } from "react";
import { useWedding } from "@/components/wedding-context";
import { api } from "@/lib/api";
import { characterCount, GUEST_MESSAGE_MAX, GUEST_NAME_MAX } from "@/lib/guest-limits";
import { useLocale } from "@/lib/locale";

export function Guestbook() {
  const wedding = useWedding();
  const { lang, t } = useLocale();
  const slug = wedding.drive?.slug || "";
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("livre") === "1") setOpen(true);
  }, []);

  useEffect(() => {
    const watchEnd = () => {
      const root = document.documentElement;
      const remaining = root.scrollHeight - window.scrollY - window.innerHeight;
      setAtEnd(remaining < 120);
    };
    watchEnd();
    window.addEventListener("scroll", watchEnd, { passive: true });
    window.addEventListener("resize", watchEnd);
    return () => {
      window.removeEventListener("scroll", watchEnd);
      window.removeEventListener("resize", watchEnd);
    };
  }, []);

  if (!slug) return null;

  const { bride, groom, nameOrder } = wedding.couple;
  const first = (nameOrder === "groom-bride" ? groom : bride).firstName.trim();
  const second = (nameOrder === "groom-bride" ? bride : groom).firstName.trim();
  const couple = [first, second].filter(Boolean);
  const names = couple.join(lang === "fr" ? " et " : " and ");
  const thanks = !names
    ? t("sent")
    : lang === "fr"
      ? `Merci. Votre mot est arrivé jusqu’à ${names}, qui ${couple.length > 1 ? "le liront" : "le lira"} avec beaucoup de joie.`
      : `Thank you. Your note has reached ${names}, who will read it with great joy.`;

  function closeBook() {
    setOpen(false);
    if (!sent) return;
    setSent(false);
    setName("");
    setMessage("");
    setError("");
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/weddings/public/${slug}/notes`, {
        method: "POST",
        body: JSON.stringify({ kind: "book", name, message }),
      });
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Envoi impossible");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {atEnd && !open && !nudgeDismissed ? (
        <aside className="guest-nudge" role="note">
          <button className="profile-close" type="button" aria-label={t("close")} onClick={() => setNudgeDismissed(true)}>×</button>
          <p className="kicker">{t("nudgeTitle")}</p>
          <p>{t("nudgeText")}</p>
          <span className="guest-nudge-arrow" aria-hidden="true">↓</span>
        </aside>
      ) : null}
      <button className="guest-book-btn" type="button" onClick={() => setOpen(true)}>
        {t("book")}
      </button>
      {open ? (
        <div className="save-popup" onClick={closeBook}>
          <form className="guest-form" onClick={(event) => event.stopPropagation()} onSubmit={(event) => void send(event)}>
            <button className="profile-close" type="button" aria-label={t("close")} onClick={closeBook}>×</button>
            <p className="kicker">{t("book")}</p>
            {sent ? (
              <>
                <p className="guest-thanks">{thanks}</p>
                <button className="line-btn save-block is-dirty" type="button" onClick={closeBook}>
                  {lang === "fr" ? "Voir l'invitation" : "See the invitation"}
                </button>
              </>
            ) : (
              <>
                <p className="note">{t("bookText")}</p>
                <label className="field">{t("name")}
                  <input required maxLength={GUEST_NAME_MAX} value={name} onChange={(event) => setName(event.target.value.slice(0, GUEST_NAME_MAX))} />
                  <span className="field-count">{characterCount(name.length, GUEST_NAME_MAX, lang)}</span>
                </label>
                <label className="field">{t("message")}
                  <textarea required rows={4} maxLength={GUEST_MESSAGE_MAX} value={message} onChange={(event) => setMessage(event.target.value.slice(0, GUEST_MESSAGE_MAX))} />
                  <span className="field-count">{characterCount(message.length, GUEST_MESSAGE_MAX, lang)}</span>
                </label>
                {error ? <p className="warning">{error}</p> : null}
                <button className="line-btn" type="submit" disabled={busy}>{t("send")}</button>
              </>
            )}
          </form>
        </div>
      ) : null}
    </>
  );
}
