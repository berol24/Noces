import type { WeddingConfig } from "@/wedding.config";

export function filledProgram(wedding: WeddingConfig) {
  return wedding.program.items.filter((item) => item.time.trim() || item.title.trim());
}

export function filledCeremonies(wedding: WeddingConfig) {
  return wedding.ceremonies.filter((ceremony) => ceremony.time.trim() || ceremony.venue.trim() || ceremony.address.trim());
}

export function filledPassages(wedding: WeddingConfig) {
  return wedding.story.passages.filter((passage) => passage.quote.trim() || passage.text.trim() || passage.photo);
}

export function filledDressColors(wedding: WeddingConfig) {
  return wedding.dressCode.colors.filter((color) => color.name.trim());
}

export function filledSongs(wedding: WeddingConfig) {
  return wedding.music.songs.filter((song) => song.title.trim() || song.src.trim());
}
