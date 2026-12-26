import { fail, ok } from "@/lib/api/response";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { verifySubmissionChallenge } from "@/lib/security/submission-challenge";
import { submitContactMessage } from "@/lib/services/contact.service";
import { contactSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  let releaseVerification: (() => void) | undefined;
  try {
    const ipAddress = getClientIp(request.headers);
    enforceRateLimit(`api-contact:${ipAddress}`, 3, 60_000);
    const body = await request.json();
    const input = contactSchema.parse(body);
    releaseVerification = verifySubmissionChallenge(body.captchaToken, body.captchaAnswer);
    const message = await submitContactMessage(input, {
      ipAddress,
      userAgent: request.headers.get("user-agent") ?? undefined
    });
    return ok({ id: message.id }, 201);
  } catch (error) {
    releaseVerification?.();
    return fail(error);
  }
}
