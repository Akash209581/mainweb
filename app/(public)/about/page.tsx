import { readPublicContent } from "@/lib/config/public-content";
import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { Skyline } from "@/components/home/skyline";
import { prisma } from "@/lib/prisma/client";
import { publicConferenceWhere } from "@/lib/config/conference";
import { memoize } from "@/lib/cache";

export const metadata: Metadata = { title: "About", description: "Learn about the conference." };
export const dynamic = "force-dynamic";
type HomeSection = { id: string; fields?: Record<string, string | undefined> };
type Track = { id?: string; name?: string; summary?: string; published?: boolean };

const publishedTracks = (value: unknown) =>
  (Array.isArray(value) ? (value as Track[]) : []).filter((track) => track?.name && track.published !== false);

/** Dates saved with the home page's About section: m1_title, m1_date, m2_title and so on. */
function milestones(fields: Record<string, string | undefined>) {
  return Array.from({ length: 8 }, (_, index) => ({
    title: fields[`m${index + 1}_title`],
    date: fields[`m${index + 1}_date`]
  })).filter((item) => item.title && item.date);
}

function imageUrl(source: string) {
  if (/^https?:\/\//.test(source) || source.startsWith("data:")) return source;
  if (source.startsWith("/ICGIT/")) return source;
  return `/ICGIT/${source.replace(/^\//, "")}`;
}

export default async function AboutPage() {
  const content = await memoize("about_page_home_content", 5000, async () => {
    let localSections: HomeSection[] = [];
    let localTracks: Track[] = [];
    const localDates = (await readPublicContent()).conference?.dates;
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(process.cwd(), "storage", "settings.json"), "utf8"));
      if (Array.isArray(saved.sections)) localSections = saved.sections;
      localTracks = publishedTracks(saved.tracks);
    } catch {}
    try {
      const conference = await prisma.conference.findFirst({
        where: publicConferenceWhere(),
        include: { venue: true, settings: { where: { key: { in: ["page_content_home", "scientific_tracks"] } } } }
      });
      const setting = (key: string) => conference?.settings.find((row) => row.key === key)?.value;
      const saved = setting("page_content_home");
      const savedTracks = setting("scientific_tracks");
      return {
        sections: Array.isArray(saved) ? saved as HomeSection[] : localSections,
        tracks: Array.isArray(savedTracks) ? publishedTracks(savedTracks) : localTracks,
        dates: localDates,
        name: conference?.name || "ICGIT 2026",
        city: conference?.venue?.city || "Dubai",
        venue: conference?.venue?.name || "Dubai World Trade Centre"
      };
    } catch {
      return { sections: localSections, tracks: localTracks, dates: localDates, name: "ICGIT 2026", city: "Dubai", venue: "Dubai World Trade Centre" };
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
  const hero = content.sections.find((section) => section.id === "hero")?.fields || {};
  const venue = hero.heroVenue || `${content.venue}, ${content.city}`;
  const dates = hero.heroDates || content.dates;
  const keyDates = milestones(fields);
  // The first paragraph introduces the page; the rest sits beside the photo.
  const [lead, ...details] = paragraphs;
  const withoutEmoji = (value: string) => value.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, "");

  return (
    <div className="about">
      <section className="hero-field about-top" data-dark-top>
        <Skyline place={venue} />
        <div className="about-intro">
          <h1>
            <span className="hero-series">{withoutEmoji(fields.badge || "About the conference")}</span>{" "}
            {title}
          </h1>
          {lead && <p>{lead}</p>}
        </div>
      </section>

      <section className="about-story">
        <img src={imageUrl(fields.aboutImage || "/about_banner.avif")} alt="Conference audience" />
        <div>
          {details.map((paragraph, index) => (
            <p key={index} className={index ? undefined : "about-statement"}>
              {paragraph}
            </p>
          ))}
          <dl>
            {dates && (
              <div>
                <dt>When</dt>
                <dd>{dates}</dd>
              </div>
            )}
            <div>
              <dt>Where</dt>
              <dd>
                <Link href="/venue">{withoutEmoji(fields.aboutVenueCaption || venue)}</Link>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {content.tracks.length > 0 && (
        <section className="about-tracks">
          <h2>What we cover</h2>
          <ul>
            {content.tracks.map((track) => (
              <li key={track.id || track.name}>
                <strong>{track.name}</strong>
                {track.summary && <p>{track.summary}</p>}
              </li>
            ))}
          </ul>
          <Link href="/sessions" className="about-more">
            See all tracks and topics
          </Link>
        </section>
      )}

      {keyDates.length > 0 && (
        <section className="about-dates">
          <h2>{fields.milestonesTitle || "Key dates"}</h2>
          <ol>
            {keyDates.map((item) => (
              <li key={item.title}>
                <strong>{item.date}</strong>
                <p>{item.title}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="hero-field about-join">
        <h2>Be part of {content.name}</h2>
        <div className="hero-actions">
          <Link href="/registration" className="hero-primary">
            Register now
          </Link>
          <Link href="/abstracts" className="hero-secondary">
            Submit abstract
          </Link>
        </div>
      </section>
    </div>
  );
}
