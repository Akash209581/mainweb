import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import { PageHeader } from "@/components/common/page-header";
import { Section } from "@/components/common/section";
import { prisma } from "@/lib/prisma/client";
import { publicConferenceWhere } from "@/lib/config/conference";
import { memoize } from "@/lib/cache";

export const metadata: Metadata = { title: "About", description: "Learn about the conference." };
export const dynamic = "force-dynamic";
type HomeSection = { id: string; fields?: Record<string, string | undefined> };

function imageUrl(source: string) {
  if (/^https?:\/\//.test(source) || source.startsWith("data:")) return source;
  if (source.startsWith("/ICGIT/")) return source;
  return `/ICGIT/${source.replace(/^\//, "")}`;
}

export default async function AboutPage() {
  const content = await memoize("about_page_home_content", 5000, async () => {
    let localSections: HomeSection[] = [];
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(process.cwd(), "storage", "settings.json"), "utf8"));
      if (Array.isArray(saved.sections)) localSections = saved.sections;
    } catch {}
    try {
      const conference = await prisma.conference.findFirst({
        where: publicConferenceWhere(),
        include: { venue: true, settings: { where: { key: "page_content_home" } } }
      });
      const saved = conference?.settings[0]?.value;
      return {
        sections: Array.isArray(saved) ? saved as HomeSection[] : localSections,
        name: conference?.name || "ICGIT 2026",
        city: conference?.venue?.city || "Dubai",
        venue: conference?.venue?.name || "Dubai World Trade Centre"
      };
    } catch {
      return { sections: localSections, name: "ICGIT 2026", city: "Dubai", venue: "Dubai World Trade Centre" };
    }
  });
  const fields = content.sections.find((section) => section.id === "about")?.fields || {
    badge: "🚀 About the Conference",
    title: "Shaping the Future Together",
    paragraph1: `${content.name} is the world's most anticipated gathering of global innovators, technology pioneers, academic researchers, and business leaders. Now in its 8th edition, this conference serves as a global platform for exchange of cutting-edge ideas across AI, blockchain, green technology, digital transformation, and sustainable innovation.`,
    paragraph2: `Hosted in ${content.city} — the world's innovation hub — ${content.name} features 120+ expert speakers, 40+ interactive sessions, live demos, startup showcases, and exclusive networking dinners bringing together 2,000+ delegates from 80+ countries.`,
    aboutImage: "/about_banner.avif"
  };
  const first = fields.paragraph1 || fields.desc1 || "";
  const second = fields.paragraph2 || fields.desc2 || "";
  const text = first && second && !first.includes(second)
    ? `${first}\n\n${second}`
    : first || second ||
      `${content.name} is the world's most anticipated gathering of global innovators, technology pioneers, academic researchers, and business leaders.\n\nHosted in ${content.city} — the world's innovation hub — ${content.name} features 120+ expert speakers, 40+ interactive sessions, live demos, startup showcases, and exclusive networking dinners.`;
  const paragraphs = text.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
  const title = [fields.title || "Pioneering the Next Era of", fields.titleColor || "Technological Breakthroughs"].join(" ");
  return (
    <>
      <PageHeader eyebrow={fields.badge || "About the Conference"} title={title} description={paragraphs[0] || ""} />
      <Section className="pt-0">
        <div className="container grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-5 text-sm leading-7 text-muted">
            {paragraphs.slice(1).map((paragraph, index) => <p key={index} className="whitespace-pre-line">{paragraph}</p>)}
          </div>
          <figure className="overflow-hidden rounded-xl border border-border/40 bg-surface/30">
            <img src={imageUrl(fields.aboutImage || "/about_banner.avif")} alt="Conference venue" className="w-full object-cover" />
            <figcaption className="p-4 text-sm text-muted">{fields.aboutVenueCaption || `📍 ${content.venue}, ${content.city}`}</figcaption>
          </figure>
        </div>
      </Section>
    </>
  );
}
