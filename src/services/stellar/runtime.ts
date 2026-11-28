/**
 * Cableado del lado del cliente: decide, según la config pública del servidor, si
 * cada capa corre contra testnet (real) o mock, y arma los clientes elegidos.
 *
 * - Trustless Work: HttpTrustlessWorkClient (testnet) o MockTrustlessWorkClient (mock, en el browser).
 * - Wallet de firma: StellarWalletsKitSigner (testnet) o MockSignerWallet (mock).
 * - Cosmos Pay: HttpCosmosPayProvider (testnet) o null (mock -> PaymentsService acredita local).
 *
 * La config se lee una sola vez de GET /api/stellar/config y se cachea. Si falla
 * (o estamos en el servidor), caemos a todo-mock, que es el fallback seguro.
 */

import {
  DEFAULT_TESTNET_USDC_ISSUER,
  EXPLORER_BASE,
  HORIZON_URL,
  NETWORK_PASSPHRASES,
  type PublicStellarConfig,
} from "./config";
import { HttpCosmosPayProvider } from "./payments/http-provider";
import type { PaymentProvider } from "./payments/provider";
import type { TrustlessWorkClient } from "./trustless-work/client";
import { HttpTrustlessWorkClient } from "./trustless-work/http-client";
import { MockTrustlessWorkClient } from "./trustless-work/mock-client";
import { MockSignerWallet, StellarWalletsKitSigner, type SignerWallet } from "./wallet";

export interface StellarRuntime {
  config: PublicStellarConfig;
  tw: TrustlessWorkClient;
  wallet: SignerWallet;
  /** Proveedor de Cosmos Pay real (testnet) o null cuando Cosmos corre en mock. */
  cosmos: PaymentProvider | null;
}

const DEFAULT_PUBLIC_CONFIG: PublicStellarConfig = {
  network: "testnet",
  networkPassphrase: NETWORK_PASSPHRASES.testnet,
  explorerBase: EXPLORER_BASE.testnet,
  horizonUrl: HORIZON_URL.testnet,
  mode: { trustlessWork: "mock", cosmosPay: "mock" },
  platformAddress: undefined,
  disputeResolverAddress: undefined,
  platformFeePct: 0,
  usdc: { code: "USDC", issuer: DEFAULT_TESTNET_USDC_ISSUER },
};

// Singletons por sesión de navegador: conservan el estado del escrow mock a lo
// largo de create -> fund -> ... y la dirección de la wallet mock.
let sharedMockTw: MockTrustlessWorkClient | null = null;
let sharedMockWallet: MockSignerWallet | null = null;
let runtimePromise: Promise<StellarRuntime> | null = null;

function mockTw(): MockTrustlessWorkClient {
  if (!sharedMockTw) sharedMockTw = new MockTrustlessWorkClient();
  return sharedMockTw;
}

export function mockWallet(): MockSignerWallet {
  if (!sharedMockWallet) sharedMockWallet = new MockSignerWallet("");
  return sharedMockWallet;
}

async function fetchPublicConfig(): Promise<PublicStellarConfig> {
  if (typeof window === "undefined") return DEFAULT_PUBLIC_CONFIG;
  try {
    const res = await fetch("/api/stellar/config", { cache: "no-store" });
    if (!res.ok) throw new Error(`config ${res.status}`);
    return (await res.json()) as PublicStellarConfig;
  } catch (err) {
    console.warn("[stellar] no se pudo leer /api/stellar/config, se usa todo-mock.", err);
    return DEFAULT_PUBLIC_CONFIG;
  }
}

let warnedMock = false;

function buildRuntime(config: PublicStellarConfig): StellarRuntime {
  const twTestnet = config.mode.trustlessWork === "testnet";
  const cosmosTestnet = config.mode.cosmosPay === "testnet";
  if (!twTestnet && !warnedMock && typeof window !== "undefined") {
    warnedMock = true;
    console.warn(
      "[stellar] NEXT_PUBLIC_SERVICES=stellar pero la capa de escrow corre en modo MOCK " +
        "(falta TRUSTLESS_WORK_API_KEY en el servidor). No hay transacciones Stellar reales.",
    );
  }
  return {
    config,
    tw: twTestnet ? new HttpTrustlessWorkClient() : mockTw(),
    wallet: twTestnet ? new StellarWalletsKitSigner(config.networkPassphrase) : mockWallet(),
    cosmos: cosmosTestnet ? new HttpCosmosPayProvider("testnet") : null,
  };
}

/** Devuelve el runtime (cacheado). Primera llamada lee la config del servidor. */
export function getStellarRuntime(): Promise<StellarRuntime> {
  if (!runtimePromise) {
    runtimePromise = fetchPublicConfig().then(buildRuntime);
  }
  return runtimePromise;
}

/** Config pública ya resuelta (para el indicador de modo en la UI). */
export async function getStellarPublicConfig(): Promise<PublicStellarConfig> {
  return (await getStellarRuntime()).config;
}

/** Permite inyectar un runtime (tests) y resetear la cache. */
export function __setStellarRuntimeForTests(runtime: StellarRuntime | null): void {
  runtimePromise = runtime ? Promise.resolve(runtime) : null;
  sharedMockTw = null;
  sharedMockWallet = null;
}
