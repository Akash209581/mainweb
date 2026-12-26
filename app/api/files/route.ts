import { hasAdminSession } from "@/lib/security/admin-access";
import { publicConferenceWhere } from "@/lib/config/conference";
import { documentDownloadHeaders } from "@/lib/document-download";
import { prisma } from "@/lib/prisma/client";

export const dynamic = "force-dynamic";

/** Private download of a document submitted through the public abstract form. */
export async function GET(request: Request) {
  if (!(await hasAdminSession())) return new Response("Sign in required", { status: 401 });
  const id = (new URL(request.url).searchParams.get("id") || "").replace(/^publicAbstract:/, "");
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    return new Response("Not found", { status: 404 });
  try {
    const file = await prisma.publicAbstractSubmission.findFirst({
      where: { id, conference: publicConferenceWhere() },
      select: { fileData: true, fileName: true }
    });
    if (!file) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(file.fileData), {
      headers: {
        ...documentDownloadHeaders(file.fileName, file.fileName),
        "Cache-Control": "private, no-store"
      }
    });
  } catch {
    return new Response("File unavailable. Please try again.", { status: 503 });
  }
}
