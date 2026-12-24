import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCouponCartSubtotal,
  calculateCouponDiscount,
  evaluateCouponForCart,
  getCouponProductId,
} from "../shared/coupon-discounts";

test("calculates percentage discounts across VAT-inclusive cart line prices", () => {
  const items = [
    { coffeeItemId: "coffee-1", quantity: 2, price: 12.5 },
    { productId: "coffee-2", quantity: 1, unitPrice: 7.25 },
  ];
  const discount = calculateCouponDiscount(items, { discountPercentage: 10 }, (item) => item.price ?? item.unitPrice);
  assert.equal(discount, 3.23);
  assert.equal(calculateCouponCartSubtotal(items), 32.25);
});

test("applies per-product rules only to matching products", () => {
  const items = [
    { coffeeItemId: "coffee-1", quantity: 2, price: 10 },
    { productId: "coffee-2", quantity: 1, price: 20 },
  ];
  const discount = calculateCouponDiscount(
    items,
    { discountPercentage: 90, productDiscounts: [{ productId: "coffee-1", discountPercentage: 25 }] },
    (item) => item.price,
  );
  assert.equal(discount, 5);
});

test("uses nested product IDs and skips blank primary IDs", () => {
  assert.equal(getCouponProductId({ coffeeItemId: "", productId: "coffee-2" }), "coffee-2");
  assert.equal(getCouponProductId({ coffeeItem: { _id: "coffee-3" } }), "coffee-3");
});

test("reads totalPrice line items and validates the full cart discount", () => {
  const items = [{ coffeeItemId: "coffee-1", quantity: 2, totalPrice: 30 }];
  const result = evaluateCouponForCart(items, { discountPercentage: 20 });
  assert.deepEqual(result, { valid: true, discountAmount: 6, cartSubtotal: 30 });
  assert.deepEqual(
    evaluateCouponForCart([], { discountPercentage: 20 }, { amountFallback: 30 }),
    { valid: true, discountAmount: 6, cartSubtotal: 30 },
  );
});

test("rejects inactive, expired, exhausted, and below-minimum coupons", () => {
  const item = [{ productId: "coffee-1", quantity: 1, price: 10 }];
  const now = new Date("2026-12-24T00:00:00.000Z");
  const cases = [
    [evaluateCouponForCart(item, { isActive: 0, discountPercentage: 10 }, { now }), "inactive"],
    [evaluateCouponForCart(item, { expiryDate: "2026-12-23T00:00:00.000Z", discountPercentage: 10 }, { now }), "expired"],
    [evaluateCouponForCart(item, { usageLimit: 2, usageCount: 2, discountPercentage: 10 }, { now }), "usage_limit"],
    [evaluateCouponForCart(item, { minPurchase: 20, discountPercentage: 10 }, { now }), "minimum_purchase"],
  ] as const;
  for (const [result, expectedError] of cases) {
    assert.equal(result.valid, false);
    if (!result.valid) assert.equal(result.error, expectedError);
  }
});

test("rejects a scoped coupon when no selected product is in the cart", () => {
  const result = evaluateCouponForCart(
    [{ productId: "coffee-2", quantity: 1, price: 10 }],
    { productDiscounts: [{ productId: "coffee-1", discountPercentage: 15 }] },
  );
  assert.deepEqual(result, { valid: false, error: "no_eligible_items", cartSubtotal: 10 });
});
