/**
 * Helper compartido por los servicios de escrow y disputas para la fase on-chain
 * real (solo testnet): preparar el XDR, firmarlo con la wallet y enviarlo.
 * En modo mock no toca la red: solo devuelve un hash de referencia.
 */

import { randomHash } from "../mock/ledger";
import type { StellarRuntime } from "./runtime";

export async function runOnChain(
  rt: StellarRuntime,
  prepare: () => Promise<{ unsignedTransaction?: string }>,
  signerAddress: string,
): Promise<string> {
  if (rt.config.mode.trustlessWork !== "testnet") return randomHash();
  const prep = await prepare();
  const xdr = prep.unsignedTransaction;
  if (!xdr) throw new Error("Trustless Work no devolvió una transacción sin firmar.");
  const signed = await rt.wallet.signTransaction(xdr, { address: signerAddress });
  const submit = await rt.tw.sendTransaction(signed);
  if (submit.status !== "SUCCESS") {
    throw new Error(submit.message || "Falló el envío de la transacción a la red.");
  }
  return randomHash();
}
