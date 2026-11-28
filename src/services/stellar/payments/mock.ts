/**
 * Proveedor MOCK de Cosmos Pay. Se usa cuando falta COSMOS_PAY_API_KEY, y SIEMPRE
 * para el on-ramp fiat (cuyo contrato real no está publicado).
 *
 * Produce intents con pinta real pero claramente falsos, en memoria. Nunca toca
 * la red ni mueve fondos.
 */

import type { ServerConfig } from "../config";
import type {
  CreatePaymentIntentInput,
  OnRampSession,
  PaymentIntent,
  PaymentProvider,
} from "./provider";

export class MockCosmosPayProvider implements PaymentProvider {
  readonly mode = "mock" as const;
  readonly name = "cosmos-pay" as const;
  private readonly intents = new Map<string, PaymentIntent>();
  private tick = 0;

  constructor(private readonly cfg: ServerConfig) {}

  private destination(override?: string): string {
    return (
      override ??
      this.cfg.cosmosPay.destination ??
      this.cfg.platformAddress ??
      "GPLATFORMMOCKDESTINATIONAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
    );
  }

  async createPaymentIntent(input: CreatePaymentIntentInput): Promise<PaymentIntent> {
    const id = `cpi_mock_${++this.tick}`;
    const destination = this.destination(input.destination);
    const uri =
      `web+stellar:pay?destination=${destination}&amount=${input.amount}` +
      `&asset_code=${this.cfg.usdc.code}&asset_issuer=${this.cfg.usdc.issuer}` +
      (input.memo ? `&memo=${encodeURIComponent(input.memo)}` : "");
    const intent: PaymentIntent = {
      mode: this.mode,
      provider: this.name,
      id,
      status: "PENDING",
      uri,
      qr: undefined,
      checkoutUrl: `${this.cfg.cosmosPay.checkoutUrl.replace(/\/$/, "")}/${id}`,
      amount: input.amount,
      destination,
      isMock: true,
    };
    this.intents.set(id, intent);
    return intent;
  }

  async getPaymentIntent(id: string): Promise<PaymentIntent> {
    const intent = this.intents.get(id);
    if (!intent) throw new Error(`Intent mock de Cosmos Pay ${id} inexistente`);
    // Simula progreso: después de leerlo una vez, hacemos de cuenta que salió bien.
    intent.status = "SUCCEEDED";
    return intent;
  }

  async createOnRampSession(input: {
    amount: string;
    fiatCurrency?: string;
    destination?: string;
  }): Promise<OnRampSession> {
    const id = `cpo_mock_${++this.tick}`;
    return {
      mode: this.mode,
      provider: this.name,
      id,
      status: "PENDING",
      hostedUrl: `${this.cfg.cosmosPay.checkoutUrl.replace(/\/$/, "")}/onramp/${id}`,
      isMock: true,
      note: `On-ramp MOCK por ${input.amount} ${this.cfg.usdc.code} (fiat ${
        input.fiatCurrency ?? "n/a"
      }). El contrato real de on-ramp fiat de Cosmos Pay todavía no está cableado.`,
    };
  }
}
