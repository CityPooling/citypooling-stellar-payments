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
  txHash?: string;
}

/** Body de POST /payment-intents/pay para cobrar en USDC (código + emisor de la red). */
export function cosmosPayIntentBody(input: {
  destination: string;
  amount: string;
  usdc: { code: string; issuer: string };
  msg?: string;
}) {
  return {
    chain: "stellar" as const,
    destination: input.destination,
    amount: input.amount,
    assetCode: input.usdc.code,
    assetIssuer: input.usdc.issuer,
    // El campo de nota en Cosmos Pay se llama `msg`.
    ...(input.msg ? { msg: input.msg } : {}),
  };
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
      // Mismos headers que el SDK oficial (@cosmosapp/pay_sdk 2.5, REST.buildHeaders):
      // Bearer y además `apikey`, que es el que lee el gateway.
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${this.cfg.cosmosPay.apiKey}`,
        apikey: this.cfg.cosmosPay.apiKey ?? "",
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

  /**
   * Link para pagar el intent. Un `pay` intent devuelve el URI SEP-7 (`uri`) y su
   * QR; el checkout alojado (`payments.cosmospay.lat/{id}`) usa ids de payment
   * link, no de intent, así que solo lo armamos como último recurso.
   */
  private checkoutUrl(id: string, link?: string, uri?: string): string {
    if (link) return link;
    if (uri) return uri;
    return `${this.cfg.cosmosPay.checkoutUrl.replace(/\/$/, "")}/${id}`;
  }

  async createPaymentIntent(input: CreatePaymentIntentInput): Promise<PaymentIntent> {
    const destination = input.destination ?? this.destination;
    // La API identifica el asset por código + emisor (así lo arma resolveIntentBody
    // del SDK oficial). Un `asset: "USDC"` suelto se descarta y el intent queda en XLM.
    const res = await this.request<CosmosPayIntentResponse>("POST", "/payment-intents/pay", cosmosPayIntentBody({
      destination,
      amount: input.amount,
      usdc: this.cfg.usdc,
      msg: input.memo,
    }));
    return {
      mode: this.mode,
      provider: this.name,
      id: res.id,
      status: res.status ?? "PENDING",
      uri: res.uri,
      qr: res.qr,
      checkoutUrl: this.checkoutUrl(res.id, res.link, res.uri),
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
      txHash: res.txHash,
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
