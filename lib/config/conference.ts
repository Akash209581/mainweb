/** This deployment serves one explicitly selected conference. */
export function publicConferenceSlug() {
  return process.env.PUBLIC_CONFERENCE_SLUG || "icgit-2026";
}

export function publicConferenceWhere() {
  return {
    slug: { equals: publicConferenceSlug(), mode: "insensitive" as const },
    deletedAt: null
  };
}
