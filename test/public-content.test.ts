import { beforeEach, describe, expect, it, vi } from "vitest";
const { findFirst, file } = vi.hoisted(() => ({ findFirst: vi.fn(), file: vi.fn() }));
vi.mock("@/lib/prisma/client", () => ({ prisma: { conference: { findFirst } } }));
vi.mock("fs/promises", () => ({ readFile: file, default: { readFile: file } }));
import { invalidateCache } from "@/lib/cache";
import { dateRange, readPublicContent } from "@/lib/config/public-content";

const day = (value: string) => new Date(value + "T00:00:00Z");
const saved = {
  tracks: [{ id: "f", name: "File track" }],
  speakers: [{ id: "f", name: "File speaker" }],
  policies: { privacy: "File privacy" },
  conference: { title: "File title", phone: "123" }
};

describe("public conference content", () => {
  beforeEach(() => {
    invalidateCache();
    vi.unstubAllEnvs();
    findFirst.mockReset();
    file.mockReset().mockResolvedValue(JSON.stringify(saved));
  });

  it("reads only the selected conference and prefers the database to the file", async () => {
    vi.stubEnv("PUBLIC_CONFERENCE_SLUG", "other-2027");
    findFirst.mockResolvedValue({
      updatedAt: day("2026-01-01"),
      speakers: [{ updatedAt: day("2026-01-01") }],
      settings: [{ key: "scientific_tracks", value: [{ id: "d", name: "Saved track" }], updatedAt: day("2026-01-02") }]
    });
    const content = await readPublicContent();
    expect(findFirst.mock.calls[0][0].where.slug.equals).toBe("other-2027");
    expect(content.tracks?.[0].name).toBe("Saved track");
    expect(content.speakers).toBeUndefined(); // the Speaker table supplies them
    expect(content.policies?.privacy).toBe("File privacy"); // never saved to the database
    expect(content.conference).toMatchObject({ phone: "123" });
    expect(content.conference?.title).toBeUndefined(); // the conference record supplies it
  });

  it("uses whichever conference title was saved last", async () => {
    const settings = [{ key: "conference_display", value: { title: "Display", deadline: "Soon" }, updatedAt: day("2026-02-01") }];
    findFirst.mockResolvedValue({ updatedAt: day("2026-01-01"), speakers: [], settings });
    expect((await readPublicContent()).conference?.title).toBe("Display");
    invalidateCache();
    findFirst.mockResolvedValue({ updatedAt: day("2026-03-01"), speakers: [], settings });
    const { conference } = await readPublicContent();
    expect(conference?.title).toBeUndefined();
    expect(conference?.deadline).toBe("Soon");
  });

  it("keeps the saved file as a fallback while the database is unavailable", async () => {
    findFirst.mockRejectedValue(new Error("offline"));
    expect((await readPublicContent()).tracks?.[0].name).toBe("File track");
  });

  it("writes date ranges the way the site shows them", () => {
    expect(dateRange(day("2026-12-08"), day("2026-12-10"))).toBe("December 8–10, 2026");
    expect(dateRange(day("2028-01-30"), day("2028-02-01"))).toBe("January 30 – February 1, 2028");
    expect(dateRange(day("2026-05-06"), day("2026-05-06"))).toBe("May 6, 2026");
  });
});
