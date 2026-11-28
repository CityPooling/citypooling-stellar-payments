/**
 * Helpers Stellar sin dependencias pesadas, compartidos por servidor y cliente.
 * No metemos @stellar/stellar-sdk: la construcción de XDR la hace Trustless Work
 * y el saldo on-chain lo leemos por REST de Horizon con fetch.
 */

import { HORIZON_URL, type StellarNetwork } from "./config";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * Genera una dirección pública Stellar simulada, determinística, con prefijo G
 * y 56 chars. NO es un keypair real: solo para modo mock donde no se firma nada.
 */
export function generateMockStellarAddress(seed: string): string {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  let body = "";
  let h = hash;
  for (let i = 0; i < 55; i++) {
    body += BASE32[h % 32];
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
  }
  return "G" + body;
}

/** Chequeo estructural: una clave pública Stellar son 56 chars que arrancan con G. */
export function looksLikeStellarAddress(value: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(value);
}

export function txExplorerUrl(base: string, txHash: string): string {
  return `${base}/tx/${txHash}`;
}

export function contractExplorerUrl(base: string, contractId: string): string {
  return `${base}/contract/${contractId}`;
}

export function accountExplorerUrl(base: string, address: string): string {
  return `${base}/account/${address}`;
}

interface HorizonBalance {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  balance: string;
}

/**
 * Lee el saldo USDC real de una cuenta por REST de Horizon. Devuelve 0 si la
 * cuenta no existe o no tiene la trustline. Funciona en el navegador (fetch).
 */
export async function fetchUsdcBalance(
  address: string,
  network: StellarNetwork,
  usdc: { code: string; issuer: string },
): Promise<number> {
  const res = await fetch(`${HORIZON_URL[network]}/accounts/${address}`, {
    cache: "no-store",
  });
  if (res.status === 404) return 0;
  if (!res.ok) throw new Error(`Horizon respondió ${res.status}`);
  const data = (await res.json()) as { balances?: HorizonBalance[] };
  const match = (data.balances ?? []).find(
    (b) => b.asset_code === usdc.code && b.asset_issuer === usdc.issuer,
  );
  return match ? Number(match.balance) : 0;
}
