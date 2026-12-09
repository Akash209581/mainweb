import { createRegistration } from "@/lib/repositories/write.repository";
import { emailService } from "@/lib/services/email.service";
import type { RegistrationInput } from "@/lib/validation/schemas";
import { guestCapability, hashCapability } from "@/lib/security/checkout";

export async function submitRegistration(input: RegistrationInput, userId?: string) {
  const capability = await guestCapability(true);
  const registration = await createRegistration(input, userId, hashCapability(capability));
  if ("resumed" in registration && registration.resumed) return registration;
  const displayName = (input.fullName || `${input.first || ""} ${input.last || ""}`).trim() || "Participant";
  try {
    await emailService.sendRegistrationConfirmation(input.email.trim().toLowerCase(), displayName, {
      referenceNumber: registration.referenceNumber,
      category: registration.category || undefined,
      status: registration.isQuoteRequired
        ? "Pending secretariat quote"
        : "Pending payment (New)"
    });
  } catch (err) {
    console.warn(
      "Registration acknowledgement delivery failed:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }
  return registration;
}
