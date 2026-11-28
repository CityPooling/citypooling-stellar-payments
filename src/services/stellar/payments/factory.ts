/**
 * Proveedor de Cosmos Pay del lado del SERVIDOR (dentro de /api/stellar/cosmos-pay).
 *
 * La app es live: sin COSMOS_PAY_API_KEY respondemos un error que dice qué falta,
 * en vez de simular la recarga. El on-ramp fiat no tiene contrato publicado, así
 * que el proveedor real lo rechaza explícitamente (ver cosmos-pay.ts).
 */

import type { ServerConfig } from "../config";
import { CosmosPayError, CosmosPayProvider } from "./cosmos-pay";
import type { PaymentProvider } from "./provider";

export function getPaymentProvider(cfg: ServerConfig): PaymentProvider {
  if (!cfg.cosmosPay.apiKey) {
    throw new CosmosPayError(
      "Cosmos Pay no está configurado en el servidor: falta COSMOS_PAY_API_KEY.",
      503,
      null,
    );
  }
  return new CosmosPayProvider(cfg);
}
