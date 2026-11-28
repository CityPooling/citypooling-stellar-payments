import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayDiff, localIsoDay, numericDate, relativeDay, weekdayShort, weekdayWithDate } from "./dates";

describe("dates", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 10, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("calcula días relativos a hoy", () => {
    expect(localIsoDay()).toBe("2026-11-27");
    expect(dayDiff("2026-11-28")).toBe(1);
    expect(relativeDay("2026-11-27")).toBe("Hoy");
    expect(relativeDay("2026-11-28")).toBe("Mañana");
    expect(relativeDay("2026-11-26")).toBe("Ayer");
    expect(relativeDay("2026-11-30")).toBe("Lunes 30/11");
  });

  it("formatea fechas como en la app", () => {
    expect(weekdayWithDate("2026-06-24")).toBe("Miércoles 24/06");
    expect(weekdayShort("2026-06-11")).toBe("jueves 11");
    expect(numericDate("2026-06-24")).toBe("24/6/2026");
  });
});
