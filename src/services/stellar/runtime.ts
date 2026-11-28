/**
 * Cableado del lado del cliente para el modo live (Stellar testnet):
 *
 * - Trustless Work: HttpTrustlessWorkClient (proxy a /api/stellar/tw, con la key en el servidor).
 * - Wallet de firma: StellarWalletsKitSigner (Varial/Freighter, xBull, Albedo, Rabet,
 *   LOBSTR, Hana y Cosmos Pay Wallet).
 * - Cosmos Pay: HttpCosmosPayProvider, o null si el servidor no tiene COSMOS_PAY_API_KEY.
 *
 * La config se lee de GET /api/stellar/config y se cachea. No hay fallback a mock:
 * si falta configuración, las operaciones fallan con un mensaje que dice qué falta.
 * Los tests inyectan su runtime con __setStellarRuntimeForTests o por constructor.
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

// Wallet mock compartida: solo la usan runtimes de prueba en modo mock.
let sharedMockWallet: MockSignerWallet | null = null;
let runtimePromise: Promise<StellarRuntime> | null = null;

export function mockWallet(): MockSignerWallet {
  if (!sharedMockWallet) sharedMockWallet = new MockSignerWallet("");
  return sharedMockWallet;
}

let configPromise: Promise<PublicStellarConfig> | null = null;

async function fetchPublicConfig(): Promise<PublicStellarConfig> {
  if (typeof window === "undefined") return DEFAULT_PUBLIC_CONFIG;
  const res = await fetch("/api/stellar/config", { cache: "no-store" });
  if (!res.ok) throw new Error(`No se pudo leer la configuración de Stellar (${res.status}).`);
  return (await res.json()) as PublicStellarConfig;
}

/**
 * Arma el runtime live de escrow y disputas. Sin fallback silencioso a mock: si
 * el servidor no tiene la key de Trustless Work, esas operaciones fallan diciendo
 * qué falta. Las recargas (getPaymentsContext) y la wallet (getWalletContext) no
 * pasan por acá: funcionan aunque falte la key de Trustless Work.
 */
// Una sola wallet real por pestaña: la comparten la conexión y la firma.
let sharedSigner: StellarWalletsKitSigner | null = null;

function liveSigner(config: PublicStellarConfig): StellarWalletsKitSigner {
  if (!sharedSigner) {
    sharedSigner = new StellarWalletsKitSigner(config.networkPassphrase, {
      // NEXT_PUBLIC_*: Next lo reemplaza en el build, así que tiene que leerse literal.
      cosmosWalletUrl: process.env.NEXT_PUBLIC_COSMOS_WALLET_URL || undefined,
    });
  }
  return sharedSigner;
}

function buildRuntime(config: PublicStellarConfig): StellarRuntime {
  if (config.mode.trustlessWork !== "testnet") {
    throw new Error(
      "La app no está configurada para operar en Stellar: falta TRUSTLESS_WORK_API_KEY en el servidor.",
    );
  }
  return {
    config,
    tw: new HttpTrustlessWorkClient(),
    wallet: liveSigner(config),
    cosmos: config.mode.cosmosPay === "testnet" ? new HttpCosmosPayProvider("testnet") : null,
  };
}

/** Lo que necesitan las recargas: la red y Cosmos Pay (null si el servidor no tiene su key). */
export interface PaymentsContext {
  config: PublicStellarConfig;
  cosmos: PaymentProvider | null;
}

/** Contexto de pagos: no depende de Trustless Work, solo de Cosmos Pay. */
export async function getPaymentsContext(): Promise<PaymentsContext> {
  const config = await getStellarPublicConfig();
  return {
    config,
    cosmos: config.mode.cosmosPay === "testnet" ? new HttpCosmosPayProvider("testnet") : null,
  };
}

/** Lo que necesita la conexión de wallet: la red y el firmante. */
export interface WalletContext {
  config: PublicStellarConfig;
  wallet: SignerWallet;
}

/**
 * Contexto para conectar la wallet y leer saldos. A diferencia del runtime, no
 * exige las keys de Trustless Work ni de Cosmos Pay: conectar y ver el saldo
 * real solo necesitan la red.
 */
export async function getWalletContext(): Promise<WalletContext> {
  const config = await getStellarPublicConfig();
  return { config, wallet: liveSigner(config) };
}

/** Config pública (cacheada). No falla por falta de keys: la usa el indicador de modo. */
export function getStellarPublicConfig(): Promise<PublicStellarConfig> {
  if (!configPromise) {
    configPromise = fetchPublicConfig().catch((err) => {
      configPromise = null; // reintentar en la próxima llamada
      throw err;
    });
  }
  return configPromise;
}

/** Devuelve el runtime live (cacheado). Falla con un mensaje claro si falta configuración. */
export function getStellarRuntime(): Promise<StellarRuntime> {
  if (!runtimePromise) {
    runtimePromise = getStellarPublicConfig()
      .then(buildRuntime)
      .catch((err) => {
        runtimePromise = null;
        throw err;
      });
  }
  return runtimePromise;
}

/** Permite inyectar un runtime (tests) y resetear la cache. */
export function __setStellarRuntimeForTests(runtime: StellarRuntime | null): void {
  runtimePromise = runtime ? Promise.resolve(runtime) : null;
  configPromise = runtime ? Promise.resolve(runtime.config) : null;
  sharedMockWallet = null;
  sharedSigner = null;
}
