/**
 * Configuración de red y entorno para la capa Stellar.
 *
 * Los secretos (API keys) solo se leen acá, del lado del servidor. La presencia
 * de TRUSTLESS_WORK_API_KEY / COSMOS_PAY_API_KEY es lo que decide si cada
 * proveedor corre en modo "testnet" (real) o "mock" (fallback en memoria).
 *
 * El navegador nunca importa los secretos: lee la configuración pública por
 * `GET /api/stellar/config` (ver `toPublicConfig`).
 */

export type StellarBackendMode = "testnet" | "mock";
export type StellarNetwork = "testnet" | "public";

export const NETWORK_PASSPHRASES: Record<StellarNetwork, string> = {
  testnet: "Test SDF Network ; September 2015",
  public: "Public Global Stellar Network ; September 2015",
};

export const EXPLORER_BASE: Record<StellarNetwork, string> = {
  testnet: "https://stellar.expert/explorer/testnet",
  public: "https://stellar.expert/explorer/public",
};

export const HORIZON_URL: Record<StellarNetwork, string> = {
  testnet: "https://horizon-testnet.stellar.org",
  public: "https://horizon.stellar.org",
};

/** Emisor de USDC de testnet (circle/stellar faucet). */
export const DEFAULT_TESTNET_USDC_ISSUER =
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

/** Base del dev API de Trustless Work. */
export const DEFAULT_TW_API_URL = "https://dev.api.trustlesswork.com";

/** Base del API de Cosmos Pay. */
export const DEFAULT_COSMOS_API_URL = "https://api.cosmospay.lat/cosmos-api/v1";

/** Checkout alojado de Cosmos Pay. */
export const DEFAULT_COSMOS_CHECKOUT_URL = "https://payments.cosmospay.lat";

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export interface ServerConfig {
  network: StellarNetwork;
  networkPassphrase: string;
  explorerBase: string;
  horizonUrl: string;
  trustlessWork: {
    mode: StellarBackendMode;
    apiKey?: string;
    apiUrl: string;
  };
  cosmosPay: {
    mode: StellarBackendMode;
    apiKey?: string;
    apiUrl: string;
    destination?: string;
    checkoutUrl: string;
  };
  platformAddress?: string;
  disputeResolverAddress?: string;
  /** Comisión de la plataforma en PORCENTAJE (así la interpreta Trustless Work). */
  platformFeePct: number;
  usdc: { code: string; issuer: string };
}

/** Lee y valida la configuración del entorno. Solo del lado del servidor. */
export function getServerConfig(): ServerConfig {
  const network: StellarNetwork =
    env("NEXT_PUBLIC_STELLAR_NETWORK") === "public" ? "public" : "testnet";

  const twApiKey = env("TRUSTLESS_WORK_API_KEY");
  const cpApiKey = env("COSMOS_PAY_API_KEY");
  const platformAddress = env("PLATFORM_ADDRESS");

  return {
    network,
    networkPassphrase: NETWORK_PASSPHRASES[network],
    explorerBase: EXPLORER_BASE[network],
    horizonUrl: HORIZON_URL[network],
    trustlessWork: {
      mode: twApiKey ? "testnet" : "mock",
      apiKey: twApiKey,
      apiUrl: env("TRUSTLESS_WORK_API_URL") ?? DEFAULT_TW_API_URL,
    },
    cosmosPay: {
      mode: cpApiKey ? "testnet" : "mock",
      apiKey: cpApiKey,
      apiUrl: env("COSMOS_PAY_API_URL") ?? DEFAULT_COSMOS_API_URL,
      destination: env("COSMOS_PAY_DESTINATION") ?? platformAddress,
      checkoutUrl: env("COSMOS_PAY_CHECKOUT_URL") ?? DEFAULT_COSMOS_CHECKOUT_URL,
    },
    platformAddress,
    disputeResolverAddress: env("DISPUTE_RESOLVER_ADDRESS") ?? platformAddress,
    platformFeePct: Number(env("PLATFORM_FEE_PCT") ?? "0") || 0,
    usdc: {
      code: env("USDC_CODE") ?? "USDC",
      issuer: env("USDC_ISSUER") ?? DEFAULT_TESTNET_USDC_ISSUER,
    },
  };
}

/** Configuración pública (sin secretos) que el navegador puede leer. */
export interface PublicStellarConfig {
  network: StellarNetwork;
  networkPassphrase: string;
  explorerBase: string;
  horizonUrl: string;
  mode: { trustlessWork: StellarBackendMode; cosmosPay: StellarBackendMode };
  platformAddress?: string;
  disputeResolverAddress?: string;
  platformFeePct: number;
  usdc: { code: string; issuer: string };
}

export function toPublicConfig(cfg: ServerConfig): PublicStellarConfig {
  return {
    network: cfg.network,
    networkPassphrase: cfg.networkPassphrase,
    explorerBase: cfg.explorerBase,
    horizonUrl: cfg.horizonUrl,
    mode: { trustlessWork: cfg.trustlessWork.mode, cosmosPay: cfg.cosmosPay.mode },
    platformAddress: cfg.platformAddress,
    disputeResolverAddress: cfg.disputeResolverAddress,
    platformFeePct: cfg.platformFeePct,
    usdc: cfg.usdc,
  };
}
