import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page-header";
import { Section } from "@/components/common/section";
import { readPublicContent } from "@/lib/config/public-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms of Service — ICGIT 2026",
  description: "Conference terms and delegate conditions for ICGIT 2026."
};

export default async function TermsPage() {
  let termsText = "All accepted abstracts and registered delegates are subject to conference code of conduct, peer review guidelines, and attendance conditions.";
  const saved = (await readPublicContent()).policies?.terms;
  if (saved) termsText = saved;

  return (
    <>
      <PageHeader
        eyebrow="Terms & Conditions"
        title="Conference terms & delegate conditions"
        description="Official delegate attendance terms, registration policies, and code of conduct."
      />
      <Section className="pt-0">
        <div className="max-w-3xl rounded-2xl border border-border/50 bg-surface/50 p-6 sm:p-8 space-y-4">
          <p className="text-sm leading-7 text-muted whitespace-pre-line">
            {termsText}
          </p>
        </div>
      </Section>
    </>
  );
}
