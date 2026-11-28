/**
 * Elige el cliente REST real o el mock en memoria según la config del servidor, y
 * hace muy visible el modo mock con un warning de consola una sola vez.
 * Se usa del lado del SERVIDOR (dentro de /api/stellar/tw).
 */

import type { ServerConfig } from "../config";
import type { TrustlessWorkClient } from "./client";
import { MockTrustlessWorkClient } from "./mock-client";
import { RestTrustlessWorkClient } from "./rest-client";

let warned = false;
// Una sola instancia mock por proceso para conservar estado entre requests.
let sharedMock: MockTrustlessWorkClient | null = null;

export function getTrustlessWorkClient(cfg: ServerConfig): TrustlessWorkClient {
  if (cfg.trustlessWork.mode === "testnet" && cfg.trustlessWork.apiKey) {
    return new RestTrustlessWorkClient(cfg.trustlessWork.apiUrl, cfg.trustlessWork.apiKey);
  }
  if (!warned) {
    console.warn(
      "[stellar] TRUSTLESS_WORK_API_KEY no está seteada: la capa de escrow corre en modo MOCK. " +
        "No se crean transacciones Stellar reales. Seteá la key para usar testnet.",
    );
    warned = true;
  }
  if (!sharedMock) sharedMock = new MockTrustlessWorkClient();
  return sharedMock;
}
