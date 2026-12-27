import Link from "next/link";
import type { CSSProperties } from "react";
import { Skyline } from "@/components/home/skyline";

export interface ConferenceHeroProps {
  /** Series line, for example "50th International Conference". */
  series: string;
  /** The subject of this conference, shown largest. */
  topic: string;
  description: string;
  /** Optional notice. Hidden when it only repeats the dates shown below. */
  notice?: string;
  dates: string;
  venue: string;
  format: string;
  primary: { label: string; href: string };
  secondary: { label: string; href: string };
}

const NUMBERS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven"];

/** "December 8–10, 2026" gives "Three days". Anything less clear gives nothing. */
function duration(dates: string) {
  const range = dates.match(/^[^\d]*(\d{1,2})\s*[–—-]\s*(\d{1,2})(?!\d)/);
  const days = range ? Number(range[2]) - Number(range[1]) + 1 : 0;
  return NUMBERS[days] && days > 1 ? `${NUMBERS[days]} days` : undefined;
}

function attendance(format: string) {
  if (/hybrid/i.test(format)) return "Join in person or online";
  if (/virtual|online/i.test(format)) return "Join from anywhere";
  if (/person|onsite|offline/i.test(format)) return "Join us at the venue";
  return undefined;
}

/**
 * Homepage hero shared by every conference. All wording comes from settings, the colours from
 * the active theme and the skyline from the venue's city.
 */
export function ConferenceHero(props: ConferenceHeroProps) {
  const notice = props.notice?.toLowerCase().includes(props.dates.toLowerCase())
    ? undefined
    : props.notice;
  const comma = props.venue.indexOf(",");
  const facts = [
    { term: "Dates", value: props.dates, detail: duration(props.dates) },
    {
      term: "Venue",
      value: comma > 0 ? props.venue.slice(0, comma) : props.venue,
      detail: comma > 0 ? props.venue.slice(comma + 1).trim() : undefined
    },
    { term: "Format", value: props.format, detail: attendance(props.format) }
  ];
  // Long words and long titles get smaller lettering, so any subject fits beside the skyline.
  // "&" stays with the word before it, and is counted with that word.
  const topic = props.topic.trim().replace(/\s+&\s+/g, "\u00a0& ");
  const longestWord = Math.max(
    ...topic.split(" ").map((word) => word.length - (word.includes("\u00a0") ? 1 : 0)),
    8
  );
  const style = {
    "--title-letters": longestWord,
    "--title-scale": topic.length > 36 ? 0.76 : 1
  } as CSSProperties;

  return (
    <section id="home" className="hero" style={style} data-dark-top>
      <div className="hero-field">
        <Skyline place={props.venue} />
        <div className="hero-copy">
          {notice && <p className="hero-notice">{notice}</p>}
          <h1>
            <span className="hero-series">{props.series}</span> {topic}
          </h1>
          <p className="hero-description">{props.description}</p>
          <div className="hero-actions">
            <Link href={props.primary.href} className="hero-primary">
              {props.primary.label}
            </Link>
            <Link href={props.secondary.href} className="hero-secondary">
              {props.secondary.label}
            </Link>
          </div>
        </div>
      </div>
      <div className="hero-strip">
        <dl>
          {facts.map(({ term, value, detail }) => (
            <div key={term}>
              <dt className="sr-only">{term}</dt>
              <dd className="hero-fact">{value}</dd>
              {detail && <dd className="hero-detail">{detail}</dd>}
            </div>
          ))}
        </dl>
        <Link href="/brochure">Download brochure</Link>
      </div>
    </section>
  );
}
