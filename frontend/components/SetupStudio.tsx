"use client";

import { useEffect, useRef, useState } from "react";
import type { DesignId, EntranceColors, WeddingConfig } from "@/wedding.config";
import { wedding } from "@/wedding.config";
import { API, api, clearToken, driveFileUrl, ensureAccess, getToken, logoutSession, setSession, uploadFiles } from "@/lib/api";
import { ButtonSpinner, PageLoader } from "@/components/Spinner";
import { applyColors, customPalette, paletteOf } from "@/lib/theme";
import { blankWedding } from "@/lib/blank";
import { PhotoPreview } from "@/components/PhotoPreview";
import { musicTitle } from "@/lib/music-title";
import { asTime, ceremonyQuery, coupleFullLine, coupleSlug, inviteUrl, mapUrl, shareMessage, shareStamp, shareTitle, slugify } from "@/lib/text";

type Step = "compte" | "fiche";
type Account = { email: string; name: string };
type Mode = "register" | "login" | "forgot";

const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, "0"));
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, "0"));

function hex6(value: string) {
  const raw = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(raw)) return `#${raw.slice(1).split("").map((item) => item + item).join("")}`.toLowerCase();
  return "#000000";
}

function entrancePalette(draft: WeddingConfig): EntranceColors {
  const palette = paletteOf(draft);
  const colors = draft.entrance.colors;
  return {
    background: hex6(colors?.background || palette.background),
    text: hex6(colors?.text || palette.text),
    accent: hex6(colors?.accent || palette.accent),
    curtain: hex6(colors?.curtain || palette.leaf),
  };
}

function TimeField({ value, onChange, allowEmpty = false }: { value: string; onChange: (value: string) => void; allowEmpty?: boolean }) {
  const parsed = asTime(value);
  const [hour, minute] = parsed ? parsed.split(":") : ["", ""];
  const [open, setOpen] = useState<"" | "hour" | "minute">("");
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function close(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen("");
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function pick(nextHour: string, nextMinute: string) {
    if (!nextHour && !nextMinute) onChange("");
    else onChange(`${nextHour || "00"}:${nextMinute || "00"}`);
    setOpen("");
  }

  return (
    <span className="time-field" ref={root}>
      <span className="time-part">
        <button type="button" aria-label="Heure" aria-expanded={open === "hour"} onClick={() => setOpen(open === "hour" ? "" : "hour")}>
          {hour || "—"}
        </button>
        {open === "hour" ? (
          <span className="time-list" role="listbox" aria-label="Heures">
            {allowEmpty ? <button type="button" onClick={() => pick("", "")}>—</button> : null}
            {hours.map((item) => (
              <button type="button" key={item} className={item === hour ? "on" : ""} onClick={() => pick(item, minute)}>
                {item}
              </button>
            ))}
          </span>
        ) : null}
      </span>
      <span aria-hidden="true">:</span>
      <span className="time-part">
        <button type="button" aria-label="Minutes" aria-expanded={open === "minute"} onClick={() => setOpen(open === "minute" ? "" : "minute")}>
          {minute || "—"}
        </button>
        {open === "minute" ? (
          <span className="time-list minutes" role="listbox" aria-label="Minutes">
            {allowEmpty ? <button type="button" onClick={() => pick("", "")}>—</button> : null}
            {minutes.map((item) => (
              <button type="button" key={item} className={item === minute ? "on" : ""} onClick={() => pick(hour, item)}>
                {item}
              </button>
            ))}
          </span>
        ) : null}
      </span>
    </span>
  );
}

function PasswordInput({
  value,
  onChange,
  autoComplete,
  required = true,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-field">
      <input
        type={visible ? "text" : "password"}
        required={required}
        minLength={required || value ? 8 : undefined}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <button type="button" aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} onClick={() => setVisible((current) => !current)}>
        {visible ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 3l18 18M10.5 10.7A3 3 0 0 0 12 15a3 3 0 0 0 2.3-1.1" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.5 4.2 9.5 7a12 12 0 0 1-3.2 4.2M6.1 6.3C4.2 7.6 2.8 9.5 2.5 12c.6 1.6 2.2 4 5 5.7" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        )}
      </button>
    </span>
  );
}

const months = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const weekdays = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

export function SetupStudio() {
  const [step, setStep] = useState<Step>("compte");
  const [mode, setMode] = useState<Mode>("register");
  const [confirm, setConfirm] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [draft, setDraft] = useState<WeddingConfig>(() => blankWedding("classique"));
  const [baseline, setBaseline] = useState<{ draft: WeddingConfig; day: string; month: string; year: string; time: string; slug: string } | null>(null);
  const [dateValue, setDateValue] = useState("2026-06-27");
  const [dayPart, setDayPart] = useState("27");
  const [monthPart, setMonthPart] = useState("6");
  const [yearPart, setYearPart] = useState("2026");
  const [slugInput, setSlugInput] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [timeValue, setTimeValue] = useState("09:00");
  const [slug, setSlug] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [booting, setBooting] = useState(true);
  const [driveConnected, setDriveConnected] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [folderUrl, setFolderUrl] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePassword, setProfilePassword] = useState("");
  const [popup, setPopup] = useState("");
  const [drivePrompt, setDrivePrompt] = useState<"photo" | "musique" | "">("");
  const [slots, setSlots] = useState<Record<string, { name: string; progress: number | null; error: string }>>({});
  const [copied, setCopied] = useState(false);
  const musicRef = useRef<HTMLAudioElement>(null);

  function readDateParts(iso: string) {
    const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/);
    if (!match) return { day: dayPart, month: monthPart, year: yearPart, time: timeValue };
    return { day: String(Number(match[3])), month: String(Number(match[2])), year: match[1], time: match[4] };
  }

  function applySavedDate(iso: string) {
    const match = iso.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
    if (!match) return;
    setDateValue(match[1]);
    setTimeValue(match[2]);
    const [year, month, day] = match[1].split("-");
    setYearPart(year);
    setMonthPart(String(Number(month)));
    setDayPart(String(Number(day)));
  }

  async function loadSession() {
    const [me, saved] = await Promise.all([
      api<{ user: Account }>("/api/auth/me"),
      api<{ wedding: { slug: string; designId: DesignId; config: WeddingConfig } | null }>("/api/weddings/me"),
    ]);
    setAccount(me.user);
    setProfileName(me.user.name || "");
    setProfileEmail(me.user.email);
    if (new URLSearchParams(window.location.search).get("reset")) {
      setStep("compte");
      return;
    }
    if (saved.wedding?.config) {
      const config = { ...saved.wedding.config, designId: saved.wedding.designId };
      const parts = readDateParts(config.date?.iso || "");
      setDraft(config);
      setSlug(saved.wedding.slug);
      setSlugInput(saved.wedding.slug);
      setSlugEdited(true);
      applySavedDate(config.date?.iso || "");
      setBaseline({ draft: config, ...parts, slug: saved.wedding.slug });
      applyColors(paletteOf(config));
      setStep("fiche");
    } else {
      const blank = blankWedding("classique");
      setDraft(blank);
      setBaseline({ draft: blank, day: "27", month: "6", year: "2026", time: "09:00", slug: coupleSlug(blank) });
      setStep("fiche");
    }
  }

  function logout() {
    void logoutSession();
    setAccount(null);
    setSlug("");
    setSlugInput("");
    setSlugEdited(false);
    setFolderUrl("");
    const blank = blankWedding("classique");
    setDraft(blank);
    setBaseline({ draft: blank, day: "27", month: "6", year: "2026", time: "09:00", slug: coupleSlug(blank) });
    setDateValue("2026-06-27");
    setDayPart("27");
    setMonthPart("6");
    setYearPart("2026");
    setTimeValue("09:00");
    setMessage("");
    setError("");
    setProfileOpen(false);
    setEditingProfile(false);
    setProfileName("");
    setProfileEmail("");
    setProfilePassword("");
    setPopup("");
    setStep("compte");
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("drive") === "connected") {
      setDriveConnected(true);
      setMessage("Google Drive est connecté. Le bouton des photos ouvrira le dossier de ce mariage.");
    }
    if (params.get("drive") === "error") {
      setError(params.get("message") || "Google Drive n'a pas pu être connecté.");
    }
    if (params.get("profil") === "1") setProfileOpen(true);
    if (params.get("compte") === "login") setMode("login");
    if (params.get("compte") === "creer") setMode("register");
    const reset = params.get("reset");
    if (reset) {
      setResetToken(reset);
      setMode("login");
      setStep("compte");
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const compte = new URLSearchParams(window.location.search).get("compte");
    if (!getToken() || compte === "login" || compte === "creer") {
      setBooting(false);
      return;
    }
    Promise.all([
      loadSession(),
      api<{ configured: boolean; connected: boolean }>("/api/drive/status")
        .then((body) => setDriveConnected(body.connected))
        .catch(() => setDriveConnected(false)),
    ])
      .catch(() => {
        clearToken();
        setAccount(null);
      })
      .finally(() => {
        if (alive) setBooting(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!driveConnected || !slug || !getToken()) return;
    api<{ url: string }>("/api/drive/me/link")
      .then((body) => setFolderUrl(body.url))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Dossier Drive impossible"));
  }, [driveConnected, slug]);

  function applyDate(next: WeddingConfig, day = dateValue, time = timeValue) {
    if (!day) return next;
    const parsed = new Date(`${day}T${time || "09:00"}:00`);
    if (Number.isNaN(parsed.getTime())) return next;
    const [year, monthNumber, dayNumber] = day.split("-");
    next.date = {
      ...next.date,
      iso: `${day}T${time || "09:00"}:00+01:00`,
      endIso: `${day}T22:00:00+01:00`,
      year,
      monthNumber,
      day: String(Number(dayNumber)),
      month: months[parsed.getMonth()],
      weekday: weekdays[parsed.getDay()],
    };
    return next;
  }

  function writeDate(day: string, month: string, year: string) {
    const nextDay = day.replace(/\D/g, "").slice(0, 2);
    const nextMonth = month.replace(/\D/g, "").slice(0, 2);
    const nextYear = year.replace(/\D/g, "").slice(0, 4);
    setDayPart(nextDay);
    setMonthPart(nextMonth);
    setYearPart(nextYear);
    const d = Number(nextDay);
    const m = Number(nextMonth);
    if (nextYear.length === 4 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      setDateValue(`${nextYear}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
  }

  function proposedSlug() {
    if (!slugEdited) return coupleSlug(draft);
    return slugInput.trim() ? slugify(slugInput) : coupleSlug(draft);
  }

  async function submitAccount(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (resetToken || mode === "forgot") {
        if (password !== confirm) throw new Error("Les deux mots de passe sont différents");
        if (resetToken) {
          await api("/api/auth/reset", { method: "POST", body: JSON.stringify({ token: resetToken, email, password }) });
          setResetToken("");
          window.history.replaceState({}, "", "/");
        } else {
          await api("/api/auth/password", { method: "POST", body: JSON.stringify({ email, password }) });
        }
        setPassword("");
        setConfirm("");
        setMode("login");
        setMessage("Mot de passe modifié. Vous pouvez vous connecter.");
        return;
      }
      const path = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const body = await api<{ token?: string; accessToken?: string; refreshToken?: string }>(path, {
        method: "POST",
        body: JSON.stringify({ email, password, name }),
      });
      setSession(body);
      await loadSession();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connexion impossible");
    } finally {
      setBusy(false);
    }
  }

  async function disconnectDrive() {
    setBusy(true);
    setError("");
    try {
      await api("/api/drive/disconnect", { method: "DELETE" });
      setDriveConnected(false);
      setFolderUrl("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de retirer Google Drive");
    } finally {
      setBusy(false);
    }
  }

  function askDrive(event: React.MouseEvent<HTMLInputElement>) {
    if (driveConnected) return;
    event.preventDefault();
    setDrivePrompt(event.currentTarget.accept.includes("audio") ? "musique" : "photo");
  }

  async function connectDrive() {
    setError("");
    try {
      const status = await api<{ configured: boolean; connected: boolean }>("/api/drive/status");
      if (!status.configured) {
        setError("Ajoutez GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans backend/.env, puis redémarrez l'API.");
        return;
      }
      const token = await ensureAccess();
      window.location.href = `${API}/api/drive/connect?token=${encodeURIComponent(token || "")}&return=${encodeURIComponent(window.location.origin)}`;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connexion à Google Drive impossible");
    }
  }

  function patchSlot(key: string, patch: Partial<{ name: string; progress: number | null; error: string }>) {
    setSlots((current) => {
      const previous = current[key] ?? { name: "", progress: null, error: "" };
      return { ...current, [key]: { ...previous, ...patch } };
    });
  }

  function clearSlot(key: string) {
    setSlots((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function uploadOne(key: string, file: File | undefined, apply: (url: string, name?: string) => void, kind: "photo" | "musique" = "photo") {
    if (!file) return;
    if (!slug || !driveConnected) {
      patchSlot(key, {
        name: file.name,
        progress: null,
        error: kind === "musique"
          ? "Enregistrez la fiche et connectez Google Drive avant d'ajouter la musique."
          : "Enregistrez la fiche et connectez Google Drive avant d'ajouter une photo.",
      });
      return;
    }
    const title = kind === "musique" ? await musicTitle(file) : file.name;
    patchSlot(key, { name: title, progress: 8, error: "" });
    setBusy(true);
    try {
      const path = kind === "musique" ? "/api/drive/me?kind=musique" : "/api/drive/me";
      const body = await uploadFiles<{ photos: { id: string }[] }>(path, [file], (ratio) => {
        patchSlot(key, { progress: Math.max(8, Math.round(ratio * 100)) });
      });
      const id = body.photos[0]?.id;
      if (!id) throw new Error("Le fichier n'a pas été enregistré.");
      apply(driveFileUrl(id), title);
      patchSlot(key, { name: title, progress: null, error: "" });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Envoi impossible";
      if (/reconnectez/i.test(message)) setDriveConnected(false);
      patchSlot(key, {
        name: title,
        progress: null,
        error: message,
      });
    } finally {
      setBusy(false);
    }
  }

  async function addGallery(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list);
    if (!slug || !driveConnected) {
      patchSlot("gallery", { name: files.map((file) => file.name).join(", "), progress: null, error: "Enregistrez la fiche et connectez Google Drive avant d'ajouter des photos." });
      return;
    }
    patchSlot("gallery", { name: files.map((file) => file.name).join(", "), progress: 8, error: "" });
    setBusy(true);
    try {
      const body = await uploadFiles<{ photos: { id: string; name?: string }[] }>("/api/drive/me", files, (ratio) => {
        patchSlot("gallery", { progress: Math.max(8, Math.round(ratio * 100)) });
      });
      const added = body.photos.map((photo, index) => ({ src: driveFileUrl(photo.id), alt: files[index]?.name || photo.name || "", place: "" }));
      setDraft((current) => ({
        ...current,
        photos: {
          ...current.photos,
          gallery: [...current.photos.gallery.filter((item) => item.src), ...added],
        },
      }));
      patchSlot("gallery", { progress: null, error: "" });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Envoi impossible";
      if (/reconnectez/i.test(message)) setDriveConnected(false);
      patchSlot("gallery", { progress: null, error: message });
    } finally {
      setBusy(false);
    }
  }

  function pickPalette(id: string) {
    const colors = wedding.themes.find((theme) => theme.id === id)?.colors ?? draft.colors;
    const next = { ...draft, colorChoice: id, colors };
    setDraft(next);
    applyColors(colors);
  }

  function paintEntrance(patch: Partial<EntranceColors>) {
    setDraft({
      ...draft,
      entrance: { ...draft.entrance, colors: { ...entrancePalette(draft), ...patch } },
    });
  }

  function paintCustom(patch: Partial<WeddingConfig["colors"]>) {
    const colors = customPalette(
      patch.background || draft.colors.background,
      patch.text || draft.colors.text,
      patch.accent || draft.colors.accent,
    );
    setDraft({ ...draft, colorChoice: "personnalise", colors });
    applyColors(colors);
  }

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const config = applyDate(structuredClone(draft));
      config.designId = draft.designId;
      config.photos.signature = `${config.couple.groom.firstName} & ${config.couple.bride.firstName}`.trim();
      config.ceremonies = config.ceremonies.map((ceremony) => ({
        ...ceremony,
        mapQuery: ceremonyQuery(ceremony, config),
      }));
      config.gifts.enabled = Boolean(config.gifts.text.trim() || config.gifts.footnote.trim());
      config.music.background.enabled = Boolean(config.music.background.src);
      config.guestAlbum = {
        ...config.guestAlbum,
        enabled: Boolean(config.guestAlbum.href.trim()),
        href: config.guestAlbum.href.trim(),
      };
      const saved = await api<{ slug: string }>("/api/weddings/me", {
        method: "PUT",
        body: JSON.stringify({ designId: config.designId, slug: proposedSlug(), config }),
      });
      setSlug(saved.slug);
      setSlugInput(saved.slug);
      setSlugEdited(true);
      setDraft(config);
      setBaseline({ draft: config, day: dayPart, month: monthPart, year: yearPart, time: timeValue, slug: saved.slug });
      if (driveConnected) {
        const link = await api<{ url: string }>("/api/drive/me/link");
        setFolderUrl(link.url);
      }
      setPopup("Votre invitation est enregistrée.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const body = await api<{ user: Account; token?: string; accessToken?: string; refreshToken?: string }>("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          name: profileName,
          email: profileEmail,
          ...(profilePassword ? { password: profilePassword } : {}),
        }),
      });
      setSession(body);
      setAccount(body.user);
      setProfileName(body.user.name || "");
      setProfileEmail(body.user.email);
      setProfilePassword("");
      setEditingProfile(false);
      setPopup("Profil mis à jour.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profil impossible à enregistrer");
    } finally {
      setBusy(false);
    }
  }

  function shareLinks() {
    const url = inviteUrl(slug, shareStamp(draft));
    const title = shareTitle(draft);
    const text = shareMessage(draft, url);
    return {
      url,
      whatsapp: `https://wa.me/?text=${encodeURIComponent(text)}`,
      mail: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`,
      sms: `sms:?&body=${encodeURIComponent(text)}`,
    };
  }

  async function copyInvite() {
    await navigator.clipboard.writeText(inviteUrl(slug, shareStamp(draft)));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function FileSlot({ id, onRemove }: { id: string; onRemove?: () => void }) {
    const slot = slots[id];
    if (!slot) return null;
  return (
      <div className="file-slot">
        {slot.progress !== null ? (
          <div className="album-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={slot.progress} aria-label="Envoi du fichier">
            <span className="album-progress-track"><span style={{ width: `${slot.progress}%` }} /></span>
            <span className="album-progress-value">{slot.progress} %</span>
          </div>
        ) : null}
        {slot.name ? (
          <p className="file-name">
            <span>{slot.name}</span>
            {onRemove ? (
              <button className="text-link" type="button" onClick={() => { onRemove(); clearSlot(id); }}>Supprimer</button>
            ) : null}
          </p>
        ) : null}
        {slot.error ? <p className="warning">{slot.error}</p> : null}
      </div>
    );
  }

  function FilePick({
    label,
    hint,
    accept = "image/*",
    multiple = false,
    onPick,
  }: {
    label: string;
    hint?: string;
    accept?: string;
    multiple?: boolean;
    onPick: (files: FileList | null) => void;
  }) {
    const locked = busy || (driveConnected && !slug);
    return (
      <label className={locked ? "file-pick is-disabled" : "file-pick"}>
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={locked}
          onClick={askDrive}
          onChange={(event) => {
            onPick(event.target.files);
            event.currentTarget.value = "";
          }}
        />
        <span className="file-pick-mark" aria-hidden="true">{accept.startsWith("audio") ? "♪" : "+"}</span>
        <span className="file-pick-copy">
          <strong>{label}</strong>
          <em>{hint || (accept.startsWith("audio") ? "Choisir un morceau" : multiple ? "Ajouter des photos" : "Choisir une photo")}</em>
        </span>
      </label>
    );
  }

  function changed(current: unknown, saved: unknown) {
    return Boolean(baseline) && JSON.stringify(current) !== JSON.stringify(saved);
  }

  const savedDraft = baseline?.draft;
  const dirty = {
    couple: changed({ couple: draft.couple, families: draft.families }, savedDraft && { couple: savedDraft.couple, families: savedDraft.families }),
    date: changed(
      { day: dayPart, month: monthPart, year: yearPart, time: timeValue, city: draft.date.city, country: draft.date.country },
      baseline && { day: baseline.day, month: baseline.month, year: baseline.year, time: baseline.time, city: savedDraft?.date.city, country: savedDraft?.date.country },
    ),
    places: changed(draft.ceremonies, savedDraft?.ceremonies),
    entrance: changed(
      { photo: draft.entrance.photo, focus: draft.entrance.photoFocus, colors: draft.entrance.colors || null },
      savedDraft && { photo: savedDraft.entrance.photo, focus: savedDraft.entrance.photoFocus, colors: savedDraft.entrance.colors || null },
    ),
    texts: changed(
      { invitation: draft.invitation, photo: draft.invitationPhoto, focus: draft.invitationPhotoFocus, passages: draft.story.passages, verse: draft.verse },
      savedDraft && { invitation: savedDraft.invitation, photo: savedDraft.invitationPhoto, focus: savedDraft.invitationPhotoFocus, passages: savedDraft.story.passages, verse: savedDraft.verse },
    ),
    program: changed(draft.program.items, savedDraft?.program.items),
    colors: changed(
      { choice: draft.colorChoice, background: draft.colors.background, text: draft.colors.text, accent: draft.colors.accent },
      savedDraft && { choice: savedDraft.colorChoice, background: savedDraft.colors.background, text: savedDraft.colors.text, accent: savedDraft.colors.accent },
    ),
    dress: changed(draft.dressCode, savedDraft?.dressCode),
    photos: changed(
      { hero: draft.photos.hero, gallery: draft.photos.gallery },
      savedDraft && { hero: savedDraft.photos.hero, gallery: savedDraft.photos.gallery },
    ),
    album: changed(draft.guestAlbum.href, savedDraft?.guestAlbum.href),
    meals: changed(draft.meals || null, savedDraft?.meals || null),
    gifts: changed(draft.gifts.text, savedDraft?.gifts.text),
    music: changed(draft.music.background, savedDraft?.music.background),
    share: changed(
      { slug: proposedSlug(), text: draft.seo?.shareText || "" },
      baseline && { slug: baseline.slug, text: savedDraft?.seo?.shareText || "" },
    ),
  };

  function BlockSave({ on }: { on: boolean }) {
    return (
      <div className="block-save">
        {on ? <p className="note">Modification non enregistrée</p> : null}
        {on && error ? <p className="warning">{error}</p> : null}
        <button className={on ? "line-btn save-block is-dirty" : "line-btn save-block"} type="button" disabled={!on || busy} onClick={() => void save()}>
          {busy && on ? "Enregistrement" : "Enregistrer"}
        </button>
      </div>
    );
  }

  if (booting) return <PageLoader account />;

  return (
    <div className={step === "compte" ? "setup setup-account" : "setup"}>
      {step === "compte" ? null : (
        <button className="profile-btn" type="button" aria-label="Profil" onClick={() => setProfileOpen((open) => !open)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M5.5 19c1.4-3 3.6-4.5 6.5-4.5s5.1 1.5 6.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
      )}
      {step !== "compte" && profileOpen ? (
        <div className="profile-panel">
          <button className="profile-close" type="button" aria-label="Fermer" onClick={() => { setProfileOpen(false); setEditingProfile(false); setError(""); }}>×</button>
          {account ? (
            <>
              <p className="kicker">Profil</p>
              {editingProfile ? (
                <form onSubmit={(event) => void saveProfile(event)}>
                  <label className="field">Nom
                    <input value={profileName} onChange={(event) => setProfileName(event.target.value)} />
                  </label>
                  <label className="field">E-mail
                    <input type="email" required value={profileEmail} onChange={(event) => setProfileEmail(event.target.value)} />
                  </label>
                  <label className="field">Nouveau mot de passe
                    <PasswordInput value={profilePassword} autoComplete="new-password" required={false} onChange={setProfilePassword} />
                  </label>
                  <p className="note">L'e-mail reste unique. Laissez le mot de passe vide pour le garder.</p>
                  {error ? <p className="warning">{error}</p> : null}
                  <button className="line-btn" type="submit" disabled={busy}>{busy ? "Patientez" : "Enregistrer le profil"}</button>
                  <button className="text-link" type="button" onClick={() => { setEditingProfile(false); setError(""); }}>Annuler</button>
                </form>
              ) : (
                <>
                  <p>{account.name || "Compte"}</p>
                  <p className="note">{account.email}</p>
                  <button className="line-btn" type="button" onClick={() => { setProfileName(account.name || ""); setProfileEmail(account.email); setEditingProfile(true); setError(""); }}>
                    Modifier le profil
                  </button>
                  <button className="line-btn" type="button" onClick={() => { setStep("fiche"); setProfileOpen(false); }}>
                    Modifier ma fiche
                  </button>
                  <button className="line-btn" type="button" onClick={logout}>Se déconnecter</button>
                </>
              )}
            </>
          ) : (
            <>
              <p className="kicker">Profil</p>
              <p className="note">Connectez-vous pour retrouver votre mariage.</p>
              <button className="line-btn" type="button" onClick={() => { setMode("login"); setStep("compte"); setProfileOpen(false); }}>
                Se connecter
              </button>
              <button className="line-btn" type="button" onClick={() => { setMode("register"); setStep("compte"); setProfileOpen(false); }}>
                Créer un compte
              </button>
            </>
          )}
        </div>
      ) : null}
      {step === "compte" ? (
        <>
          <p className="brand" aria-label="Noces">N<span className="brand-o">o<span className="brand-rings" aria-hidden="true" /></span>ces</p>
          <h1 className="names account-title">
            {resetToken || mode === "forgot" ? "Mot de passe" : mode === "login" ? "Connexion" : "Inscription"}
          </h1>
          <p className="prose">
            {resetToken || mode === "forgot"
              ? "Choisissez un nouveau mot de passe pour le compte déjà enregistré."
              : mode === "login"
                ? "Retrouvez l'invitation enregistrée sur votre compte."
                : "Un compte pour le couple. L'invitation reste la vôtre."}
          </p>
        </>
      ) : (
        <>
          <p className="brand" aria-label="Noces">N<span className="brand-o">o<span className="brand-rings" aria-hidden="true" /></span>ces</p>
          <h1 className="names account-title">Créer l'invitation</h1>
          <p className="prose">Renseignez le mariage. La fiche est enregistrée pour votre compte.</p>
        </>
      )}

      {step === "compte" ? (
        <form onSubmit={submitAccount} className="setup-card account-card">
          {resetToken ? null : (
          <div className="people">
            <button type="button" aria-pressed={mode === "register"} onClick={() => setMode("register")}>Créer un compte</button>
            <button type="button" aria-pressed={mode === "login"} onClick={() => setMode("login")}>Se connecter</button>
          </div>
          )}
          {resetToken || mode === "forgot" ? (
            <>
              <p className="note">Indiquez l'e-mail déjà enregistré. Il est unique : seul le mot de passe de ce compte est remplacé.</p>
              <label className="field">E-mail du compte
                <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label className="field">Nouveau mot de passe
                <PasswordInput value={password} autoComplete="new-password" onChange={setPassword} />
              </label>
              <label className="field">Confirmer le mot de passe
                <PasswordInput value={confirm} autoComplete="new-password" onChange={setConfirm} />
              </label>
              {resetToken ? null : (
                <button className="text-link" type="button" onClick={() => { setMode("login"); setError(""); }}>
                  Retour à la connexion
                </button>
              )}
            </>
          ) : (
            <>
          {mode === "register" ? (
            <label className="field">Votre nom
              <input value={name} onChange={(event) => setName(event.target.value)} />
            </label>
          ) : null}
          <label className="field">Email
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="field">Mot de passe
                <PasswordInput value={password} autoComplete={mode === "register" ? "new-password" : "current-password"} onChange={setPassword} />
          </label>
              {mode === "login" ? (
                <button className="text-link" type="button" onClick={() => { setMode("forgot"); setError(""); setMessage(""); }}>
                  Mot de passe oublié
                </button>
              ) : null}
            </>
          )}
          {error ? <p className="warning">{error}</p> : null}
          {message ? <p className="note">{message}</p> : null}
          <button className="line-btn" type="submit" disabled={busy} aria-busy={busy}>
            {busy ? (
              <>
                <ButtonSpinner />
                <span className="sr-only">Patientez</span>
              </>
            ) : resetToken || mode === "forgot" ? (
              "Changer le mot de passe"
            ) : mode === "login" ? (
              "Se connecter"
            ) : (
              "Créer le compte"
            )}
          </button>
        </form>
      ) : null}

      {step === "fiche" ? (
        <section>
          <h2>Le couple</h2>
          <div className="setup-grid">
            <label className="field">Prénom de la mariée
              <input value={draft.couple.bride.firstName} onChange={(event) => setDraft({ ...draft, couple: { ...draft.couple, bride: { ...draft.couple.bride, firstName: event.target.value } } })} />
            </label>
            <label className="field">Nom de la mariée
              <input value={draft.couple.bride.lastName} onChange={(event) => setDraft({ ...draft, couple: { ...draft.couple, bride: { ...draft.couple.bride, lastName: event.target.value } } })} />
            </label>
            <label className="field">Prénom du marié
              <input value={draft.couple.groom.firstName} onChange={(event) => setDraft({ ...draft, couple: { ...draft.couple, groom: { ...draft.couple.groom, firstName: event.target.value } } })} />
            </label>
            <label className="field">Nom du marié
              <input value={draft.couple.groom.lastName} onChange={(event) => setDraft({ ...draft, couple: { ...draft.couple, groom: { ...draft.couple.groom, lastName: event.target.value } } })} />
            </label>
            <label className="field">Initiale du haut
              <input value={draft.couple.monogram.top} onChange={(event) => setDraft({ ...draft, couple: { ...draft.couple, monogram: { ...draft.couple.monogram, top: event.target.value } } })} />
            </label>
            <label className="field">Initiale du bas
              <input value={draft.couple.monogram.bottom} onChange={(event) => setDraft({ ...draft, couple: { ...draft.couple, monogram: { ...draft.couple.monogram, bottom: event.target.value } } })} />
            </label>
            <label className="field">Famille 1
              <input value={draft.families[0] || ""} onChange={(event) => setDraft({ ...draft, families: [event.target.value, draft.families[1] || ""] })} />
            </label>
            <label className="field">Famille 2
              <input value={draft.families[1] || ""} onChange={(event) => setDraft({ ...draft, families: [draft.families[0] || "", event.target.value] })} />
            </label>
          </div>
          <BlockSave on={dirty.couple} />

          <h2>Google Drive</h2>
          <p className="note">
            Reliez votre Google Drive pour les photos et la musique du site (photo d'arrivée, galerie, textes). L'album des invités, lui, est un album Google Photos partagé, plus bas.
          </p>
          <div className="action-row">
            <button className="line-btn" type="button" onClick={() => void connectDrive()} disabled={busy}>
              {driveConnected ? "Changer de compte Google" : "Connecter mon Google Drive"}
            </button>
            {driveConnected ? (
              <button className="line-btn" type="button" onClick={() => void disconnectDrive()} disabled={busy}>
                Supprimer le lien
              </button>
            ) : null}
          </div>
          {driveConnected ? (
            <p className="note">
              {folderUrl
                ? `Drive lié. Dossier de ce mariage : ${folderUrl}`
                : slug
                  ? "Drive lié. Enregistrez la fiche pour créer le dossier de ce mariage."
                  : "Drive lié. Enregistrez la fiche, puis les fichiers iront dans votre Drive."}
            </p>
          ) : (
            <p className="warning">Sans Drive, les photos et la musique du site ne peuvent pas être enregistrées.</p>
          )}

          <h2>Date du mariage</h2>
          <p className="note">Cette date lance le compte à rebours et l'ajout à l'agenda. La ville et le pays sont ceux de votre mariage : ils s'affichent sur l'invitation et tout en bas de la page.</p>
          <div className="date-parts">
            <label className="field">Jour
              <input inputMode="numeric" maxLength={2} value={dayPart} onChange={(event) => writeDate(event.target.value, monthPart, yearPart)} />
            </label>
            <label className="field">Mois
              <input inputMode="numeric" maxLength={2} value={monthPart} onChange={(event) => writeDate(dayPart, event.target.value, yearPart)} />
            </label>
            <label className="field">Année
              <input inputMode="numeric" maxLength={4} value={yearPart} onChange={(event) => writeDate(dayPart, monthPart, event.target.value)} />
            </label>
          </div>
          {yearPart.length === 4 && Number(monthPart) >= 1 && Number(monthPart) <= 12 && Number(dayPart) >= 1 ? (
            <p className="note">{Number(dayPart)} {months[Number(monthPart) - 1]} {yearPart}</p>
          ) : null}
          <div className="setup-grid">
            <label className="field">Heure de début
              <TimeField value={timeValue} onChange={setTimeValue} />
            </label>
            <label className="field">Ville du mariage
              <input placeholder="Votre ville" value={draft.date.city} onChange={(event) => setDraft({ ...draft, date: { ...draft.date, city: event.target.value } })} />
            </label>
            <label className="field">Pays du mariage
              <input placeholder="Votre pays" value={draft.date.country} onChange={(event) => setDraft({ ...draft, date: { ...draft.date, country: event.target.value } })} />
            </label>
          </div>
          <p className="note">
            Ligne du bas : Fait avec ♡ · {draft.date.city || "votre ville"}, {draft.date.country || "votre pays"} · {yearPart || "année"}
          </p>
          <BlockSave on={dirty.date} />

          <h2>Lieux et carte</h2>
          <p className="note">L'adresse ouvre « Voir sur la carte » pour les invités. Un lien Google Maps reste possible.</p>
          {draft.ceremonies.map((ceremony, index) => {
            const query = ceremonyQuery(ceremony, draft);
            return (
              <div className="setup-card" key={`ceremony-${index}`}>
              <div className="setup-grid">
                <label className="field">Nom
                  <input value={ceremony.title} onChange={(event) => updateCeremony(index, { title: event.target.value })} />
                </label>
                <label className="field">Heure
                    <TimeField allowEmpty value={asTime(ceremony.time)} onChange={(time) => updateCeremony(index, { time })} />
                </label>
                <label className="field">Lieu
                  <input value={ceremony.venue} onChange={(event) => updateCeremony(index, { venue: event.target.value })} />
                </label>
                <label className="field">Adresse
                  <input value={ceremony.address} onChange={(event) => updateCeremony(index, { address: event.target.value })} />
                </label>
              </div>
                <label className="field">Lien Google Maps, si vous en avez un
                  <input value={/^https?:\/\//i.test(ceremony.mapQuery) ? ceremony.mapQuery : ""} onChange={(event) => updateCeremony(index, { mapQuery: event.target.value })} />
              </label>
                {query ? (
                  <a className="map-link" href={mapUrl(query)} target="_blank" rel="noreferrer">Voir sur la carte</a>
                ) : (
                  <p className="note">Indiquez l'adresse pour afficher la carte.</p>
                )}
            </div>
            );
          })}
          <button className="text-link" type="button" onClick={() => setDraft({ ...draft, ceremonies: [...draft.ceremonies, { title: "", time: "", venue: "", address: "", mapQuery: "" }] })}>
            Ajouter un lieu
          </button>
          <BlockSave on={dirty.places} />

          <h2>Page d'accueil</h2>
          <p className="note">Ces couleurs ne changent que le premier écran. Le reste de l'invitation garde les couleurs du site.</p>
          <div className="color-picks quad">
            <label className="field">Fond
              <input type="color" value={entrancePalette(draft).background} onChange={(event) => paintEntrance({ background: event.target.value })} />
            </label>
            <label className="field">Texte
              <input type="color" value={entrancePalette(draft).text} onChange={(event) => paintEntrance({ text: event.target.value })} />
            </label>
            <label className="field">Accent
              <input type="color" value={entrancePalette(draft).accent} onChange={(event) => paintEntrance({ accent: event.target.value })} />
            </label>
            <label className="field">Rideaux
              <input type="color" value={entrancePalette(draft).curtain} onChange={(event) => paintEntrance({ curtain: event.target.value })} />
            </label>
          </div>
          <p className="note">La photo apparaît sur ce premier écran, avant d'entrer dans la cérémonie. Vous pouvez la remplacer.</p>
          <FilePick
            label="Photo d'arrivée"
            onPick={(files) => { void uploadOne("entrance", files?.[0], (url) => setDraft((current) => ({ ...current, entrance: { ...current.entrance, photo: url } }))); }}
          />
          <FileSlot id="entrance" onRemove={() => setDraft({ ...draft, entrance: { ...draft.entrance, photo: "" } })} />
          {draft.entrance.photo ? (
            <PhotoPreview
              src={draft.entrance.photo}
              focus={draft.entrance.photoFocus}
              shape="arch"
              onFocus={(photoFocus) => setDraft({ ...draft, entrance: { ...draft.entrance, photoFocus } })}
              onRemove={() => setDraft({ ...draft, entrance: { ...draft.entrance, photo: "", photoFocus: "" } })}
            />
          ) : null}
          <BlockSave on={dirty.entrance} />

          <h2>Textes</h2>
          <p className="note">Chaque texte peut avoir une photo. Sur l'invitation, elles se placent différemment : au-dessus, à gauche, à droite, puis à côté du verset.</p>
          <label className="field">Phrase du faire-part
            <textarea rows={3} value={draft.invitation} onChange={(event) => setDraft({ ...draft, invitation: event.target.value })} />
          </label>
          <FilePick
            label="Photo de la phrase"
            onPick={(files) => { void uploadOne("invitation", files?.[0], (url) => setDraft((current) => ({ ...current, invitationPhoto: url }))); }}
          />
          <FileSlot id="invitation" onRemove={() => setDraft({ ...draft, invitationPhoto: "" })} />
          {draft.invitationPhoto ? (
            <PhotoPreview
              src={draft.invitationPhoto}
              focus={draft.invitationPhotoFocus}
              shape="wide"
              onFocus={(invitationPhotoFocus) => setDraft({ ...draft, invitationPhotoFocus })}
              onRemove={() => setDraft({ ...draft, invitationPhoto: "", invitationPhotoFocus: "" })}
            />
          ) : null}
          <label className="field">Citation du marié
            <textarea rows={2} value={draft.story.passages[0]?.quote || ""} onChange={(event) => updatePassage(0, { quote: event.target.value })} />
          </label>
          <label className="field">Texte du marié
            <textarea rows={3} value={draft.story.passages[0]?.text || ""} onChange={(event) => updatePassage(0, { text: event.target.value })} />
          </label>
          <FilePick
            label="Photo du marié"
            onPick={(files) => { void uploadOne("story-0", files?.[0], (url) => setDraft((current) => ({ ...current, story: { ...current.story, passages: current.story.passages.map((item, index) => index === 0 ? { ...item, photo: url } : item) } }))); }}
          />
          <FileSlot id="story-0" onRemove={() => updatePassage(0, { photo: "" })} />
          {draft.story.passages[0]?.photo ? (
            <PhotoPreview
              src={draft.story.passages[0].photo}
              focus={draft.story.passages[0].photoFocus}
              shape="portrait"
              onFocus={(photoFocus) => updatePassage(0, { photoFocus })}
              onRemove={() => updatePassage(0, { photo: "", photoFocus: "" })}
            />
          ) : null}
          <label className="field">Citation de la mariée
            <textarea rows={2} value={draft.story.passages[1]?.quote || ""} onChange={(event) => updatePassage(1, { quote: event.target.value })} />
          </label>
          <label className="field">Texte de la mariée
            <textarea rows={3} value={draft.story.passages[1]?.text || ""} onChange={(event) => updatePassage(1, { text: event.target.value })} />
          </label>
          <FilePick
            label="Photo de la mariée"
            onPick={(files) => { void uploadOne("story-1", files?.[0], (url) => setDraft((current) => ({ ...current, story: { ...current.story, passages: current.story.passages.map((item, index) => index === 1 ? { ...item, photo: url } : item) } }))); }}
          />
          <FileSlot id="story-1" onRemove={() => updatePassage(1, { photo: "" })} />
          {draft.story.passages[1]?.photo ? (
            <PhotoPreview
              src={draft.story.passages[1].photo}
              focus={draft.story.passages[1].photoFocus}
              shape="portrait"
              onFocus={(photoFocus) => updatePassage(1, { photoFocus })}
              onRemove={() => updatePassage(1, { photo: "", photoFocus: "" })}
            />
          ) : null}
          <label className="field">Verset
            <textarea rows={2} value={draft.verse.text} onChange={(event) => setDraft({ ...draft, verse: { ...draft.verse, text: event.target.value } })} />
          </label>
          <label className="field">Référence du verset
            <input value={draft.verse.reference} onChange={(event) => setDraft({ ...draft, verse: { ...draft.verse, reference: event.target.value } })} />
          </label>
          <FilePick
            label="Photo du verset"
            onPick={(files) => { void uploadOne("verse", files?.[0], (url) => setDraft((current) => ({ ...current, verse: { ...current.verse, photo: url } }))); }}
          />
          <FileSlot id="verse" onRemove={() => setDraft({ ...draft, verse: { ...draft.verse, photo: "" } })} />
          {draft.verse.photo ? (
            <PhotoPreview
              src={draft.verse.photo}
              focus={draft.verse.photoFocus}
              shape="portrait"
              onFocus={(photoFocus) => setDraft({ ...draft, verse: { ...draft.verse, photoFocus } })}
              onRemove={() => setDraft({ ...draft, verse: { ...draft.verse, photo: "", photoFocus: "" } })}
            />
          ) : null}
          <BlockSave on={dirty.texts} />

          <h2>Programme</h2>
          {draft.program.items.map((item, index) => (
            <div className="setup-grid setup-card" key={`program-${index}`}>
              <label className="field">Heure
                <TimeField allowEmpty value={asTime(item.time)} onChange={(time) => updateProgram(index, { time })} />
              </label>
              <label className="field">Étape
                <input value={item.title} onChange={(event) => updateProgram(index, { title: event.target.value })} />
              </label>
              <button className="text-link" type="button" onClick={() => removeProgram(index)}>Supprimer cette étape</button>
            </div>
          ))}
          <button className="hint" type="button" onClick={() => setDraft({ ...draft, program: { ...draft.program, items: [...draft.program.items, { time: "", title: "", icon: "✦", highlight: false }] } })} style={{ background: "none", border: 0, cursor: "pointer" }}>
            Ajouter une étape
          </button>
          <BlockSave on={dirty.program} />

          <h2>Couleurs du site</h2>
          <p className="note">Ces palettes colorent toute l'invitation. Elles sont séparées des couleurs de tenue.</p>
          <div className="palette-grid">
              {wedding.themes.map((theme) => (
              <button key={theme.id} type="button" className={draft.colorChoice === theme.id ? "on" : ""} onClick={() => pickPalette(theme.id)}>
                <span style={{ background: theme.colors.accent }} />
                {theme.name}
              </button>
            ))}
          </div>
          <div className="color-picks">
            <label className="field">Fond
              <input type="color" value={draft.colors.background} onChange={(event) => paintCustom({ background: event.target.value })} />
          </label>
            <label className="field">Texte
              <input type="color" value={draft.colors.text} onChange={(event) => paintCustom({ text: event.target.value })} />
          </label>
            <label className="field">Accent
              <input type="color" value={draft.colors.accent} onChange={(event) => paintCustom({ accent: event.target.value })} />
          </label>
          </div>
          <BlockSave on={dirty.colors} />

          <h2>Dress code</h2>
          <p className="note">Choisissez une couleur, puis écrivez son nom en dessous. Les invités s'en servent pour se repérer.</p>
          <label className="field">Consigne
            <textarea rows={2} value={draft.dressCode.text} onChange={(event) => setDraft({ ...draft, dressCode: { ...draft.dressCode, enabled: true, text: event.target.value } })} />
          </label>
          {draft.dressCode.colors.map((color, index) => (
            <div className="dress-row" key={`dress-${index}`}>
              <input type="color" aria-label={`Couleur ${index + 1}`} value={color.hex} onChange={(event) => updateDressColor(index, { hex: event.target.value })} />
              <label className="field">Nom de la couleur
                <input value={color.name} onChange={(event) => updateDressColor(index, { name: event.target.value })} />
              </label>
              <button className="text-link" type="button" onClick={() => updateDressColor(index, null)}>Retirer</button>
            </div>
          ))}
          <button className="text-link" type="button" onClick={() => setDraft({ ...draft, dressCode: { ...draft.dressCode, enabled: true, colors: [...draft.dressCode.colors, { name: "", hex: "#1b3a5f" }] } })}>
            Ajouter une couleur
          </button>
          <BlockSave on={dirty.dress} />

          <h2>Photos affichées</h2>
          <p className="note">
            {driveConnected && slug
              ? "Ces photos s'affichent sur l'invitation et sont stockées dans votre Drive. Indiquez le lieu sous chacune. Vous pouvez les remplacer."
              : "Connectez votre Google Drive et enregistrez la fiche, puis ajoutez les photos. Chaque couple a son propre dossier."}
          </p>
          <FilePick
            label="Photo principale"
            onPick={(files) => { void uploadOne("hero", files?.[0], (url) => setDraft((current) => ({ ...current, photos: { ...current.photos, hero: { src: url, alt: "Photo du couple" } } }))); }}
          />
          <FileSlot id="hero" onRemove={() => setDraft({ ...draft, photos: { ...draft.photos, hero: { src: "", alt: "" } } })} />
          {draft.photos.hero.src ? (
            <PhotoPreview
              src={draft.photos.hero.src}
              focus={draft.photos.hero.focus}
              shape="wide"
              onFocus={(focus) => setDraft({ ...draft, photos: { ...draft.photos, hero: { ...draft.photos.hero, focus } } })}
              onRemove={() => setDraft({ ...draft, photos: { ...draft.photos, hero: { src: "", alt: "" } } })}
            />
          ) : null}
          <FilePick
            label="Autres photos"
            multiple
            onPick={(files) => { void addGallery(files); }}
          />
          <FileSlot id="gallery" />
          {draft.photos.gallery.map((photo, index) => photo.src ? (
            <div className="photo-edit" key={`${photo.src}-${index}`}>
              <PhotoPreview
                src={photo.src}
                focus={photo.focus}
                shape="portrait"
                onFocus={(focus) => {
                  const gallery = draft.photos.gallery.map((item, itemIndex) => (itemIndex === index ? { ...item, focus } : item));
                  setDraft({ ...draft, photos: { ...draft.photos, gallery } });
                }}
                onRemove={() => removeGallery(index)}
              />
              <label className="field">Lieu de la photo
                <input value={photo.place || ""} onChange={(event) => updateGallery(index, event.target.value)} />
              </label>
              <FilePick
                label="Remplacer"
                hint="Choisir une autre photo"
                onPick={(files) => { void uploadOne(`gallery-${index}`, files?.[0], (url) => replaceGallery(index, url)); }}
              />
              <FileSlot id={`gallery-${index}`} />
            </div>
          ) : null)}
          {!driveConnected || !slug ? <p className="note">Connectez Google Drive et enregistrez la fiche avant d'envoyer les photos du site.</p> : null}
          <BlockSave on={dirty.photos} />

          <h2>Album Google Photos des invités</h2>
          <p className="note">
            Comme sur l'invitation de Jessica et Magloire : les invités ouvrent l'album, voient les photos déjà là, et cliquent sur « Add photos ». Dans Google Photos : Nouvel album → Partager → Créer un lien → autoriser les autres à ajouter des photos. Collez ensuite le lien photos.app.goo.gl.
          </p>
          <label className="field">Lien de l'album partagé
            <input
              type="url"
              placeholder="https://photos.app.goo.gl/…"
              value={draft.guestAlbum.href}
              onChange={(event) => setDraft({ ...draft, guestAlbum: { ...draft.guestAlbum, href: event.target.value, enabled: true } })}
            />
          </label>
          {draft.guestAlbum.href ? (
            <p className="note">
              Aperçu : <a href={draft.guestAlbum.href} target="_blank" rel="noreferrer">ouvrir l'album</a>
            </p>
          ) : null}
          <BlockSave on={dirty.album} />

          <h2>Repas</h2>
          <p className="note">Ajoutez une catégorie, par exemple entrée, plat de résistance ou dessert, puis le détail (salade, …). S'il n'y a aucune catégorie, cette partie n'apparaît pas.</p>
          <label className="field">Un mot au-dessus de la liste, si besoin
            <textarea rows={2} value={draft.meals?.note || ""} onChange={(event) => setDraft({ ...draft, meals: { note: event.target.value, items: draft.meals?.items || [] } })} />
          </label>
          {(draft.meals?.items || []).map((item, index) => (
            <div className="setup-grid setup-card" key={`meal-${index}`}>
              <label className="field">Catégorie
                <input value={item.name} placeholder="Entrée" onChange={(event) => updateMeal(index, { name: event.target.value })} />
              </label>
              <label className="field">Détail
                <textarea rows={3} value={item.detail} placeholder="Salade, crudités…" onChange={(event) => updateMeal(index, { detail: event.target.value })} />
              </label>
              <button className="text-link" type="button" onClick={() => updateMeal(index, null)}>Retirer</button>
            </div>
          ))}
          <button className="text-link" type="button" onClick={() => setDraft({ ...draft, meals: { note: draft.meals?.note || "", items: [...(draft.meals?.items || []), { name: "", detail: "" }] } })}>
            Ajouter une catégorie
          </button>
          <BlockSave on={dirty.meals} />

          <h2>Cadeaux</h2>
          <label className="field">Message pour expliquer comment offrir un cadeau
            <textarea rows={3} value={draft.gifts.text} onChange={(event) => setDraft({ ...draft, gifts: { ...draft.gifts, text: event.target.value } })} />
          </label>
          <BlockSave on={dirty.gifts} />

          <h2>Musique de fond</h2>
          <p className="note">Le fichier est enregistré dans votre Google Drive. Connectez d'abord votre compte Google. Vous pouvez le remplacer. Sur l'invitation, lecture et pause sont à gauche.</p>
          <FilePick
            label="Fichier musical"
            accept="audio/*"
            onPick={(files) => {
              void uploadOne("music", files?.[0], (url, name) => setDraft((current) => ({
                ...current,
                music: { ...current.music, background: { enabled: true, src: url, name: name || "Morceau" } },
              })), "musique");
            }}
          />
          <FileSlot id="music" onRemove={() => setDraft({ ...draft, music: { ...draft.music, background: { enabled: false, src: "", name: "" } } })} />
          {draft.music.background.name ? <p className="music-title">{draft.music.background.name}</p> : null}
          {draft.music.background.src ? (
            <div className="music-actions">
              <audio ref={musicRef} src={draft.music.background.src} preload="none" />
              <button className="line-btn" type="button" onClick={() => void musicRef.current?.play()}>Lecture</button>
              <button className="line-btn" type="button" onClick={() => musicRef.current?.pause()}>Pause</button>
              <button className="text-link" type="button" onClick={() => { setDraft({ ...draft, music: { ...draft.music, background: { enabled: false, src: "", name: "" } } }); clearSlot("music"); }}>Supprimer</button>
            </div>
          ) : null}
          <BlockSave on={dirty.music} />

          <h2>Messages des invités</h2>
          <p className="note">Le livre d'or s'ouvre sur une page à part. Les invités ne voient pas les messages des autres.</p>
          <a className="line-btn" href="/commencer/messages">Voir les messages</a>
          <a className="line-btn" href="/commencer/qr">QR code à imprimer</a>

          <h2>Lien à partager</h2>
          <p className="note">Le nom reprend les prénoms. Vous pouvez le changer : l'adresse se met à jour tout de suite, et Enregistrer la conserve.</p>
          <label className="field">Nom du lien
            <span className="slug-field">
              <span>i/</span>
              <input
                value={slugEdited ? slugInput : coupleSlug(draft)}
                onChange={(event) => {
                  setSlugEdited(true);
                  setSlugInput(event.target.value);
                }}
              />
            </span>
          </label>
          <p className="note">{inviteUrl(proposedSlug(), shareStamp(draft))}</p>
          <p className="note">Écrivez le message tel qu'il doit partir. Le lien reste en première ligne, pour que WhatsApp place la carte en grand au-dessus du texte. L'aperçu change tout de suite. Enregistrer le conserve avec la fiche.</p>
          <label className="field">Message
            <textarea
              rows={6}
              value={draft.seo?.shareText || ""}
              placeholder={`${coupleFullLine(draft)} se marient`}
              onChange={(event) => setDraft({ ...draft, seo: { ...draft.seo, shareText: event.target.value } })}
            />
          </label>
          <p className="kicker">Aperçu</p>
          <pre className="share-preview">{shareMessage(draft, inviteUrl(proposedSlug(), shareStamp(draft)))}</pre>
          <BlockSave on={dirty.share} />

          {message ? <p className="note">{message}</p> : null}
          {slug ? (
            <>
            <p className="prose">
                Invitation : <a href={`/i/${proposedSlug()}`}>/i/{proposedSlug()}</a>
              </p>
              <p className="note">Ce lien ouvre seulement l'invitation. Personne n'entre dans votre compte.</p>
              <div className="share-row">
                <a href={shareLinks().whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>
                <a href={shareLinks().mail}>E-mail</a>
                <a href={shareLinks().sms}>SMS</a>
                <button type="button" onClick={() => void copyInvite()}>Copier le lien</button>
              </div>
            </>
          ) : null}
        </section>
      ) : null}
      {drivePrompt ? (
        <div className="save-popup" role="dialog" aria-modal="true" aria-label="Google Drive">
          <div>
            <p className="kicker">Google Drive</p>
            <p className="prose">
              {drivePrompt === "musique"
                ? "Pour ajouter une musique, connectez d'abord un compte Google Drive."
                : "Pour ajouter une photo, connectez d'abord un compte Google Drive."}
            </p>
            <button className="line-btn" type="button" onClick={() => void connectDrive()}>
              Connecter Google Drive
            </button>
            <button className="text-link" type="button" onClick={() => setDrivePrompt("")}>
              Fermer
            </button>
          </div>
        </div>
      ) : null}
      {popup ? (
        <div className="save-popup" role="dialog" aria-modal="true" aria-label="Enregistrement">
          <div>
            <p className="kicker">Enregistré</p>
            <p className="prose">{popup}</p>
            <button className="line-btn save-block is-dirty" type="button" onClick={() => setPopup("")}>Fermer</button>
          </div>
        </div>
      ) : null}
      {copied ? <p className="toast">Lien copié</p> : null}
    </div>
  );

  function updateMeal(index: number, patch: Partial<{ name: string; detail: string }> | null) {
    const items = draft.meals?.items || [];
    const next = patch
      ? items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
      : items.filter((_, itemIndex) => itemIndex !== index);
    setDraft({ ...draft, meals: { note: draft.meals?.note || "", items: next } });
  }

  function updateCeremony(index: number, patch: Partial<WeddingConfig["ceremonies"][number]>) {
    const ceremonies = draft.ceremonies.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
    setDraft({ ...draft, ceremonies });
  }

  function updatePassage(index: number, patch: Partial<WeddingConfig["story"]["passages"][number]>) {
    const passages = draft.story.passages.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
    setDraft({ ...draft, story: { ...draft.story, passages } });
  }

  function updateProgram(index: number, patch: Partial<WeddingConfig["program"]["items"][number]>) {
    const items = draft.program.items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
    setDraft({ ...draft, program: { ...draft.program, items } });
  }

  function removeProgram(index: number) {
    const items = draft.program.items.filter((_, itemIndex) => itemIndex !== index);
    setDraft({ ...draft, program: { ...draft.program, items } });
  }

  function updateDressColor(index: number, patch: Partial<WeddingConfig["dressCode"]["colors"][number]> | null) {
    const colors = patch
      ? draft.dressCode.colors.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
      : draft.dressCode.colors.filter((_, itemIndex) => itemIndex !== index);
    setDraft({ ...draft, dressCode: { ...draft.dressCode, enabled: true, colors } });
  }

  function updateGallery(index: number, place: string) {
    const gallery = draft.photos.gallery.map((item, itemIndex) =>
      itemIndex === index ? { ...item, place, alt: place || item.alt } : item,
    );
    setDraft({ ...draft, photos: { ...draft.photos, gallery } });
  }

  function replaceGallery(index: number, src: string) {
    const gallery = draft.photos.gallery.map((item, itemIndex) => (itemIndex === index ? { ...item, src } : item));
    setDraft({ ...draft, photos: { ...draft.photos, gallery } });
  }

  function removeGallery(index: number) {
    const gallery = draft.photos.gallery.filter((_, itemIndex) => itemIndex !== index);
    setDraft({ ...draft, photos: { ...draft.photos, gallery } });
  }
}
