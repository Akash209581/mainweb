import { fail, ok } from "@/lib/api/response";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { verifySubmissionChallenge } from "@/lib/security/submission-challenge";
import { submitRegistration } from "@/lib/services/registration.service";
import { registrationSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  let releaseVerification: (() => void) | undefined;
  try {
    const ipAddress = getClientIp(request.headers);
    enforceRateLimit(`api-registration:${ipAddress}`, 5, 60_000);
    const body = await request.json();
    const input = registrationSchema.parse(body);
    releaseVerification = verifySubmissionChallenge(body.captchaToken, body.captchaAnswer);
    const registration = await submitRegistration(input);
    return ok(
      {
        id: registration.id,
        status: registration.status,
        referenceNumber: registration.referenceNumber,
        totalAmountCents: registration.totalAmountCents,
        isQuoteRequired: registration.isQuoteRequired
      },
      201
    );
  } catch (error) {
    releaseVerification?.();
    return fail(error);
  }
}
