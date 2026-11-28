/**
 * Helpers Stellar livianos, compartidos por servidor y cliente. La construcción
 * de XDR la hace Trustless Work y el saldo on-chain lo leemos por REST de Horizon
 * con fetch. @stellar/stellar-sdk se importa dinámicamente solo para sacar el
 * hash de una transacción firmada.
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

/** Estado USDC de una cuenta: si existe en la red, si tiene trustline y cuánto tiene. */
export type UsdcAccountState =
  | { kind: "no-account" }
  | { kind: "no-trustline" }
  | { kind: "ok"; balance: number };

/** Lee la cuenta por REST de Horizon y distingue cuenta inexistente, sin trustline y saldo. */
export async function fetchUsdcAccountState(
  address: string,
  network: StellarNetwork,
  usdc: { code: string; issuer: string },
): Promise<UsdcAccountState> {
  const res = await fetch(`${HORIZON_URL[network]}/accounts/${address}`, {
    cache: "no-store",
  });
  if (res.status === 404) return { kind: "no-account" };
  if (!res.ok) throw new Error(`Horizon respondió ${res.status}`);
  const data = (await res.json()) as { balances?: HorizonBalance[] };
  const match = (data.balances ?? []).find(
    (b) => b.asset_code === usdc.code && b.asset_issuer === usdc.issuer,
  );
  return match ? { kind: "ok", balance: Number(match.balance) } : { kind: "no-trustline" };
}

/**
 * Saldo USDC real de una cuenta. Devuelve 0 si la cuenta no existe o no tiene la
 * trustline. Funciona en el navegador (fetch).
 */
export async function fetchUsdcBalance(
  address: string,
  network: StellarNetwork,
  usdc: { code: string; issuer: string },
): Promise<number> {
  const state = await fetchUsdcAccountState(address, network, usdc);
  return state.kind === "ok" ? state.balance : 0;
}

/**
 * Hash real (hex) de una transacción firmada, para el link al explorer. Carga
 * @stellar/stellar-sdk recién acá (solo cliente, solo al enviar). Si el XDR no
 * es una transacción Stellar (runtimes de prueba), devuelve undefined.
 */
export async function txHashFromSignedXdr(
  signedXdr: string,
  networkPassphrase: string,
): Promise<string | undefined> {
  try {
    const { TransactionBuilder } = await import("@stellar/stellar-sdk");
    const bytes: Uint8Array = TransactionBuilder.fromXDR(signedXdr, networkPassphrase).hash();
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return undefined;
  }
}
