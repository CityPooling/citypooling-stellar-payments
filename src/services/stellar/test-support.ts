/**
 * Utilidades compartidas por los tests de la capa Stellar (no es un archivo de
 * test en sí). Arma runtimes de prueba y wallets pass-through.
 */

import { useDemoStore } from "@/store/demo-store";
import {
  DEFAULT_TESTNET_USDC_ISSUER,
  EXPLORER_BASE,
  HORIZON_URL,
  NETWORK_PASSPHRASES,
  type PublicStellarConfig,
  type StellarBackendMode,
} from "./config";
import type { PaymentProvider } from "./payments/provider";
import type { StellarRuntime } from "./runtime";
import type { TrustlessWorkClient } from "./trustless-work/client";
import { MockTrustlessWorkClient } from "./trustless-work/mock-client";
import type { SignerWallet } from "./wallet";

export const USDC_ISSUER = DEFAULT_TESTNET_USDC_ISSUER;

/**
 * Simula que todos los usuarios de la demo conectaron su wallet con la dirección
 * de su fixture. Los flujos testnet exigen partes con wallet conectada.
 */
/**
 * Reemplaza fetch para que las consultas a Horizon respondan una cuenta con
 * trustline de USDC y saldo de sobra (los flujos testnet chequean eso antes de
 * desplegar). Devuelve la función para restaurar el fetch original.
 */
export function stubHorizonWithUsdc(balance = "1000"): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (!url.includes("horizon")) throw new Error(`fetch inesperado en test: ${url}`);
    return new Response(
      JSON.stringify({
        balances: [{ asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC_ISSUER, balance }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

export function connectAllWallets(): void {
  useDemoStore.setState((s) => ({
    walletByUser: Object.fromEntries(
      s.users.map((u) => [u.id, { address: u.stellarAddress, walletName: "test" }]),
    ),
  }));
}

/** Wallet que firma cualquier XDR (para tests de armado de payload). */
export class AnyXdrWallet implements SignerWallet {
  readonly isMock = true;
  readonly walletName = "test";
  signed: string[] = [];
  async connect() {
    return { address: "GTEST" };
  }
  async getAddress() {
    return { address: "GTEST" };
  }
  async signTransaction(xdr: string) {
    this.signed.push(xdr);
    return `signed:${xdr}`;
  }
  async disconnect() {}
}

export function mockConfig(
  overrides: Partial<PublicStellarConfig> = {},
): PublicStellarConfig {
  return {
    network: "testnet",
    networkPassphrase: NETWORK_PASSPHRASES.testnet,
    explorerBase: EXPLORER_BASE.testnet,
    horizonUrl: HORIZON_URL.testnet,
    mode: { trustlessWork: "mock", cosmosPay: "mock" },
    platformAddress: undefined,
    disputeResolverAddress: undefined,
    platformFeePct: 0,
    usdc: { code: "USDC", issuer: USDC_ISSUER },
    ...overrides,
  };
}

export function makeRuntime(opts: {
  twMode?: StellarBackendMode;
  cosmosMode?: StellarBackendMode;
  tw?: TrustlessWorkClient;
  wallet?: SignerWallet;
  cosmos?: PaymentProvider | null;
  platformAddress?: string;
  disputeResolverAddress?: string;
}): StellarRuntime {
  const twMode = opts.twMode ?? "mock";
  const config = mockConfig({
    mode: { trustlessWork: twMode, cosmosPay: opts.cosmosMode ?? "mock" },
    platformAddress: opts.platformAddress,
    disputeResolverAddress: opts.disputeResolverAddress ?? opts.platformAddress,
  });
  return {
    config,
    tw: opts.tw ?? new MockTrustlessWorkClient(),
    wallet: opts.wallet ?? new AnyXdrWallet(),
    cosmos: opts.cosmos ?? null,
  };
}
