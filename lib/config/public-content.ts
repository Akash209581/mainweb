import { readFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma/client";
import { memoize } from "@/lib/cache";
import { publicConferenceWhere } from "@/lib/config/conference";

type Photo = { url?: string } | null;
export interface ConferenceFacts {
  title?: string;
  dates?: string;
  venue?: string;
  deadline?: string;
  supportEmail?: string;
  phone?: string;
}
export interface PublicContent {
  sections?: Array<{ id: string; name?: string; visible?: boolean; fields?: Record<string, string | undefined> }>;
  committee?: Array<{ id: string; name: string; role: string; published?: boolean; photo?: Photo }>;
  speakers?: Array<{ id: string; name: string; role: string; organizationName?: string; topic?: string; bio?: string; published?: boolean; photo?: Photo }>;
  tracks?: Array<{ id: string; name: string; summary?: string; description?: string; published?: boolean }>;
  conference?: ConferenceFacts;
  policies?: { privacy?: string; terms?: string };
  navigation?: Array<{ label: string; href: string }>;
  branding?: { logoUrl?: string; logoText?: string; brandName?: string; brandSubtitle?: string };
}

const FIELDS: Record<string, keyof PublicContent> = {
  page_content_home: "sections",
  organizing_committee: "committee",
  scientific_tracks: "tracks",
  policies: "policies",
  navigation_menu: "navigation",
  branding_assets: "branding"
};

const LISTS = new Set<keyof PublicContent>(["sections", "committee", "tracks", "navigation"]);

/**
 * Title, dates and venue can be edited as display text or in the conference record.
 * Whichever was saved last wins; an older display text is left out.
 */
export function displayedFacts(
  display: { value: unknown; updatedAt?: Date } | undefined,
  recordUpdatedAt: Date | undefined
): ConferenceFacts {
  const facts = { ...((display?.value as ConferenceFacts | undefined) || {}) };
  if (display?.updatedAt && recordUpdatedAt && display.updatedAt < recordUpdatedAt) {
    delete facts.title;
    delete facts.dates;
    delete facts.venue;
  }
  return facts;
}

/** "December 8–10, 2026", written the same way on the server and in the admin. */
export function dateRange(start: Date, end: Date) {
  const part = (date: Date, options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString("en-US", { timeZone: "UTC", ...options });
  const month = (date: Date) => part(date, { month: "long" });
  const day = (date: Date) => date.getUTCDate();
  if (start.getUTCFullYear() !== end.getUTCFullYear())
    return `${month(start)} ${day(start)}, ${start.getUTCFullYear()} – ${month(end)} ${day(end)}, ${end.getUTCFullYear()}`;
  if (month(start) !== month(end))
    return `${month(start)} ${day(start)} – ${month(end)} ${day(end)}, ${end.getUTCFullYear()}`;
  return day(start) === day(end)
    ? `${month(start)} ${day(start)}, ${start.getUTCFullYear()}`
    : `${month(start)} ${day(start)}–${day(end)}, ${start.getUTCFullYear()}`;
}

/**
 * Content saved for this conference. The shared database wins; storage/settings.json only
 * supplies what was never saved there, and everything while the database is unavailable.
 */
export function readPublicContent(): Promise<PublicContent> {
  return memoize("public_content", 5000, async () => {
    let file: PublicContent & { speakersUpdatedAt?: string } = {};
    try {
      file = JSON.parse(await readFile(path.join(process.cwd(), "storage", "settings.json"), "utf8"));
    } catch {}
    try {
      const conference = await prisma.conference.findFirst({
        where: publicConferenceWhere(),
        select: {
          updatedAt: true,
          settings: { select: { key: true, value: true, updatedAt: true } },
          speakers: { select: { updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 1 }
        }
      });
      if (!conference) return file;
      const content: PublicContent = { ...file };
      for (const row of conference.settings) {
        const field = FIELDS[row.key];
        if (!field || (LISTS.has(field) && !Array.isArray(row.value))) continue;
        Object.assign(content, { [field]: row.value });
      }
      const display = conference.settings.find((row) => row.key === "conference_display");
      content.conference = {
        deadline: file.conference?.deadline,
        supportEmail: file.conference?.supportEmail,
        phone: file.conference?.phone,
        ...displayedFacts(display, conference.updatedAt)
      };
      // Speakers live in their own table; the file list counts only if it was edited later.
      const tableEdited = conference.speakers[0]?.updatedAt;
      if (tableEdited && !(file.speakersUpdatedAt && new Date(file.speakersUpdatedAt) > tableEdited))
        delete content.speakers;
      return content;
    } catch {
      return file;
    }
  });
}
