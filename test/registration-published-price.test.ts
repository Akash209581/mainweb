import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pricedRegistrationSource as source } from "../components/approved-reference/registration-priced-source";
import { validatedReferenceScript } from "../components/approved-reference/validated-script";
import { checkoutPriceCents } from "../lib/payments/checkout-price";

const fetcher = vi.fn();
function mount() {
  document.body.innerHTML = source.markup;
  document.getElementById("registration")!.scrollIntoView = vi.fn();
  Object.defineProperty(document.getElementById("info"), "showModal", {
    value: vi.fn()
  });
  new Function("document", "fetch", validatedReferenceScript(source.script))(
    document,
    fetcher
  );
}
beforeEach(() => {
  fetcher.mockReset();
  fetcher.mockResolvedValue({ ok: false });
  mount();
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("registration published prices", () => {
  it("shows base category cards and the full charge breakdown after selection", () => {
    const expected = checkoutPriceCents(39900, "EUR") / 100;
    expect(document.querySelector('[data-price="academic"]')?.textContent).toContain("399.00");
    (document.querySelector('[data-choose="academic"]') as HTMLButtonElement).click();
    expect(document.getElementById("details")?.hidden).toBe(false);
    expect(document.querySelector(".summary .price")?.textContent).toContain(
      expected.toFixed(2)
    );
    const rows = [...document.querySelectorAll(".summary .sumrow")];
    const value = (label: string) =>
      rows.find((row) => row.firstElementChild?.textContent?.startsWith(label))
        ?.lastElementChild?.textContent;
    expect(value("Base subtotal")).toContain("399.00");
    expect(value("Processing & rounding (4.4% + €0.35)")).toContain("18.89");
    expect(value("Tax allowance on processing (18%)")).toContain("3.40");
    expect(
      [...document.querySelectorAll(".summary .eyebrow")].some(
        (element) => element.textContent === "Final checkout total"
      )
    ).toBe(true);
  });

  it("applies the fixed cost once when accommodation is added", () => {
    const stay = document.getElementById("stay-toggle") as HTMLInputElement;
    stay.checked = true;
    stay.dispatchEvent(new Event("change"));
    const form = document.getElementById("participant") as HTMLFormElement;
    const checkin = form.elements.namedItem("checkin") as HTMLInputElement;
    const checkout = form.elements.namedItem("checkout") as HTMLInputElement;
    checkin.value = "2026-12-08";
    checkout.value = "2026-12-10";
    checkout.dispatchEvent(new Event("input"));
    const expected = checkoutPriceCents(39900 + 2 * 12000, "EUR") / 100;
    expect(document.querySelector(".summary .price")?.textContent).toContain(
      expected.toFixed(2)
    );
    expect(document.querySelectorAll(".summary .sumrow")[0]?.textContent).toContain("EUR");
  });

  it("updates the base card and fixed-cost disclosure with the selected currency", () => {
    const selector = document.getElementById("currency") as HTMLSelectElement;
    selector.value = "GBP";
    selector.dispatchEvent(new Event("change"));
    expect(document.querySelector('[data-price="academic"]')?.textContent).toContain("359.00");
    expect(document.querySelector(".summary .price")?.textContent).toContain(
      (checkoutPriceCents(35900, "GBP") / 100).toFixed(2)
    );
    expect(document.querySelector(".summary")?.textContent).toContain("4.4% + £0.20");
  });

  it("uses the saved admin price and waits for it before permitting checkout", async () => {
    fetcher.mockReset();
    fetcher.mockResolvedValue({
      ok: true,
      json: async () => ({
        settings: {
          conference: { supportEmail: "", title: "Conference", dates: "", venue: "" },
          registration: {
            student: { EUR: 100, USD: 100, GBP: 100 },
            academic: { EUR: 100, USD: 100, GBP: 100 },
            industry: { EUR: 100, USD: 100, GBP: 100 },
            label: "Published rates"
          },
          accommodation: {
            single: { EUR: 50, USD: 50, GBP: 50 },
            double: { EUR: 70, USD: 70, GBP: 70 }
          },
          policies: { privacy: "", terms: "" }
        }
      })
    });
    mount();
    await vi.waitFor(() =>
      expect(document.querySelector(".summary .price")?.textContent).toContain("105.92")
    );
    expect(document.querySelector('[data-price="academic"]')?.textContent).toContain(
      "100.00"
    );
  });

  it("does not submit against unverified fallback prices", async () => {
    const button = document.getElementById("save-registration") as HTMLButtonElement;
    await (button.onclick as () => Promise<void>)();
    expect(fetcher).not.toHaveBeenCalledWith("/api/records", expect.anything());
    expect(document.getElementById("info-title")?.textContent).toBe(
      "Pricing unavailable"
    );
  });
});
