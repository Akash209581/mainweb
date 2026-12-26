-- Permit one ACTIVE PayPal payment per registration. The application retires a payment
-- (status CANCELLED plus deletedAt) only when its order expired without any capture.
-- Retired rows are kept for audit. No existing row is changed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DROP INDEX "Payment_one_paypal_registration";
CREATE UNIQUE INDEX "Payment_one_paypal_registration" ON "Payment" ("registrationId")
  WHERE "provider" = 'PAYPAL' AND "deletedAt" IS NULL;
COMMIT;
