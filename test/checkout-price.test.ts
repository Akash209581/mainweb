import { describe, expect, it } from "vitest";
import { checkoutPriceCents } from "../lib/payments/checkout-price";

describe("published checkout price", () => {
  it.each([
    ["USD", 10585],
    ["EUR", 10592],
    ["GBP", 10573]
  ] as const)("grosses up a 100-unit target in %s", (currency, expected) => {
    expect(checkoutPriceCents(10000, currency)).toBe(expected);
  });

  it("rounds up so the estimated net is never below the target", () => {
    const cents = checkoutPriceCents(10000, "USD");
    const estimatedCost = (cents * 440 * 118) / 1_000_000 + (30 * 118) / 100;
    expect(cents - estimatedCost).toBeGreaterThanOrEqual(10000);
    const lower = cents - 1;
    const lowerCost = (lower * 440 * 118) / 1_000_000 + (30 * 118) / 100;
    expect(lower - lowerCost).toBeLessThan(10000);
  });

  it("does not charge a fixed fee for a zero-priced quote request", () => {
    expect(checkoutPriceCents(0, "EUR")).toBe(0);
  });

  it("rejects invalid money and currencies", () => {
    expect(() => checkoutPriceCents(-1, "EUR")).toThrow();
    expect(() => checkoutPriceCents(1.5, "EUR")).toThrow();
    expect(() => checkoutPriceCents(100, "JPY" as "EUR")).toThrow();
  });
});
