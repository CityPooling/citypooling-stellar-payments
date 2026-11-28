/**
 * Proveedor de Cosmos Pay para el NAVEGADOR: reenvía a `POST /api/stellar/cosmos-pay`,
 * que del lado del servidor usa el proveedor real con la API key.
 */

import type { StellarBackendMode } from "../config";
import type {
  CosmosMethod,
  CreatePaymentIntentInput,
  OnRampSession,
  PaymentIntent,
  PaymentProvider,
} from "./provider";

export class HttpCosmosPayProvider implements PaymentProvider {
  readonly name = "cosmos-pay" as const;

  constructor(
    readonly mode: StellarBackendMode,
    private readonly apiBase: string = "",
  ) {}

  private async call<T>(method: CosmosMethod, args: unknown): Promise<T> {
    const res = await fetch(`${this.apiBase}/api/stellar/cosmos-pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, args }),
    });
    const data = await res.json().catch(() => undefined);
    if (!res.ok) {
      throw new Error((data as { error?: string })?.error ?? `Falló /api/stellar/cosmos-pay (${res.status})`);
    }
    return data as T;
  }

  createPaymentIntent(input: CreatePaymentIntentInput): Promise<PaymentIntent> {
    return this.call("createPaymentIntent", input);
  }
  getPaymentIntent(id: string): Promise<PaymentIntent> {
    return this.call("getPaymentIntent", id);
  }
  createOnRampSession(input: {
    amount: string;
    fiatCurrency?: string;
    destination?: string;
  }): Promise<OnRampSession> {
    return this.call("createOnRampSession", input);
  }
}
