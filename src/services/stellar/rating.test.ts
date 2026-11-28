import { describe, expect, it } from "vitest";
import { DEFAULT_LOW_RATING_THRESHOLD, decideRating } from "./rating";

describe("decideRating", () => {
  it("libera con calificaciones altas (aprueba y después libera)", () => {
    for (const r of [3, 4, 5]) {
      const d = decideRating(r);
      expect(d.decision).toBe("release");
      expect(d.steps).toEqual(["approve", "release"]);
    }
  });

  it("libera igual con calificación baja si disputeOnLowRating está apagado (default)", () => {
    const d = decideRating(1);
    expect(d.decision).toBe("release");
    expect(d.steps).toEqual(["approve", "release"]);
  });

  it("abre disputa con calificación baja si disputeOnLowRating está prendido", () => {
    for (const r of [1, 2]) {
      const d = decideRating(r, { disputeOnLowRating: true });
      expect(d.decision).toBe("dispute");
      expect(d.steps).toEqual(["dispute"]);
    }
  });

  it("libera por encima del umbral aunque la disputa esté habilitada", () => {
    expect(decideRating(3, { disputeOnLowRating: true }).decision).toBe("release");
  });

  it("respeta un umbral custom", () => {
    expect(
      decideRating(3, { disputeOnLowRating: true, lowRatingThreshold: 3 }).decision,
    ).toBe("dispute");
  });

  it("usa un umbral por defecto de 2", () => {
    expect(DEFAULT_LOW_RATING_THRESHOLD).toBe(2);
  });

  it("rechaza calificaciones fuera de rango", () => {
    expect(() => decideRating(0)).toThrow();
    expect(() => decideRating(6)).toThrow();
    expect(() => decideRating(Number.NaN)).toThrow();
  });
});
