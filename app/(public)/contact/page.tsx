import type { Metadata } from "next";
import fs from "fs";
import path from "path";
import { Mail, MapPin, Phone } from "lucide-react";
import { GlassCard } from "@/components/cards/glass-card";
import { PageHeader } from "@/components/common/page-header";
import { Section } from "@/components/common/section";
import { PublicInquiryForm } from "@/components/forms/public-inquiry-form";
import { prisma } from "@/lib/prisma/client";
import { memoize } from "@/lib/cache";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return memoize("contact_metadata", 60000, async () => {
    try {
      const conf = await prisma.conference.findFirst({ where: { deletedAt: null } });
      const name = conf?.name || "ICGIT 2026";
      return {
        title: `Contact | ${name}`,
        description: `Contact the ${name} secretariat and organizing team.`
      };
    } catch {
      return {
        title: "Contact | ICGIT 2026",
        description: "Contact the ICGIT 2026 secretariat and organizing team."
      };
    }
  });
}

export default async function ContactPage() {
  const { confName, email, phone, locationStr } = await memoize("contact_page_data", 60000, async () => {
    let savedConf: { title?: string; venue?: string; supportEmail?: string; phone?: string } = {};
    try {
      const sf = path.join(process.cwd(), "storage", "settings.json");
      if (fs.existsSync(sf)) {
        const parsed = JSON.parse(fs.readFileSync(sf, "utf8"));
        if (parsed?.conference) savedConf = parsed.conference;
      }
    } catch {}

    try {
      const [conf, contactSetting] = await Promise.all([
        prisma.conference.findFirst({
          where: { deletedAt: null },
          include: { venue: true }
        }),
        prisma.systemSetting.findFirst({
          where: { key: "page_content_contact" }
        })
      ]);

      const contactData = (contactSetting?.value as Record<string, string>) || {};
      const confName = conf?.name || (savedConf.title ? savedConf.title.split("—")[0].trim() : "ICGIT 2026");
      const venue = savedConf.venue || conf?.venue?.name || "Dubai World Trade Centre";
      const city = conf?.venue?.city || "Dubai";
      const country = "United Arab Emirates";
      const email = savedConf.supportEmail || contactData.email || "secretariat@icgit2026.org";
      const phone = savedConf.phone || contactData.phone || "+971 4 000 2026";
      const locationStr = savedConf.venue || `${venue}, ${city}, ${country}`;

      return { confName, email, phone, locationStr };
    } catch {
      const confName = savedConf.title ? savedConf.title.split("—")[0].trim() : "ICGIT 2026";
      const email = savedConf.supportEmail || "secretariat@icgit2026.org";
      const phone = savedConf.phone || "+971 4 000 2026";
      const locationStr = savedConf.venue || "Dubai World Trade Centre, Dubai, United Arab Emirates";
      return { confName, email, phone, locationStr };
    }
  });

  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Connect with the organizing team"
        description={`Reach the ${confName} secretariat for delegate, author, committee, sponsor, and venue inquiries.`}
      />
      <Section>
        <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
          <GlassCard>
            <div className="grid gap-5 text-sm text-muted">
              <p className="flex gap-3">
                <MapPin className="size-5 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  {locationStr}
                </span>
              </p>
              <p className="flex gap-3">
                <Mail className="size-5 shrink-0 text-accent" aria-hidden="true" />
                <span>{email}</span>
              </p>
              <p className="flex gap-3">
                <Phone className="size-5 shrink-0 text-accent" aria-hidden="true" />
                <span>{phone}</span>
              </p>
            </div>
          </GlassCard>
          <PublicInquiryForm />
        </div>
      </Section>
    </>
  );
}
