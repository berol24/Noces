"use client";

import { useParams } from "next/navigation";
import { Album } from "@/components/Album";

export default function PhotosPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;
  if (!slug) return null;
  return <Album slug={slug} />;
}
