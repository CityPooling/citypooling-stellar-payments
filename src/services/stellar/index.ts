/**
 * Servicios Stellar: implementan las cuatro interfaces de services/interfaces.ts
 * detrás del mismo contrato que usa el mock, para que las pantallas cambien de
 * mock -> real solo con NEXT_PUBLIC_SERVICES=stellar.
 *
 * Cada servicio decide en runtime si corre contra testnet (si están las API keys
 * del lado del servidor) o en modo mock (fallback por defecto). El modo se expone
 * en /api/stellar/config y en el panel de demo.
 *
 * Este módulo es seguro de importar en el servidor: Stellar Wallets Kit solo se
 * importa dinámicamente dentro de los métodos de la wallet (browser-only).
 */

import type { Services } from "../interfaces";
import { StellarDisputeService } from "./dispute-service";
import { StellarEscrowService } from "./escrow-service";
import { StellarPaymentsService } from "./payments-service";
import { StellarWalletService } from "./wallet-service";

export const stellarServices: Services = {
  wallet: new StellarWalletService(),
  escrow: new StellarEscrowService(),
  payments: new StellarPaymentsService(),
  disputes: new StellarDisputeService(),
};

export { getStellarPublicConfig } from "./runtime";
