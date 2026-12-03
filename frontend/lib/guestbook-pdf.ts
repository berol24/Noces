import { jsPDF } from "jspdf";
import type { WeddingConfig } from "@/wedding.config";
import { getToken } from "@/lib/api";
import { coupleFullLine, fullDate, placeLine } from "@/lib/text";
import { paletteOf } from "@/lib/theme";

export type GuestBookNote = {
  kind: "book" | "meal";
  name: string;
  message: string;
  menu: string;
  createdAt: string;
};

type Ink = { name: string; hex: string };
type Photo = { data: string; format: "PNG" | "JPEG"; width: number; height: number };

const CREAM = "#f6f1e8";
const INK = "#1c2430";

function rgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "").trim();
  const full = value.length === 3 ? value.split("").map((item) => item + item).join("") : value.padEnd(6, "0").slice(0, 6);
  return [0, 2, 4].map((index) => Number.parseInt(full.slice(index, index + 2), 16) || 0) as [number, number, number];
}

function luminance(hex: string) {
  const [red, green, blue] = rgb(hex);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function dressInks(config: WeddingConfig | null): Ink[] {
  const named = (config?.dressCode.colors || []).filter((color) => /^#?[0-9a-f]{3,8}$/i.test(color.hex.trim()));
  if (named.length) return named.map((color) => ({ name: color.name.trim(), hex: color.hex }));
  const palette = config ? paletteOf(config) : null;
  return [
    { name: "", hex: palette?.background || "#1b2430" },
    { name: "", hex: palette?.accent || "#c6a15b" },
    { name: "", hex: palette?.accentDeep || "#c9848f" },
  ];
}

async function loadImage(src: string): Promise<Photo | null> {
  if (!src) return null;
  try {
    const headers = new Headers();
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(src, { headers });
    if (!response.ok) return null;
    const blob = await response.blob();
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("image"));
      reader.readAsDataURL(blob);
    });
    const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error("image"));
      image.src = data;
    });
    const format = blob.type.includes("png") ? "PNG" : "JPEG";
    return { data, format, width: size.width || 1, height: size.height || 1 };
  } catch {
    return null;
  }
}

function paint(pdf: jsPDF, hex: string) {
  pdf.setFillColor(...rgb(hex));
}

function write(pdf: jsPDF, hex: string) {
  pdf.setTextColor(...rgb(hex));
}

function rule(pdf: jsPDF, x: number, y: number, width: number, hex: string) {
  pdf.setDrawColor(...rgb(hex));
  pdf.setLineWidth(0.25);
  pdf.line(x, y, x + width, y);
}

function formatWhen(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const time = date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return `${day} · ${time}`;
}

function sanitize(value: string) {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/œ/g, "oe")
    .replace(/Œ/g, "Oe")
    .replace(/[^\n\r\t\x20-\xFF]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function fileStamp(config: WeddingConfig | null) {
  const iso = config?.date.iso?.slice(0, 10) || "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const day = config?.date.day?.padStart(2, "0");
  const month = config?.date.monthNumber?.padStart(2, "0");
  const year = config?.date.year;
  return day && month && year ? `${year}-${month}-${day}` : "";
}

function fitPhoto(photo: Photo, maxWidth: number, maxHeight: number) {
  const ratio = photo.width / photo.height;
  let width = maxWidth;
  let height = width / ratio;
  if (height > maxHeight) {
    height = maxHeight;
    width = height * ratio;
  }
  return { width, height };
}

export async function downloadGuestbook(
  config: WeddingConfig | null,
  notes: GuestBookNote[],
  onProgress?: (percent: number) => void,
) {
  const report = (percent: number) => onProgress?.(Math.max(0, Math.min(100, Math.round(percent))));
  report(6);
  const inks = dressInks(config);
  const ordered = [...inks].sort((left, right) => luminance(left.hex) - luminance(right.hex));
  const dark = ordered[0]?.hex || "#1b2430";
  const gold = ordered[ordered.length - 1]?.hex || "#c6a15b";
  const rose = ordered[Math.min(1, ordered.length - 1)]?.hex || gold;
  const names = config ? coupleFullLine(config).replace(/\s+&\s+/, "  &  ") : "Les mariés";
  const when = config ? fullDate(config) : "";
  const place = config ? placeLine(config).replace(/^,\s*|,\s*$/g, "") : "";
  const phrase = sanitize(config?.invitation || "");
  report(18);
  const photo = config?.photos.hero.src ? await loadImage(config.photos.hero.src) : null;
  report(42);
  const messages = [...notes]
    .sort((left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime())
    .map((note) => ({
      name: note.name.trim() || "Un invité",
      text: sanitize([note.kind === "meal" && note.menu ? `Menu : ${note.menu}` : "", note.message.trim()].filter(Boolean).join("\n")),
      when: formatWhen(note.createdAt),
    }))
    .filter((note) => note.text);

  const pdf = new jsPDF({ unit: "mm", format: "a5" });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();

  paint(pdf, dark);
  pdf.rect(0, 0, width, height, "F");
  pdf.setDrawColor(...rgb(gold));
  pdf.setLineWidth(0.4);
  pdf.rect(8, 8, width - 16, height - 16);

  let textTop = 62;
  if (photo) {
    const fitted = fitPhoto(photo, width - 36, 108);
    const photoX = (width - fitted.width) / 2;
    const photoY = 16;
    pdf.setDrawColor(...rgb(gold));
    pdf.setLineWidth(0.3);
    pdf.rect(photoX - 1.4, photoY - 1.4, fitted.width + 2.8, fitted.height + 2.8);
    pdf.addImage(photo.data, photo.format, photoX, photoY, fitted.width, fitted.height);
    textTop = photoY + fitted.height + 12;
  }

  write(pdf, gold);
  pdf.setFont("times", "normal");
  pdf.setFontSize(9);
  pdf.text("LIVRE D'OR", width / 2, textTop, { align: "center" });
  write(pdf, "#f7f1e8");
  pdf.setFont("times", "italic");
  pdf.setFontSize(photo ? 20 : 28);
  const title = pdf.splitTextToSize(names, width - 28);
  pdf.text(title, width / 2, textTop + 10, { align: "center" });
  write(pdf, gold);
  pdf.setFont("times", "normal");
  pdf.setFontSize(11);
  const subtitle = [when, place].filter(Boolean).join("  ·  ");
  if (subtitle) pdf.text(subtitle, width / 2, textTop + 12 + title.length * 8, { align: "center" });

  const named = inks.filter((ink) => ink.name).slice(0, 3);
  let swatchX = (width - named.length * 28) / 2;
  named.forEach((ink) => {
    paint(pdf, ink.hex);
    pdf.circle(swatchX + 2.2, height - 18, 2, "F");
    write(pdf, "#f7f1e8");
    pdf.setFont("times", "normal");
    pdf.setFontSize(7);
    const label = pdf.splitTextToSize(ink.name, 20);
    pdf.text(label[0] || "", swatchX + 6, height - 17);
    swatchX += 28;
  });
  report(58);

  const margin = 16;
  const contentWidth = width - margin * 2;
  const bottom = height - 16;
  let y = 24;

  const newCreamPage = () => {
    pdf.addPage();
    paint(pdf, CREAM);
    pdf.rect(0, 0, width, height, "F");
    y = 20;
  };

  const ensureRoom = (needed: number) => {
    if (y + needed <= bottom) return;
    newCreamPage();
  };

  newCreamPage();
  write(pdf, rose);
  pdf.setFont("times", "italic");
  pdf.setFontSize(12);
  pdf.text("Pour vous, qui étiez là", width / 2, y, { align: "center" });
  y += 12;
  write(pdf, INK);
  pdf.setFontSize(22);
  const opening = pdf.splitTextToSize(sanitize(names), contentWidth);
  pdf.text(opening, width / 2, y, { align: "center" });
  y += opening.length * 8 + 2;
  rule(pdf, 36, y, width - 72, gold);
  y += 10;

  if (phrase) {
    write(pdf, INK);
    pdf.setFont("times", "italic");
    pdf.setFontSize(11);
    const lineHeight = 5.6;
    phrase.split(/\n/).forEach((paragraph) => {
      const lines = paragraph ? pdf.splitTextToSize(paragraph, contentWidth) : [""];
      lines.forEach((line: string) => {
        ensureRoom(lineHeight);
        if (line) pdf.text(line, margin, y);
        y += lineHeight;
      });
      y += 2;
    });
    y += 4;
  }

  ensureRoom(22);
  write(pdf, "#5c5348");
  pdf.setFont("times", "normal");
  pdf.setFontSize(10);
  const dedication = pdf.splitTextToSize(
    "Ces pages gardent les mots laissés pour votre mariage. Un livre à imprimer, à relire, et à conserver.",
    contentWidth,
  );
  dedication.forEach((line: string) => {
    ensureRoom(5);
    pdf.text(line, width / 2, y, { align: "center" });
    y += 5;
  });
  y += 4;
  ensureRoom(8);
  write(pdf, gold);
  pdf.setFont("times", "italic");
  pdf.setFontSize(11);
  pdf.text(
    messages.length ? `${messages.length} message${messages.length > 1 ? "s" : ""}` : "En attente de vos messages",
    width / 2,
    y,
    { align: "center" },
  );
  report(70);

  const openLeaf = () => {
    newCreamPage();
  };

  if (messages.length) openLeaf();
  messages.forEach((note, index) => {
    pdf.setFont("times", "normal");
    pdf.setFontSize(11);
    const body = pdf.splitTextToSize(note.text, width - 36);
    const block = 18 + body.length * 5.4;
    if (y + block > height - 18) openLeaf();
    write(pdf, rose);
    pdf.setFont("times", "italic");
    pdf.setFontSize(16);
    pdf.text(note.name, 18, y);
    rule(pdf, 18, y + 2.5, 24, gold);
    if (note.when) {
      write(pdf, "#8a7d6e");
      pdf.setFont("times", "normal");
      pdf.setFontSize(8);
      pdf.text(note.when, 18, y + 8);
    }
    write(pdf, INK);
    pdf.setFont("times", "normal");
    pdf.setFontSize(11);
    pdf.text(body, 18, y + 16);
    y += block + 10;
    if (index < messages.length - 1 && y < height - 22) {
      rule(pdf, width / 2 - 12, y - 6, 24, gold);
    }
    report(70 + ((index + 1) / messages.length) * 22);
  });

  report(94);
  pdf.addPage();
  paint(pdf, dark);
  pdf.rect(0, 0, width, height, "F");
  pdf.setDrawColor(...rgb(gold));
  pdf.setLineWidth(0.45);
  pdf.rect(8, 8, width - 16, height - 16);
  pdf.setLineWidth(0.18);
  pdf.rect(13, 13, width - 26, height - 26);

  const center = width / 2;
  const ornament = (cy: number, size: number) => {
    pdf.setDrawColor(...rgb(gold));
    pdf.setLineWidth(0.3);
    pdf.line(center, cy - size, center + size, cy);
    pdf.line(center + size, cy, center, cy + size);
    pdf.line(center, cy + size, center - size, cy);
    pdf.line(center - size, cy, center, cy - size);
  };

  ornament(48, 3.2);
  write(pdf, gold);
  pdf.setFont("times", "normal");
  pdf.setFontSize(11);
  pdf.text("M E R C I", center, 64, { align: "center" });

  write(pdf, "#f7f1e8");
  pdf.setFont("times", "italic");
  pdf.setFontSize(22);
  const farewell = pdf.splitTextToSize(sanitize(names), width - 40);
  pdf.text(farewell, center, 80, { align: "center" });
  let cursor = 80 + farewell.length * 9 + 2;
  rule(pdf, center - 16, cursor, 32, gold);
  cursor += 14;
  write(pdf, "#f7f1e8");
  pdf.setFont("times", "italic");
  pdf.setFontSize(13);
  sanitize("Pour votre présence,\nvos mots et votre joie.\nCe livre les garde,\npour les relire longtemps.")
    .split("\n")
    .forEach((line) => {
      pdf.text(line, center, cursor, { align: "center" });
      cursor += 7.4;
    });
  cursor += 8;
  write(pdf, gold);
  pdf.setFont("times", "normal");
  pdf.setFontSize(10);
  if (when) {
    pdf.text(sanitize(when), center, cursor, { align: "center" });
    cursor += 6;
  }
  if (place) pdf.text(sanitize(place), center, cursor, { align: "center" });

  if (named.length) {
    let dot = center - ((named.length - 1) * 9) / 2;
    named.forEach((ink) => {
      paint(pdf, ink.hex);
      pdf.circle(dot, height - 46, 1.7, "F");
      dot += 9;
    });
  }
  ornament(height - 36, 2.2);
  write(pdf, gold);
  pdf.setFont("times", "italic");
  pdf.setFontSize(12);
  pdf.text("Fin", center, height - 26, { align: "center" });

  const total = pdf.getNumberOfPages();
  for (let leaf = 2; leaf < total; leaf += 1) {
    pdf.setPage(leaf);
    write(pdf, "#8a7d6e");
    pdf.setFont("times", "italic");
    pdf.setFontSize(8);
    pdf.text(String(leaf), width / 2, height - 8, { align: "center" });
  }

  const file = config
    ? coupleFullLine(config).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase()
    : "mariage";
  const stamp = fileStamp(config);
  report(100);
  pdf.save(`livre-or-${file || "mariage"}${stamp ? `-${stamp}` : ""}.pdf`);
}
