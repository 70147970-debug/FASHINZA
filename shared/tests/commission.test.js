import { describe, expect, it } from "vitest";
import {
  calculateCommission,
  commissionableBase,
  commissionStatus,
  DEFAULT_COMMISSION_TIERS,
  recognizedCommission,
  selectTier,
  tierSetProblems,
} from "../src/commission.js";

const RULES = DEFAULT_COMMISSION_TIERS.map((t) => ({ ...t, currency: "PKR", active: true }));
const rateFor = (amount) => selectTier(RULES, amount, "PKR")?.ratePercent;

describe("commission tiers", () => {
  it("picks the tier just below, at and above each threshold", () => {
    expect(rateFor("0.01")).toBe("5");
    expect(rateFor("199999.99")).toBe("5");
    expect(rateFor("200000")).toBe("4");
    expect(rateFor("200000.01")).toBe("4");
    expect(rateFor("999999.99")).toBe("4");
    expect(rateFor("1000000")).toBe("3");
    expect(rateFor("1000000.01")).toBe("3");
    expect(rateFor("75000000")).toBe("3");
  });

  it("rejects zero and negative amounts", () => {
    expect(() => selectTier(RULES, "0", "PKR")).toThrow(/greater than zero/);
    expect(() => selectTier(RULES, "-5", "PKR")).toThrow(/greater than zero/);
    expect(() => calculateCommission("0", "5")).toThrow(/greater than zero/);
    expect(() => calculateCommission("-100", "5")).toThrow(/greater than zero/);
  });

  it("finds no rule for a currency without tiers (no conversion is assumed)", () => {
    expect(selectTier(RULES, "5000", "USD")).toBeNull();
  });

  it("ignores rules that are inactive or not yet / no longer in effect", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const rules = [
      { currency: "PKR", minAmount: "0", maxAmount: null, ratePercent: "9", effectiveTo: "2026-01-01T00:00:00Z" },
      { currency: "PKR", minAmount: "0", maxAmount: null, ratePercent: "8", active: false },
      { currency: "PKR", minAmount: "0", maxAmount: null, ratePercent: "2", effectiveFrom: "2026-05-01T00:00:00Z" },
    ];
    expect(selectTier(rules, "100", "PKR", now).ratePercent).toBe("2");
  });

  it("refuses to choose between overlapping rules", () => {
    const rules = [...RULES, { currency: "PKR", minAmount: "100", maxAmount: "300000", ratePercent: "7" }];
    expect(() => selectTier(rules, "250000", "PKR")).toThrow(/More than one/);
  });

  it("validates a tier set: ranges, rates and overlaps", () => {
    expect(tierSetProblems(DEFAULT_COMMISSION_TIERS)).toEqual([]);
    expect(tierSetProblems([])).toEqual(["Add at least one tier."]);
    expect(tierSetProblems([{ minAmount: "500", maxAmount: "100", ratePercent: "5" }])).toContain("Tier 1: the maximum must be above the minimum.");
    expect(
      tierSetProblems([
        { minAmount: "0", maxAmount: "100", ratePercent: "5" },
        { minAmount: "200", maxAmount: null, ratePercent: "4" },
      ]),
    ).toContain("Tiers 1 and 2 leave a gap: orders in between would get no rate.");
    expect(tierSetProblems([{ minAmount: "10", maxAmount: null, ratePercent: "5" }])).toContain("The first tier must start at 0.");
    expect(tierSetProblems([{ minAmount: "0", maxAmount: "1000", ratePercent: "5" }])).toContain("Leave the top tier's maximum empty so large orders also get a rate.");
    expect(tierSetProblems([{ minAmount: "0", maxAmount: null, ratePercent: "101" }])).toContain("Tier 1: the rate must be between 0 and 100 percent.");
    expect(
      tierSetProblems([
        { minAmount: "0", maxAmount: "300", ratePercent: "5" },
        { minAmount: "200", maxAmount: null, ratePercent: "4" },
      ]),
    ).toContain("Tiers 1 and 2 overlap.");
    expect(
      tierSetProblems([
        { minAmount: "0", maxAmount: null, ratePercent: "5" },
        { minAmount: "200", maxAmount: "", ratePercent: "4" },
      ]),
    ).toContain("Tiers 1 and 2 overlap.");
  });
});

describe("commission amounts", () => {
  it("calculates the example from the brief: PKR 500,000 at 4% is PKR 20,000", () => {
    expect(calculateCommission("500000", rateFor("500000"))).toBe("20000.00");
  });

  it("rounds half up to two decimals without floating-point drift", () => {
    expect(calculateCommission("0.10", "5")).toBe("0.01"); // 0.005 → 0.01
    expect(calculateCommission("199999.99", "5")).toBe("10000.00"); // 9999.9995 → 10000.00
    expect(calculateCommission("123456.78", "3.5")).toBe("4320.99"); // 4320.9873
    expect(calculateCommission("0.3", "10")).toBe("0.03"); // 0.1 + 0.2 style inputs stay exact
  });

  it("derives the base from the agreed terms for each basis", () => {
    const terms = { totalAmount: "1180.00", taxAmount: "180.00", logisticsCost: "100.00" };
    expect(commissionableBase(terms, "ORDER_TOTAL")).toBe("1180.00");
    expect(commissionableBase(terms, "EXCLUDING_TAX")).toBe("1000.00");
    expect(commissionableBase(terms, "EXCLUDING_TAX_AND_LOGISTICS")).toBe("900.00");
    expect(commissionableBase({ totalAmount: "50" }, "EXCLUDING_TAX_AND_LOGISTICS")).toBe("50.00");
    expect(() => commissionableBase(terms, "GROSS")).toThrow(/Unknown commission basis/);
  });
});

describe("commission recognition", () => {
  const base = { commission: "20000.00", payable: "500000.00" };

  it("recognizes in proportion to confirmed payments (PKR 150,000 of 500,000 earns PKR 6,000)", () => {
    expect(recognizedCommission({ ...base, netPaid: "150000" })).toBe("6000.00");
    expect(recognizedCommission({ ...base, netPaid: "0" })).toBe("0.00");
    expect(recognizedCommission({ ...base, netPaid: "500000" })).toBe("20000.00");
  });

  it("never recognizes more than the commission, even on an overpayment", () => {
    expect(recognizedCommission({ ...base, netPaid: "600000" })).toBe("20000.00");
  });

  it("recognizes nothing before full payment under ON_FULL_PAYMENT", () => {
    expect(recognizedCommission({ ...base, netPaid: "499999.99", policy: "ON_FULL_PAYMENT" })).toBe("0.00");
    expect(recognizedCommission({ ...base, netPaid: "500000", policy: "ON_FULL_PAYMENT" })).toBe("20000.00");
  });

  it("reverses with refunds: the net amount paid drives the earned commission", () => {
    // Fully paid, then PKR 100,000 refunded: 400,000 / 500,000 of 20,000 = 16,000, so 4,000 is reversed.
    const before = recognizedCommission({ ...base, netPaid: "500000" });
    const after = recognizedCommission({ ...base, netPaid: "400000" });
    expect(before).toBe("20000.00");
    expect(after).toBe("16000.00");
    // A full refund (or a negative net) earns nothing.
    expect(recognizedCommission({ ...base, netPaid: "-10" })).toBe("0.00");
  });

  it("rounds proportional shares to the cent and the full share exactly", () => {
    const thirds = { commission: "100.00", payable: "300.00" };
    expect(recognizedCommission({ ...thirds, netPaid: "100" })).toBe("33.33");
    expect(recognizedCommission({ ...thirds, netPaid: "200" })).toBe("66.67");
    expect(recognizedCommission({ ...thirds, netPaid: "300" })).toBe("100.00");
  });
});

describe("commission status", () => {
  const s = (o) => commissionStatus({ estimated: "100", recognized: "0", collected: "0", reversed: "0", hasRule: true, ...o });
  it("follows the amounts", () => {
    expect(s({})).toBe("ESTIMATED");
    expect(s({ recognized: "30" })).toBe("PARTIALLY_RECOGNIZED");
    expect(s({ recognized: "100" })).toBe("RECOGNIZED");
    expect(s({ recognized: "100", collected: "40" })).toBe("PARTIALLY_COLLECTED");
    expect(s({ recognized: "30", collected: "30" })).toBe("PARTIALLY_COLLECTED");
    expect(s({ recognized: "100", collected: "100" })).toBe("COLLECTED");
    expect(s({ reversed: "30" })).toBe("REVERSED");
    expect(s({ cancelled: true })).toBe("CANCELLED");
    expect(s({ hasRule: false })).toBe("NO_RULE");
  });
});
