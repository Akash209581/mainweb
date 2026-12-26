// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const { contact, register } = vi.hoisted(() => ({ contact: vi.fn(), register: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/prisma/client", () => ({ prisma: {} }));
vi.mock("@/lib/services/contact.service", () => ({ submitContactMessage: contact }));
vi.mock("@/lib/services/registration.service", () => ({ submitRegistration: register }));
import { POST as postContact } from "../app/hanvo/contact/route";
import { POST as postRegister } from "../app/hanvo/register/route";
import { submitContactAction, submitConferenceQueryAction } from "../actions/contact.actions";
import { createSubmissionChallenge } from "../lib/security/submission-challenge";
import { getClientIp } from "../lib/security/rate-limit";
import middleware, { config } from "../middleware";
const message = {
  name: "Ana Doe",
  email: "ana@example.test",
  category: "delegate",
  message: "Please send me more information."
};
let ip = 0;
const post = (body: unknown) =>
  new Request("https://conference.test/hanvo", {
    method: "POST",
    headers: { "x-forwarded-for": "10.0.0." + ++ip },
    body: JSON.stringify(body)
  });
const solved = () => {
  const c = createSubmissionChallenge();
  return { captchaToken: c.token, captchaAnswer: String(c.a + c.b) };
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SUBMISSION_CHALLENGE_SECRET", "validation-test-secret-".repeat(3));
  contact.mockResolvedValue({ id: "saved" });
});
describe("public abuse controls", () => {
  it("requires verification on every public submission path", async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries(message)) form.set(key, value);
    expect((await postContact(post(message))).status).toBe(400);
    expect(
      (await postRegister(post({ fullName: "Ana Doe", email: message.email, terms: true }))).status
    ).toBe(400);
    expect((await submitContactAction({ ok: false, message: "" }, form)).ok).toBe(false);
    expect(
      (await submitConferenceQueryAction({ ...message, subject: "Other", privacy: true })).ok
    ).toBe(false);
    expect(contact).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });
  it("accepts a solved verification once", async () => {
    const body = { ...message, ...solved() };
    expect((await postContact(post(body))).status).toBe(201);
    expect((await postContact(post(body))).status).toBe(400);
  });
  it("ignores forwarded addresses supplied by the visitor", () => {
    const from = (value: string) => getClientIp(new Headers({ "x-forwarded-for": value }));
    expect(from("1.1.1.1, 203.0.113.9")).toBe("203.0.113.9");
    expect(from("2.2.2.2, 203.0.113.9")).toBe("203.0.113.9");
  });
  it("adds security headers to the homepage and to blocked requests", () => {
    expect(config.matcher).toContain("/");
    const blocked = middleware(
      new NextRequest("https://conference.test/hanvo/health", { headers: { accept: "text/html" } })
    );
    expect(blocked.status).toBe(403);
    expect(blocked.headers.get("content-security-policy")).toBeTruthy();
  });
});
