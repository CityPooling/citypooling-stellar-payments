import { describe, expect, it } from "vitest";
import { localIsoDay } from "@/lib/dates";
import { createSeed, PLATFORM_ADDRESS } from "./fixtures";

const STELLAR_ACCOUNT = /^G[A-Z2-7]{55}$/;

describe("fixtures", () => {
  const seed = createSeed();

  it("usa direcciones Stellar con formato válido y únicas", () => {
    const addresses = seed.users.map((u) => u.stellarAddress);
    for (const address of addresses) expect(address).toMatch(STELLAR_ACCOUNT);
    expect(new Set(addresses).size).toBe(addresses.length);
    expect(PLATFORM_ADDRESS).toMatch(STELLAR_ACCOUNT);
  });

  it("mantiene las referencias consistentes", () => {
    const userIds = new Set(seed.users.map((u) => u.id));
    const tripIds = new Set(seed.trips.map((t) => t.id));

    for (const trip of seed.trips) expect(userIds.has(trip.driverId)).toBe(true);
    for (const booking of seed.bookings) {
      expect(tripIds.has(booking.tripId)).toBe(true);
      expect(userIds.has(booking.passengerId)).toBe(true);
      if (booking.escrowId) expect(seed.escrows[booking.escrowId]?.bookingId).toBe(booking.id);
    }
    for (const dispute of Object.values(seed.disputes)) {
      expect(seed.escrows[dispute.escrowId]?.status).toBe("en_disputa");
    }
  });

  it("deja la disputa sembrada lista para resolver", () => {
    const pending = Object.values(seed.disputes).filter((d) => d.status !== "resuelta");
    expect(pending.length).toBeGreaterThan(0);
  });

  it("siembra viajes futuros para reservar", () => {
    const today = localIsoDay();
    const upcoming = seed.trips.filter((t) => t.status === "publicado" && t.date > today);
    expect(upcoming.length).toBeGreaterThanOrEqual(3);
  });
});
