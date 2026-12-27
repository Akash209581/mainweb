import { publicConferenceWhere } from "@/lib/config/conference";
import { currentUser } from "@/lib/auth/server";
import { PublicInputValidation } from '@/components/public-input-validation';
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/auth/auth-provider";
import { Footer, type FooterConferenceInfo, type FooterProps } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { ClientParticles } from "@/components/particles/client-particles";
import { ThemeScript } from "@/components/theme/theme-script";
import { DynamicTheme } from "@/components/theme/dynamic-theme";
import { CONFERENCE } from "@/constants/conference";
import { prisma } from "@/lib/prisma/client";
import { memoize } from "@/lib/cache";
import { LiveContentWatcher } from "@/components/common/live-content-watcher";
import { PageChrome } from "@/components/layout/page-chrome";
import "./globals.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function normalizeNavHref(href?: string): string {
  if (!href) return "/";
  const trimmed = href.trim();
  const hashMap: Record<string, string> = {
    "/#home": "/",
    "/#about": "/about",
    "/#sessions": "/sessions",
    "/#committee": "/committee",
    "/#speakers": "/speakers",
    "/#venue": "/venue",
    "/#contact": "/contact"
  };
  if (hashMap[trimmed]) return hashMap[trimmed];
  if (trimmed.startsWith("/ICGIT/")) {
    return normalizeNavHref(trimmed.slice("/ICGIT".length));
  }
  if (trimmed === "/ICGIT") return "/";
  return trimmed;
}

function normalizeLinkList(
  links?: Array<{ label: string; href: string }>
): Array<{ label: string; href: string }> | undefined {
  if (!Array.isArray(links) || links.length === 0) return undefined;
  return links.map((item) => ({ ...item, href: normalizeNavHref(item.href) }));
}

function resolveFaviconUrl(src?: string): string {
  if (!src) return "/ICGIT/favicon.ico";
  if (src.startsWith("http://") || src.startsWith("https://") || src.startsWith("data:")) {
    return src;
  }
  if (src.startsWith("/ICGIT/") || src === "/ICGIT") {
    return src;
  }
  return src.startsWith("/") ? `/ICGIT${src}` : `/ICGIT/${src}`;
}

export async function generateMetadata(): Promise<Metadata> {
  try {
    const { conf, seoVal, themeTokens, brandingVal } = await memoize(
      "layout_metadata_live",
      60000,
      async () => {
        const [c, sSetting, aTheme, bSetting] = await Promise.all([
          prisma.conference.findFirst({
            where: publicConferenceWhere(),
            include: { venue: true }
          }),
          prisma.systemSetting.findFirst({
            where: { key: "seo_metadata" }
          }),
          prisma.themeSetting.findFirst({
            where: { isActive: true }
          }),
          prisma.systemSetting.findFirst({
            where: { key: "branding_assets" }
          })
        ]);
        return {
          conf: c,
          seoVal: (sSetting?.value as Record<string, string>) || {},
          themeTokens: (aTheme?.tokens as Record<string, string>) || {},
          brandingVal: (bSetting?.value as Record<string, string>) || {}
        };
      }
    );

    const confName = conf?.name || CONFERENCE.name;
    const confFullName = conf?.fullName || CONFERENCE.fullName;
    const metaTitle = seoVal.metaTitle || `${confName} | ${confFullName}`;
    const metaDescription =
      seoVal.metaDescription ||
      conf?.description ||
      "Explore international innovation and technology conference keynotes, workshops, and exhibitions.";
    const canonicalUrl = seoVal.canonicalUrl || "https://hanscinovum.com/ICGIT";
    const rawFavicon =
      brandingVal.faviconUrl ||
      themeTokens.faviconUrl ||
      seoVal.faviconUrl ||
      "/favicon.ico";
    const faviconUrl = resolveFaviconUrl(rawFavicon);

    return {
      metadataBase: new URL(canonicalUrl),
      title: {
        default: metaTitle,
        template: `%s | ${confName}`
      },
      description: metaDescription,
      keywords: seoVal.metaKeywords ? seoVal.metaKeywords.split(",").map((k) => k.trim()) : undefined,
      icons: {
        icon: faviconUrl,
        shortcut: faviconUrl,
        apple: faviconUrl
      },
      openGraph: {
        title: metaTitle,
        description: metaDescription,
        url: canonicalUrl,
        siteName: confName,
        images: themeTokens.ogImageUrl ? [{ url: themeTokens.ogImageUrl }] : undefined,
        locale: "en_US",
        type: "website"
      },
      twitter: {
        card: "summary_large_image",
        title: metaTitle,
        description: metaDescription,
        images: themeTokens.ogImageUrl ? [themeTokens.ogImageUrl] : undefined
      }
    };
  } catch (error) {
    console.error("Error generating dynamic metadata:", error);
    return {
      title: `${CONFERENCE.name} | ${CONFERENCE.fullName}`,
      description: CONFERENCE.fullName,
      icons: {
        icon: "/ICGIT/favicon.ico"
      }
    };
  }
}

interface RootLayoutProps {
  children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps) {
  const sessionUser = await currentUser();
  const { menuItems, branding, themeTokens, conferenceInfo, footerContent, faviconUrl, eventDates } = await memoize(
    "layout_settings_live",
    60000,
    async () => {
      try {
        const [dbMenuSetting, activeTheme, conf, footerSetting, brandingSetting] = await Promise.all([
          prisma.systemSetting.findFirst({
            where: { key: "navigation_menu" }
          }),
          prisma.themeSetting.findFirst({
            where: { isActive: true }
          }),
          prisma.conference.findFirst({
            where: publicConferenceWhere(),
            include: { venue: true }
          }),
          prisma.systemSetting.findFirst({
            where: { key: "page_content_footer" }
          }),
          prisma.systemSetting.findFirst({
            where: { key: "branding_assets" }
          })
        ]);

        const brandingVal = (brandingSetting?.value as Record<string, string>) || {};
        const themeTokens = (activeTheme?.tokens as Record<string, string>) || {};
        const rawFavicon = brandingVal.faviconUrl || themeTokens.faviconUrl || "/favicon.ico";
        const faviconUrl = resolveFaviconUrl(rawFavicon);

        const conferenceInfo: FooterConferenceInfo = {
          name: conf?.name,
          fullName: conf?.fullName,
          dates: conf?.startDate && conf?.endDate
            ? `${conf.startDate.toLocaleDateString("en-US", { month: "long", day: "numeric" })}-${conf.endDate.toLocaleDateString("en-US", { day: "numeric", year: "numeric" })}`
            : undefined,
          venue: conf?.venue?.name,
          city: conf?.venue?.city,
          country: "United Arab Emirates",
          email: "secretariat@icgit2026.org",
          phone: "+971 4 000 2026"
        };

        let rawMenuItems = dbMenuSetting?.value as Array<{ label: string; href: string }> | undefined;
        let fileBranding: { logoUrl?: string; logoText?: string; brandName?: string; brandSubtitle?: string } | null = null;
        try {
          const fs = await import("fs");
          const path = await import("path");
          const settingsFile = path.join(process.cwd(), "storage", "settings.json");
          if (fs.existsSync(settingsFile)) {
            const saved = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
            if ((!rawMenuItems || !Array.isArray(rawMenuItems) || rawMenuItems.length === 0) && Array.isArray(saved.navigation) && saved.navigation.length > 0) {
              rawMenuItems = saved.navigation;
            }
            if (saved.branding) {
              fileBranding = saved.branding;
            }
            if (saved.conference) {
              if (saved.conference.title) {
                conferenceInfo.fullName = saved.conference.title;
                conferenceInfo.name = saved.conference.title.split("—")[0].trim();
              }
              if (saved.conference.dates) conferenceInfo.dates = saved.conference.dates;
              if (saved.conference.venue) conferenceInfo.venue = saved.conference.venue;
              if (saved.conference.supportEmail) conferenceInfo.email = saved.conference.supportEmail;
              if (saved.conference.phone) conferenceInfo.phone = saved.conference.phone;
            }
          }
        } catch {}

        const branding = {
          logoUrl: brandingVal.logoUrl || fileBranding?.logoUrl || undefined,
          logoText: brandingVal.logoText || fileBranding?.logoText || "ICGIT",
          brandName: brandingVal.brandName || fileBranding?.brandName || conf?.name || CONFERENCE.name,
          brandSubtitle: brandingVal.brandSubtitle || fileBranding?.brandSubtitle || "GLOBAL INNOVATION & TECHNOLOGY"
        };

        const menuItems = normalizeLinkList(rawMenuItems);
        const rawFooter = (footerSetting?.value as FooterProps["footerContent"]) || undefined;
        const footerContent = rawFooter
          ? {
              ...rawFooter,
              quickLinks: normalizeLinkList(rawFooter.quickLinks),
              resourceLinks: normalizeLinkList(rawFooter.resourceLinks)
            }
          : undefined;

        return {
          menuItems,
          branding,
          themeTokens: activeTheme?.tokens || null,
          conferenceInfo,
          eventDates: { start: conf?.startDate?.toISOString() || "2026-12-08", end: conf?.endDate?.toISOString() || "2026-12-10", mode: conf?.mode || "HYBRID" },
          footerContent,
          faviconUrl
        };
      } catch (e) {
        console.error("Layout fetch error:", e);
        let fallbackMenu = undefined;
        let fallbackBranding = undefined;
        const fallbackConference: FooterConferenceInfo = {
          name: "ICGIT 2026",
          fullName: "International Conference on Global Innovation and Technology 2026",
          dates: "December 8–10, 2026",
          venue: "Dubai World Trade Centre",
          city: "Dubai",
          country: "United Arab Emirates",
          email: "secretariat@icgit2026.org",
          phone: "+971 4 000 2026"
        };
        try {
          const fs = await import("fs");
          const path = await import("path");
          const settingsFile = path.join(process.cwd(), "storage", "settings.json");
          if (fs.existsSync(settingsFile)) {
            const saved = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
            if (Array.isArray(saved.navigation) && saved.navigation.length > 0) {
              fallbackMenu = saved.navigation;
            }
            if (saved.branding) {
              fallbackBranding = saved.branding;
            }
            if (saved.conference) {
              if (saved.conference.title) {
                fallbackConference.fullName = saved.conference.title;
                fallbackConference.name = saved.conference.title.split("—")[0].trim();
              }
              if (saved.conference.dates) fallbackConference.dates = saved.conference.dates;
              if (saved.conference.venue) fallbackConference.venue = saved.conference.venue;
              if (saved.conference.supportEmail) fallbackConference.email = saved.conference.supportEmail;
              if (saved.conference.phone) fallbackConference.phone = saved.conference.phone;
            }
          }
        } catch {}

        return {
          menuItems: normalizeLinkList(fallbackMenu),
          branding: fallbackBranding,
          themeTokens: null,
          conferenceInfo: fallbackConference,
          eventDates: { start: "2026-12-08", end: "2026-12-10", mode: "HYBRID" },
          footerContent: undefined,
          faviconUrl: "/ICGIT/favicon.ico"
        };
      }
    }
  );

  const confName = conferenceInfo?.fullName || CONFERENCE.fullName;
  const venueName = conferenceInfo?.venue || CONFERENCE.venue;
  const cityName = conferenceInfo?.city || CONFERENCE.city;
  const countryName = conferenceInfo?.country || CONFERENCE.country;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: confName,
    startDate: eventDates.start,
    endDate: eventDates.end,
    eventAttendanceMode: eventDates.mode === "VIRTUAL" ? "https://schema.org/OnlineEventAttendanceMode" : eventDates.mode === "OFFLINE" ? "https://schema.org/OfflineEventAttendanceMode" : "https://schema.org/MixedEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: {
      "@type": "Place",
      name: venueName,
      address: {
        "@type": "PostalAddress",
        addressLocality: cityName,
        addressCountry: countryName
      }
    }
  };

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
        <DynamicTheme tokens={themeTokens} />
        <link rel="icon" href={faviconUrl} />
        <link rel="shortcut icon" href={faviconUrl} />
        <link rel="apple-touch-icon" href={faviconUrl} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..800&family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=Libre+Caslon+Display&display=swap" rel="stylesheet" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <AuthProvider user={sessionUser}>
          <PublicInputValidation/>
          <LiveContentWatcher intervalMs={30000} />
          <PageChrome
            particles={<ClientParticles />}
            header={<Header items={menuItems} branding={branding} />}
            footer={<Footer conference={conferenceInfo} navItems={menuItems} footerContent={footerContent} />}
          >{children}</PageChrome>
        </AuthProvider>
      </body>
    </html>
  );
}
