export interface CouponDetails {
  code: string;
  discountPercent: number;
}

function buildSystemCoupons(): Map<string, CouponDetails> {
  const map = new Map<string, CouponDetails>();
  for (let pct = 1; pct <= 100; pct += 1) {
    const num = pct < 100 ? String(pct).padStart(2, "0") : "100";
    const code = `AASIM${num}D`;
    map.set(code, { code, discountPercent: pct });
  }
  return map;
}

const SYSTEM_COUPONS = buildSystemCoupons();

export function validateCouponCode(rawCode?: string | null): CouponDetails | null {
  if (!rawCode) return null;
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) return null;
  return SYSTEM_COUPONS.get(normalized) ?? null;
}

export function getAllGeneratedCoupons(): CouponDetails[] {
  return Array.from(SYSTEM_COUPONS.values());
}
