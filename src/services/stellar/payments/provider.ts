/**
 * PaymentProvider: cómo un pasajero recarga USDC en Stellar (link de pago /
 * on-ramp) cuando no tiene USDC en su wallet. La liquidación principal de
 * CityPooling es el escrow de Trustless Work; esto es un rail complementario.
 *
 * Implementaciones:
 *   - CosmosPayProvider     : real, pega al API de payment-intents de Cosmos Pay. [servidor]
 *   - MockCosmosPayProvider : mock en memoria claramente etiquetado. [cliente/servidor]
 *   - HttpCosmosPayProvider : proxy del navegador a /api/stellar/cosmos-pay. [cliente]
 *
 * HONESTIDAD: el link de pago cripto de Cosmos Pay (crear intent -> uri/qr/checkout
 * -> validar) es REAL y verificado contra el SKILL.md oficial. El on-ramp FIAT
 * existe en el SDK pero su contrato request/response no está publicado, así que
 * `createOnRampSession` es SOLO MOCK y hay que cablearlo cuando Cosmos Pay lo
 * publique. Ver README, sección "Estado de Cosmos Pay".
 */

import type { StellarBackendMode } from "../config";

export const COSMOS_METHODS = ["createPaymentIntent", "getPaymentIntent", "createOnRampSession"] as const;
export type CosmosMethod = (typeof COSMOS_METHODS)[number];

export interface CreatePaymentIntentInput {
  /** Monto a cobrar, string decimal en unidades de USDC (ej "12.5"). */
  amount: string;
  /** Nota libre que ve el pagador (ej el id del viaje). Va al campo `msg`. */
  memo?: string;
  /** Override del destino (merchant). Default: la config. */
  destination?: string;
}

export interface PaymentIntent {
  mode: StellarBackendMode;
  provider: "cosmos-pay";
  id: string;
  status: string;
  /** URI SEP-7 que entiende la wallet (web+stellar:pay?...). */
  uri?: string;
  /** Data URL PNG base64 de un QR para el uri. */
  qr?: string;
  /** Link de checkout alojado que el pasajero puede abrir en el navegador. */
  checkoutUrl: string;
  amount: string;
  destination: string;
  /** Hash de la transacción que pagó el intent, cuando ya se pagó. */
  txHash?: string;
  /** true cuando viene de un adaptador MOCK (nunca es un cobro real). */
  isMock: boolean;
}

export interface OnRampSession {
  mode: StellarBackendMode;
  provider: "cosmos-pay";
  id: string;
  status: string;
  hostedUrl: string;
  isMock: boolean;
  note?: string;
}

export interface PaymentProvider {
  readonly mode: StellarBackendMode;
  readonly name: "cosmos-pay";
  createPaymentIntent(input: CreatePaymentIntentInput): Promise<PaymentIntent>;
  getPaymentIntent(id: string): Promise<PaymentIntent>;
  /** On-ramp fiat (pagás con plata local, recibís USDC). SOLO MOCK por ahora. */
  createOnRampSession(input: {
    amount: string;
    fiatCurrency?: string;
    destination?: string;
  }): Promise<OnRampSession>;
}
