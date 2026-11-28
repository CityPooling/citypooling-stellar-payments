/**
 * Helper compartido por los servicios de escrow y disputas para la fase on-chain:
 * preparar el XDR en Trustless Work, firmarlo con la wallet y enviarlo.
 * Devuelve el hash real de la transacción (para el link al explorer).
 * Los runtimes de prueba en modo mock no tocan la red: devuelven un hash de referencia.
 */

import { randomHash } from "../mock/ledger";
import type { StellarRuntime } from "./runtime";
import { txHashFromSignedXdr } from "./stellar-utils";

export interface OnChainResult {
  txHash: string;
  contractId?: string;
}

/** Firma con la wallet y envía por Trustless Work. Falla si la red no confirma. */
export async function signAndSend(
  rt: StellarRuntime,
  unsignedXdr: string | undefined,
  signerAddress: string,
): Promise<OnChainResult> {
  if (!unsignedXdr) throw new Error("Trustless Work no devolvió una transacción sin firmar.");
  const signed = await rt.wallet.signTransaction(unsignedXdr, { address: signerAddress });
  const submit = await rt.tw.sendTransaction(signed);
  if (submit.status !== "SUCCESS") {
    throw new Error(submit.message || "Falló el envío de la transacción a la red.");
  }
  const txHash = (await txHashFromSignedXdr(signed, rt.config.networkPassphrase)) ?? randomHash();
  return { txHash, contractId: submit.contractId };
}

export async function runOnChain(
  rt: StellarRuntime,
  prepare: () => Promise<{ unsignedTransaction?: string }>,
  signerAddress: string,
): Promise<string> {
  if (rt.config.mode.trustlessWork !== "testnet") return randomHash();
  const prep = await prepare();
  return (await signAndSend(rt, prep.unsignedTransaction, signerAddress)).txHash;
}
