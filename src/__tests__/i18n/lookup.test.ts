import { describe, expect, it, vi } from "vitest";
import { i18n } from "../../i18n";

describe("i18n lookup", () => {
  it("treats an empty key as missing, not as the whole catalog", () => {
    const t = i18n({
      locale: "en",
      messages: { en: { yes: "Yes", other: "Other", one: "One" } },
    });
    expect(t("")).toBe("");
    expect(t("", { count: 1 })).toBe("");
    expect(i18n({ locale: "en", messages: {} })("x")).toBe("x");
  });

  it("reuses one Intl object per locale and options", () => {
    const made = vi.spyOn(Intl, "NumberFormat");
    const state = { locale: "de", messages: {} };
    const t = i18n(state);
    for (let i = 0; i < 5; i++) t.currency(i, "EUR");
    expect(made).toHaveBeenCalledTimes(1);
    expect(t.currency(1234.5, "EUR")).toContain("1.234,50");
    expect(t.currency(1234.5, "USD")).toContain("$");
    state.locale = "en";
    expect(t.currency(1234.5, "EUR")).toBe("€1,234.50");
    expect(t.number(0.5, { style: "percent" })).toBe("50%");
    made.mockRestore();
  });
});
