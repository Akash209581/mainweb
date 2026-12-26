import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  admin: vi.fn(),
  registration: vi.fn(),
  updateRegistration: vi.fn(),
  abstracts: vi.fn(),
  upsert: vi.fn(),
  workflow: vi.fn()
}));
vi.mock("@/lib/security/admin-access", () => ({ hasAdminSession: m.admin }));
vi.mock("@/lib/security/admin-mutation", () => ({ requireAdminMutation: vi.fn() }));
vi.mock("fs", () => ({ default: { readFileSync: () => "[]" } }));
vi.mock("@/lib/prisma/client", () => {
  const conference = { findFirstOrThrow: async () => ({ id: "conf" }) };
  const tx = {
    conference,
    registration: { findFirst: m.registration, updateMany: m.updateRegistration },
    systemSetting: { upsert: m.upsert },
    auditLog: { create: vi.fn() }
  };
  return {
    prisma: {
      conference,
      registration: { findMany: async () => [] },
      contactMessage: { findMany: async () => [] },
      publicAbstractSubmission: { findMany: m.abstracts },
      systemSetting: { findMany: m.workflow },
      $transaction: (fn: (client: typeof tx) => unknown) => fn(tx)
    }
  };
});
import { GET, PATCH } from "../app/api/records/route";
import { GET as download } from "../app/api/files/route";
const uuid = "11111111-1111-4111-8111-111111111111";
const patch = (body: unknown) =>
  PATCH(
    new Request("http://localhost/api/records", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
  );
describe("admin records", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.admin.mockResolvedValue(true);
    m.updateRegistration.mockResolvedValue({ count: 1 });
  });
  it("lists stored abstracts with their saved notes", async () => {
    m.abstracts.mockResolvedValue([
      {
        id: uuid,
        referenceNumber: "ABS-1",
        payload: { first: "Ana", last: "Doe", email: "ana@example.test" },
        status: "ACCEPTED",
        fileName: "a.pdf",
        createdAt: new Date()
      }
    ]);
    m.workflow.mockResolvedValue([
      { key: "record_workflow:publicAbstract:" + uuid, value: { notes: "Good" } }
    ]);
    const { records } = await (await GET()).json();
    expect(records[0]).toMatchObject({
      name: "Ana Doe",
      status: "Accepted",
      notes: "Good",
      file_name: "a.pdf"
    });
  });
  it("saves notes without changing an unchanged registration status", async () => {
    m.registration.mockResolvedValue({ status: "PENDING", payments: [{ provider: "PAYPAL" }] });
    const r = await patch({ id: "registration:" + uuid, status: "New", notes: "Called" });
    expect(r.status).toBe(200);
    expect(m.updateRegistration).not.toHaveBeenCalled();
    expect(m.upsert.mock.calls[0][0].update.value).toEqual({ status: "New", notes: "Called" });
  });
  it("does not confirm an unpaid registration", async () => {
    m.registration.mockResolvedValue({ status: "PENDING", payments: [] });
    const r = await patch({ id: "registration:" + uuid, status: "Confirmed", notes: "" });
    expect(r.status).toBe(409);
    expect(m.upsert).not.toHaveBeenCalled();
  });
  it("reports unavailable statuses and missing records instead of success", async () => {
    m.registration.mockResolvedValue(null);
    expect((await patch({ id: "registration:" + uuid, status: "Contacted" })).status).toBe(400);
    expect((await patch({ id: "registration:" + uuid, status: "New" })).status).toBe(404);
    expect((await patch({ id: "unknown:" + uuid, status: "New" })).status).toBe(404);
  });
  it("requires an administrator to download documents", async () => {
    m.admin.mockResolvedValue(false);
    expect((await download(new Request("http://localhost/api/files?id=" + uuid))).status).toBe(401);
  });
});
