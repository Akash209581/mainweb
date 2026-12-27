import { hasAdminSession } from "@/lib/security/admin-access";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { RegistrationStatus, SubmissionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma/client";
import { publicConferenceWhere } from "@/lib/config/conference";
import { logger } from "@/lib/logging/logger";
import { PaymentError } from "@/lib/paypal/config";
import { readJson } from "@/lib/security/checkout";
import { requireAdminMutation } from "@/lib/security/admin-mutation";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

// Record ids and workflow keys follow the format shared with conference-admin:
// `<type>:<id>` and `record_workflow:<type>:<id>`.
const WORKFLOW_PREFIX = "record_workflow:";
type Workflow = { status?: string; notes?: string };

const registrationLabels: Record<RegistrationStatus, string> = {
  DRAFT: "New",
  PENDING: "New",
  CONFIRMED: "Confirmed",
  CANCELLED: "Rejected"
};
const submissionLabels: Record<SubmissionStatus, string> = {
  DRAFT: "New",
  SUBMITTED: "New",
  UNDER_REVIEW: "Under review",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  REVISION_REQUIRED: "Under review"
};
const registrationStatuses: Record<string, RegistrationStatus> = {
  New: "PENDING",
  Confirmed: "CONFIRMED",
  Rejected: "CANCELLED"
};
const submissionStatuses: Record<string, SubmissionStatus> = {
  New: "SUBMITTED",
  "Under review": "UNDER_REVIEW",
  Accepted: "ACCEPTED",
  Rejected: "REJECTED"
};
const allowedStatuses: Record<string, string[]> = {
  registration: Object.keys(registrationStatuses),
  publicAbstract: Object.keys(submissionStatuses),
  backup: Object.keys(submissionStatuses),
  contact: ["New", "Under review", "Contacted", "Confirmed"]
};

function backupAbstracts(): Record<string, unknown>[] {
  try {
    const list = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "storage", "abstracts_backup.json"), "utf8")
    );
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function unauthorized() {
  return NextResponse.json(
    { error: "Administrator authentication required. Use the conference admin portal." },
    { status: 401 }
  );
}

export async function GET() {
  if (!(await hasAdminSession())) return unauthorized();

  try {
    const conference = await prisma.conference.findFirstOrThrow({
      where: publicConferenceWhere(),
      select: { id: true }
    });
    const [registrations, abstracts, contacts, workflow] = await Promise.all([
      prisma.registration.findMany({
        where: { conferenceId: conference.id, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 100
      }),
      // Never load the stored document bytes into the list.
      prisma.publicAbstractSubmission.findMany({
        where: { conferenceId: conference.id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          referenceNumber: true,
          payload: true,
          status: true,
          fileName: true,
          createdAt: true
        }
      }),
      prisma.contactMessage.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 100
      }),
      prisma.systemSetting.findMany({
        where: { conferenceId: conference.id, key: { startsWith: WORKFLOW_PREFIX } },
        select: { key: true, value: true }
      })
    ]);
    const saved = new Map(
      workflow.map((row) => [row.key.slice(WORKFLOW_PREFIX.length), row.value as Workflow])
    );

    const records = [
      ...registrations.map((r) => ({
        id: "registration:" + r.id,
        kind: "registration",
        name: r.fullName,
        email: r.email,
        phone: r.phone || "",
        organisation: r.organization || "",
        status: registrationLabels[r.status],
        created_at: r.createdAt.toISOString(),
        payload: {
          category: r.category,
          currency: r.currency,
          role: r.participationRole,
          abstractReference: r.abstractReference,
          stay: r.hasStay,
          room: r.roomType,
          rooms: r.roomCount,
          totalAmountCents: r.totalAmountCents,
          referenceNumber: r.referenceNumber
        }
      })),
      ...abstracts.map((a) => {
        const p = a.payload as Record<string, unknown>;
        return {
          id: "publicAbstract:" + a.id,
          kind: "abstract",
          name: [p.first, p.last].filter(Boolean).join(" "),
          email: p.email,
          phone: p.phone || "",
          organisation: p.institution || "",
          status: submissionLabels[a.status],
          created_at: a.createdAt.toISOString(),
          file_name: a.fileName,
          payload: { ...p, referenceNumber: a.referenceNumber }
        };
      }),
      ...backupAbstracts().map((a) => ({
        id: "backup:" + a.id,
        kind: "abstract",
        name: a.presentingAuthor || a.name,
        email: a.email,
        phone: a.phone || a.number || "",
        organisation: a.institution || a.organization || "",
        status: saved.get("backup:" + a.id)?.status || "Under review",
        created_at: a.submittedAt || a.createdAt,
        // These older submissions stored the file name only, so there is nothing to download.
        payload: {
          title: a.title,
          track: a.track,
          presentation: a.presentationPreference,
          referenceNumber: a.referenceNumber,
          coAuthors: a.coAuthors,
          originalFileName: a.fileName,
          attachmentNotice: "The document was not stored with this older submission."
        }
      })),
      ...contacts.map((c) => ({
        id: "contact:" + c.id,
        kind: c.message.startsWith("Brochure Request") ? "brochure" : "query",
        name: c.name,
        email: c.email,
        phone: "",
        organisation: "",
        status: saved.get("contact:" + c.id)?.status || "New",
        created_at: c.createdAt.toISOString(),
        payload: { category: c.category, message: c.message }
      }))
    ].map((record) => ({ ...record, notes: saved.get(record.id)?.notes || "" }));

    records.sort(
      (a, b) =>
        new Date(b.created_at as string).getTime() - new Date(a.created_at as string).getTime()
    );
    return NextResponse.json({ records }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    logger.error("Admin records could not be loaded", { metadata: { error: String(error) } });
    return NextResponse.json(
      { error: "Unable to load records from the database. Please try again." },
      { status: 503 }
    );
  }
}

const updateSchema = z.object({
  id: z.string().regex(/^[a-zA-Z]+:[a-zA-Z0-9_-]{1,100}$/),
  status: z.string().max(40),
  notes: z.string().max(10_000).default("")
});

export async function PATCH(request: Request) {
  if (!(await hasAdminSession())) return unauthorized();

  try {
    await requireAdminMutation(request);
    const { id, status, notes } = updateSchema.parse(await readJson(request, 64_000));
    const [kind, recordId] = id.split(":");
    if (!allowedStatuses[kind]) throw new PaymentError("Record not found.", 404);
    if (!allowedStatuses[kind].includes(status))
      throw new PaymentError(
        `"${status}" is not available for this record type. Use: ${allowedStatuses[kind].join(", ")}.`,
        400
      );
    if (kind !== "backup" && !z.string().uuid().safeParse(recordId).success)
      throw new PaymentError("Record not found.", 404);

    await prisma.$transaction(async (tx) => {
      const conference = await tx.conference.findFirstOrThrow({
        where: publicConferenceWhere(),
        select: { id: true }
      });
      if (kind === "registration") {
        const current = await tx.registration.findFirst({
          where: { id: recordId, conferenceId: conference.id, deletedAt: null },
          include: { payments: { where: { deletedAt: null } } }
        });
        if (!current) throw new PaymentError("Record not found.", 404);
        // Saving notes alone must not touch the registration status.
        if (registrationLabels[current.status] !== status) {
          if (current.payments.some((payment) => payment.provider === "PAYPAL"))
            throw new PaymentError(
              "PayPal registrations must be changed through payment reconciliation.",
              409
            );
          if (
            status === "Confirmed" &&
            !current.payments.some((payment) => payment.status === "PAID")
          )
            throw new PaymentError(
              "Registration confirmation requires a verified payment.",
              409
            );
          const changed = await tx.registration.updateMany({
            where: { id: recordId, status: current.status, deletedAt: null },
            data: { status: registrationStatuses[status] }
          });
          if (changed.count !== 1)
            throw new PaymentError("This record has changed. Refresh and try again.", 409);
        }
      } else if (kind === "publicAbstract") {
        const current = await tx.publicAbstractSubmission.findFirst({
          where: { id: recordId, conferenceId: conference.id },
          select: { status: true }
        });
        if (!current) throw new PaymentError("Record not found.", 404);
        if (submissionLabels[current.status] !== status)
          await tx.publicAbstractSubmission.update({
            where: { id: recordId },
            data: { status: submissionStatuses[status] },
            select: { id: true }
          });
      } else if (kind === "contact") {
        if (!(await tx.contactMessage.findFirst({ where: { id: recordId, deletedAt: null } })))
          throw new PaymentError("Record not found.", 404);
      } else if (!backupAbstracts().some((a) => a.id === recordId)) {
        throw new PaymentError("Record not found.", 404);
      }

      const key = WORKFLOW_PREFIX + id;
      const value = { status, notes };
      await tx.systemSetting.upsert({
        where: { conferenceId_key: { conferenceId: conference.id, key } },
        create: { conferenceId: conference.id, key, value },
        update: { value }
      });
      await tx.auditLog.create({
        data: {
          action: "portal.record.updated",
          entity: kind,
          entityId: recordId,
          metadata: { conferenceId: conference.id, status }
        }
      });
    });
    return NextResponse.json({ ok: true, id, status, notes });
  } catch (error) {
    if (error instanceof PaymentError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError)
      return NextResponse.json({ error: "Invalid record update." }, { status: 400 });
    logger.error("Admin record update failed", { metadata: { error: String(error) } });
    return NextResponse.json(
      { error: "Unable to save this record. No changes were made." },
      { status: 503 }
    );
  }
}
