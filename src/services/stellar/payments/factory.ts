/**
 * Elige el proveedor real de Cosmos Pay o el mock, con warning ruidoso en modo
 * mock. El on-ramp SIEMPRE cae al mock (contrato real no publicado).
 * Se usa del lado del SERVIDOR (dentro de /api/stellar/cosmos-pay).
 */

import type { ServerConfig } from "../config";
import { CosmosPayProvider } from "./cosmos-pay";
import { MockCosmosPayProvider } from "./mock";
import type {
  CreatePaymentIntentInput,
  OnRampSession,
  PaymentIntent,
  PaymentProvider,
} from "./provider";

let warned = false;

export function getPaymentProvider(cfg: ServerConfig): PaymentProvider {
  if (cfg.cosmosPay.mode === "testnet" && cfg.cosmosPay.apiKey) {
    const real = new CosmosPayProvider(cfg);
    const mock = new MockCosmosPayProvider(cfg);
    // Intents reales, on-ramp mock (su contrato real no está publicado).
    return {
      mode: real.mode,
      name: real.name,
      createPaymentIntent: (input: CreatePaymentIntentInput): Promise<PaymentIntent> =>
        real.createPaymentIntent(input),
      getPaymentIntent: (id: string): Promise<PaymentIntent> => real.getPaymentIntent(id),
      createOnRampSession: (input): Promise<OnRampSession> => mock.createOnRampSession(input),
    };
  }

  if (!warned) {
    console.warn(
      "[stellar] COSMOS_PAY_API_KEY no está seteada: Cosmos Pay corre en modo MOCK. " +
        "No se crean links de pago ni on-ramps reales.",
    );
    warned = true;
  }
  return new MockCosmosPayProvider(cfg);
}
