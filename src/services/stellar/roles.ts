/**
 * Mapea los actores de CityPooling (pasajero, conductor, plataforma) a los roles
 * del escrow single-release de Trustless Work. Es la única fuente de verdad del
 * mapeo de roles documentado en el README.
 *
 * Mapeo (lo fija la documentación del scaffold en docs/CONTEXTO_CITYPOOLING.md):
 *   - approver        = pasajero    : aprueba que el viaje se realizó.
 *   - serviceProvider = conductor   : presta el servicio y marca el hito hecho.
 *   - receiver        = conductor   : recibe el USDC al liberarse.
 *   - releaseSigner   = CityPooling : firma la liberación (aprobación automática
 *                                     diferida al vencer el período de seguridad).
 *   - disputeResolver = CityPooling : árbitro neutral de disputas.
 *   - platformAddress = CityPooling : dueña del escrow y cobra la comisión.
 *
 * NOTA de diseño: el brief sugería releaseSigner = pasajero (no custodial). El
 * scaffold en cambio modela a CityPooling como release signer (coincide con el
 * "período de seguridad" actual, que es una aprobación automática firmada por la
 * plataforma). Seguimos el scaffold, como pide la consigna, y lo dejamos anotado.
 */

import type { Roles } from "@trustless-work/escrow/types";
import type { EscrowRoles } from "@/domain/types";

export interface BuildRolesInput {
  passengerAddress: string;
  driverAddress: string;
  platformAddress: string;
  disputeResolverAddress: string;
}

/** Roles del dominio del scaffold (EscrowRoles). */
export function buildEscrowRoles(input: BuildRolesInput): EscrowRoles {
  const { passengerAddress, driverAddress, platformAddress, disputeResolverAddress } =
    input;
  return {
    approver: passengerAddress,
    serviceProvider: driverAddress,
    receiver: driverAddress,
    releaseSigner: platformAddress,
    disputeResolver: disputeResolverAddress,
    platformAddress,
  };
}

/** Los mismos roles en la forma que espera la API de Trustless Work. */
export function toTrustlessWorkRoles(roles: EscrowRoles): Roles {
  return {
    approver: roles.approver,
    serviceProvider: roles.serviceProvider,
    receiver: roles.receiver,
    releaseSigner: roles.releaseSigner,
    disputeResolver: roles.disputeResolver,
    platformAddress: roles.platformAddress,
  };
}
