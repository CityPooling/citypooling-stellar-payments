import { describe, expect, it } from "vitest";
import { buildEscrowRoles, toTrustlessWorkRoles } from "./roles";

const PASSENGER = "GPASSENGERAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const DRIVER = "GDRIVERAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const PLATFORM = "GPLATFORMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const DISPUTE = "GDISPUTEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

describe("buildEscrowRoles (mapeo del scaffold)", () => {
  const roles = buildEscrowRoles({
    passengerAddress: PASSENGER,
    driverAddress: DRIVER,
    platformAddress: PLATFORM,
    disputeResolverAddress: DISPUTE,
  });

  it("mapea el pasajero como approver", () => {
    expect(roles.approver).toBe(PASSENGER);
  });

  it("mapea el conductor como serviceProvider y receiver", () => {
    expect(roles.serviceProvider).toBe(DRIVER);
    expect(roles.receiver).toBe(DRIVER);
  });

  it("el pasajero firma la liberación (puede hacerlo desde su propia wallet)", () => {
    expect(roles.releaseSigner).toBe(PASSENGER);
  });

  it("mapea CityPooling como dispute resolver y plataforma", () => {
    expect(roles.disputeResolver).toBe(DISPUTE);
    expect(roles.platformAddress).toBe(PLATFORM);
  });

  it("toTrustlessWorkRoles produce exactamente los seis roles single-release", () => {
    expect(Object.keys(toTrustlessWorkRoles(roles)).sort()).toEqual(
      [
        "approver",
        "disputeResolver",
        "platformAddress",
        "receiver",
        "releaseSigner",
        "serviceProvider",
      ].sort(),
    );
  });
});
