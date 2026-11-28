/**
 * Proveedor real de Cosmos Pay (solo servidor).
 *
 * Superficie verificada (probe en vivo + SKILL.md oficial de CosmosPay):
 *   base: https://api.cosmospay.lat/cosmos-api/v1
 *   auth: Authorization: Bearer <apiKey>   (prefijo dv_ = testnet, prod_ = mainnet)
 *   POST /payment-intents/pay  { chain:'stellar', destination, amount, asset, msg? }
 *        -> { id, status, uri, qr, link }
 *   GET  /payment-intents/{id}            -> estado del intent
 *   POST /payment-intents/{id}/validate   { txHash }
 *
 * El on-ramp fiat NO está documentado, así que createOnRampSession tira acá y el
 * factory cae al mock para on-ramp. Ver README.
 */

import type { ServerConfig } from "../config";
import type {
  CreatePaymentIntentInput,
  OnRampSession,
  PaymentIntent,
  PaymentProvider,
} from "./provider";

interface CosmosPayIntentResponse {
  id: string;
  status?: string;
  uri?: string;
  qr?: string;
  link?: string;
  amount?: string;
  destination?: string;
}

export class CosmosPayError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = "CosmosPayError";
  }
}

export class CosmosPayProvider implements PaymentProvider {
  readonly mode = "testnet" as const;
  readonly name = "cosmos-pay" as const;

  constructor(private readonly cfg: ServerConfig) {}

  private get base(): string {
    return this.cfg.cosmosPay.apiUrl.replace(/\/$/, "");
  }

  private get destination(): string {
    const dest = this.cfg.cosmosPay.destination;
    if (!dest) {
      throw new CosmosPayError(
        "Falta COSMOS_PAY_DESTINATION (o PLATFORM_ADDRESS) para crear un intent de Cosmos Pay.",
        400,
        null,
      );
    }
    return dest;
  }

  private async request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.cfg.cosmosPay.apiKey}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = text;
    }
    if (!res.ok) {
      const msg =
        (parsed as { message?: string })?.message ?? `Falló la request a Cosmos Pay (${res.status})`;
      throw new CosmosPayError(msg, res.status, parsed);
    }
    return parsed as T;
  }

  private checkoutUrl(id: string, link?: string): string {
    if (link) return link;
    return `${this.cfg.cosmosPay.checkoutUrl.replace(/\/$/, "")}/${id}`;
  }

  async createPaymentIntent(input: CreatePaymentIntentInput): Promise<PaymentIntent> {
    const destination = input.destination ?? this.destination;
    const res = await this.request<CosmosPayIntentResponse>("POST", "/payment-intents/pay", {
      chain: "stellar",
      destination,
      amount: input.amount,
      asset: this.cfg.usdc.code,
      // El campo de nota en Cosmos Pay se llama `msg` (verificado en el SKILL.md).
      msg: input.memo,
    });
    return {
      mode: this.mode,
      provider: this.name,
      id: res.id,
      status: res.status ?? "PENDING",
      uri: res.uri,
      qr: res.qr,
      checkoutUrl: this.checkoutUrl(res.id, res.link),
      amount: res.amount ?? input.amount,
      destination: res.destination ?? destination,
      isMock: false,
    };
  }

  async getPaymentIntent(id: string): Promise<PaymentIntent> {
    const res = await this.request<CosmosPayIntentResponse>(
      "GET",
      `/payment-intents/${encodeURIComponent(id)}`,
    );
    return {
      mode: this.mode,
      provider: this.name,
      id: res.id,
      status: res.status ?? "UNKNOWN",
      uri: res.uri,
      qr: res.qr,
      checkoutUrl: this.checkoutUrl(res.id, res.link),
      amount: res.amount ?? "",
      destination: res.destination ?? this.destination,
      isMock: false,
    };
  }

  async createOnRampSession(): Promise<OnRampSession> {
    // El contrato de on-ramp fiat no está publicado. No inventamos endpoints:
    // quien lo pida recibe el mock. Ver README "Estado de Cosmos Pay".
    throw new CosmosPayError(
      "El on-ramp fiat de Cosmos Pay todavía no está cableado a un contrato verificado. Usá el on-ramp mock o pedí la spec a Cosmos Pay.",
      501,
      null,
    );
  }
}
