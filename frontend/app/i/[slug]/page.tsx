import { InvitationView } from "@/components/InvitationView";
import { loadPublicWedding } from "@/lib/public-wedding";
import { coupleLine, fullDate, publishedSite, shareStamp } from "@/lib/text";
import { paletteOf, rootThemeCss } from "@/lib/theme";
import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const config = await loadPublicWedding(slug);
  if (!config) return { title: "Noces" };
  const place = [config.date.city, config.date.country].filter(Boolean).join(", ");
  const title = coupleLine(config);
  const description = [fullDate(config), place].filter(Boolean).join(" · ");
  const stamp = shareStamp(config);
  const image = stamp ? `${publishedSite}/api/carte/${slug}/${stamp}` : `${publishedSite}/api/carte/${slug}`;
  const pageUrl = stamp ? `${publishedSite}/i/${slug}/d/${stamp}` : `${publishedSite}/i/${slug}`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "Noces",
      locale: "fr_FR",
      url: pageUrl,
      images: [{ url: image, width: 1200, height: 630, type: "image/png", alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function InvitationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loaded = await loadPublicWedding(slug);
  const config = loaded ? { ...loaded, drive: { slug, connected: loaded.drive?.connected } } : null;

  return (
    <>
      {config ? <style dangerouslySetInnerHTML={{ __html: rootThemeCss(paletteOf(config)) }} /> : null}
      <InvitationView slug={slug} initial={config} />
    </>
  );
}
