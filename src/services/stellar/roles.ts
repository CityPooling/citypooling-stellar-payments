/**
 * Mapea los actores de CityPooling (pasajero, conductor, plataforma) a los roles
 * del escrow single-release de Trustless Work. Es la única fuente de verdad del
 * mapeo de roles documentado en el README.
 *
 * Mapeo (lo fija la documentación del scaffold en docs/CONTEXTO_CITYPOOLING.md):
 *   - approver        = pasajero    : aprueba que el viaje se realizó.
 *   - serviceProvider = conductor   : presta el servicio y marca el hito hecho.
 *   - receiver        = conductor   : recibe el USDC al liberarse.
 *   - releaseSigner   = pasajero    : al confirmar el viaje aprueba y libera en el
 *                                     mismo flujo, con su propia wallet.
 *   - disputeResolver = CityPooling : árbitro neutral de disputas (el admin firma
 *                                     con la wallet de la plataforma).
 *   - platformAddress = CityPooling : dueña del escrow y cobra la comisión.
 *
 * NOTA de diseño: el scaffold ponía a CityPooling como releaseSigner (aprobación
 * automática al vencer el período de seguridad). En live eso no se puede firmar:
 * la liberación corre en el navegador del pasajero y la clave de la plataforma no
 * está ahí (el contrato exige release_signer.require_auth()). Volvemos a lo que
 * sugería el brief: releaseSigner = pasajero, no custodial. Si el pasajero nunca
 * confirma, el conductor tiene la disputa. Una liberación automática por la
 * plataforma necesitaría un endpoint de servidor que firme con su clave.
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
    releaseSigner: passengerAddress,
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
