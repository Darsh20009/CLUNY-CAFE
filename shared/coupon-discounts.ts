export interface ProductDiscountRule {
  productId: string;
  discountPercentage: number;
}

export interface CouponDiscountDefinition {
  discountPercentage?: number;
  percentage?: number;
  productDiscounts?: ProductDiscountRule[];
}

export function getCouponProductId(item: any): string {
  const candidates = [
    item?.coffeeItemId,
    item?.productId,
    item?.coffeeItem?.id,
    item?.coffeeItem?._id,
    item?.id,
    item?._id,
  ];
  const value = candidates.find((candidate) =>
    candidate !== null && candidate !== undefined && String(candidate).trim() !== "",
  );
  return value == null ? "" : String(value).trim();
}

export function getCouponItemUnitPrice(item: any): number {
  const quantity = Math.max(1, Number(item?.quantity) || 1);
  for (const value of [item?.unitPrice, item?.price]) {
    const price = Number(value);
    if (value !== undefined && value !== null && Number.isFinite(price) && price >= 0) {
      return price;
    }
  }

  for (const value of [item?.totalPrice, item?.total]) {
    const total = Number(value);
    if (value !== undefined && value !== null && Number.isFinite(total) && total >= 0) {
      return total / quantity;
    }
  }

  return 0;
}

export function calculateCouponCartSubtotal(
  items: any[],
  getUnitPrice: (item: any) => number = getCouponItemUnitPrice,
): number {
  if (!Array.isArray(items)) return 0;
  const total = items.reduce((sum, item) => {
    const rawQuantity = Number(item?.quantity);
    const rawUnitPrice = Number(getUnitPrice(item));
    const quantity = Number.isFinite(rawQuantity) ? Math.max(0, rawQuantity) : 0;
    const unitPrice = Number.isFinite(rawUnitPrice) ? Math.max(0, rawUnitPrice) : 0;
    return sum + quantity * unitPrice;
  }, 0);
  return Number.isFinite(total) ? Math.round(total * 100) / 100 : 0;
}

export function calculateCouponDiscount(
  items: any[],
  coupon: CouponDiscountDefinition | null | undefined,
  getUnitPrice: (item: any) => number,
): number {
  if (!coupon || !Array.isArray(items) || items.length === 0) return 0;

  const rules = Array.isArray(coupon.productDiscounts)
    ? coupon.productDiscounts.filter((rule) => String(rule?.productId || "").trim())
    : [];
  const rulesByProduct = new Map(
    rules.map((rule) => [String(rule.productId).trim(), Number(rule.discountPercentage) || 0]),
  );
  const isScoped = rules.length > 0;

  const amount = items.reduce((sum, item) => {
    const productId = getCouponProductId(item);
    const percentage = isScoped
      ? rulesByProduct.get(productId) ?? 0
      : Number(coupon.discountPercentage ?? coupon.percentage) || 0;
    if (percentage <= 0) return sum;

    const rawQuantity = Number(item?.quantity);
    const rawUnitPrice = Number(getUnitPrice(item));
    const quantity = Number.isFinite(rawQuantity) ? Math.max(0, rawQuantity) : 0;
    const unitPrice = Number.isFinite(rawUnitPrice) ? Math.max(0, rawUnitPrice) : 0;
    return sum + unitPrice * quantity * Math.min(percentage, 100) / 100;
  }, 0);

  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

export type CouponValidationError =
  | "inactive"
  | "expired"
  | "usage_limit"
  | "minimum_purchase"
  | "invalid_discount"
  | "no_eligible_items";

export interface CouponEligibilityDefinition extends CouponDiscountDefinition {
  isActive?: number | boolean;
  expiryDate?: Date | string | null;
  usageCount?: number;
  usageLimit?: number | null;
  minPurchase?: number | null;
}

export type CouponEvaluation =
  | { valid: true; discountAmount: number; cartSubtotal: number }
  | { valid: false; error: CouponValidationError; cartSubtotal: number };

export function evaluateCouponForCart(
  items: any[],
  coupon: CouponEligibilityDefinition,
  options: { amountFallback?: number; now?: Date } = {},
): CouponEvaluation {
  const safeItems = Array.isArray(items) ? items : [];
  const cartSubtotal = safeItems.length > 0
    ? calculateCouponCartSubtotal(safeItems)
    : Math.max(0, Number(options.amountFallback) || 0);

  if (Number(coupon.isActive) === 0 || coupon.isActive === false) {
    return { valid: false, error: "inactive", cartSubtotal };
  }

  if (coupon.expiryDate) {
    const expiry = new Date(coupon.expiryDate).getTime();
    const now = (options.now || new Date()).getTime();
    if (!Number.isFinite(expiry) || expiry < now) {
      return { valid: false, error: "expired", cartSubtotal };
    }
  }

  const usageLimit = Number(coupon.usageLimit);
  if (Number.isFinite(usageLimit) && usageLimit > 0 && Number(coupon.usageCount || 0) >= usageLimit) {
    return { valid: false, error: "usage_limit", cartSubtotal };
  }

  const minPurchase = Number(coupon.minPurchase);
  if (Number.isFinite(minPurchase) && minPurchase > 0 && cartSubtotal < minPurchase) {
    return { valid: false, error: "minimum_purchase", cartSubtotal };
  }

  const rawRules = Array.isArray(coupon.productDiscounts) ? coupon.productDiscounts : [];
  const invalidRule = rawRules.some((rule) => {
    const percentage = Number(rule?.discountPercentage);
    return !String(rule?.productId || "").trim() ||
      !Number.isFinite(percentage) || percentage < 0 || percentage > 100;
  });
  const generalPercentage = Number(coupon.discountPercentage ?? coupon.percentage ?? 0);
  if (
    invalidRule ||
    (rawRules.length === 0 && (!Number.isFinite(generalPercentage) || generalPercentage <= 0 || generalPercentage > 100))
  ) {
    return { valid: false, error: "invalid_discount", cartSubtotal };
  }

  if (rawRules.length > 0 && safeItems.length === 0) {
    return { valid: false, error: "no_eligible_items", cartSubtotal };
  }

  const discountAmount = safeItems.length > 0
    ? calculateCouponDiscount(safeItems, coupon, getCouponItemUnitPrice)
    : Math.round(cartSubtotal * generalPercentage) / 100;
  if (discountAmount <= 0) {
    return { valid: false, error: "no_eligible_items", cartSubtotal };
  }

  return {
    valid: true,
    discountAmount: Math.min(discountAmount, cartSubtotal),
    cartSubtotal,
  };
}

export function couponValidationMessage(error: CouponValidationError, minimumPurchase?: number): string {
  switch (error) {
    case "inactive":
      return "كود الخصم غير فعال";
    case "expired":
      return "كود الخصم منتهي الصلاحية";
    case "usage_limit":
      return "تم تجاوز حد الاستخدام لهذا الكود";
    case "minimum_purchase":
      return Number.isFinite(Number(minimumPurchase))
        ? `الحد الأدنى للشراء لاستخدام هذا الكود هو ${Number(minimumPurchase)}`
        : "قيمة الطلب أقل من الحد الأدنى لاستخدام هذا الكود";
    case "no_eligible_items":
      return "هذا الكود لا ينطبق على المنتجات الموجودة في السلة";
    case "invalid_discount":
      return "إعدادات الخصم غير صالحة";
  }
}
