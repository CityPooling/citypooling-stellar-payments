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

  it("mapea CityPooling como release signer, dispute resolver y plataforma", () => {
    // El scaffold (docs/CONTEXTO_CITYPOOLING.md) pone a CityPooling como release
    // signer, a diferencia del brief que sugería al pasajero.
    expect(roles.releaseSigner).toBe(PLATFORM);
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
