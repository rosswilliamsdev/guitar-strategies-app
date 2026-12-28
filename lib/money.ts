/** Formats an amount stored in cents, e.g. 17500 as $175.00 */
export const formatCents = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
