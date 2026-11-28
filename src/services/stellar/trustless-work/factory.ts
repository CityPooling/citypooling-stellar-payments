/**
 * Cliente de Trustless Work del lado del SERVIDOR (dentro de /api/stellar/tw).
 *
 * La app es live: sin TRUSTLESS_WORK_API_KEY no hay escrow posible, así que en
 * vez de simular respondemos un error que dice qué falta configurar. El cliente
 * mock en memoria (mock-client.ts) queda solo para los tests.
 */

import type { ServerConfig } from "../config";
import type { TrustlessWorkClient } from "./client";
import { RestTrustlessWorkClient, TrustlessWorkApiError } from "./rest-client";

export function getTrustlessWorkClient(cfg: ServerConfig): TrustlessWorkClient {
  if (!cfg.trustlessWork.apiKey) {
    throw new TrustlessWorkApiError(
      "Trustless Work no está configurado en el servidor: falta TRUSTLESS_WORK_API_KEY.",
      503,
      null,
    );
  }
  return new RestTrustlessWorkClient(cfg.trustlessWork.apiUrl, cfg.trustlessWork.apiKey);
}
