export type CheckoutCurrency = "EUR" | "USD" | "GBP";

const fixedFeeCents: Record<CheckoutCurrency, number> = {
  EUR: 35,
  USD: 30,
  GBP: 20
};

/** Published one-payment price, including an allowance for processing cost. */
export function checkoutPriceCents(targetCents: number, currency: CheckoutCurrency): number {
  if (!Number.isSafeInteger(targetCents) || targetCents < 0)
    throw new RangeError("Invalid target price.");
  if (!Object.hasOwn(fixedFeeCents, currency))
    throw new RangeError("Unsupported checkout currency.");
  if (targetCents === 0) return 0;

  // ceil((target + fixed * 1.18) / 0.94808), using exact integer arithmetic.
  const numerator =
    (BigInt(targetCents) * BigInt(100) + BigInt(fixedFeeCents[currency]) * BigInt(118)) *
    BigInt(1000);
  const result = (numerator + BigInt(94807)) / BigInt(94808);
  if (result > BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError("Checkout price is too large.");
  return Number(result);
}
