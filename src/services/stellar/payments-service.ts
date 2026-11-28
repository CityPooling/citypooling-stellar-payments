/**
 * Implementación Stellar de la PaymentsService del scaffold.
 *
 * - topUp (recarga USDC):
 *     - testnet: crea un link de pago REAL de Cosmos Pay (payment-intent) con
 *       destino la wallet del usuario; registra la recarga como PENDIENTE y NO
 *       acredita el saldo (la liquidación ocurre al pagar el checkout / webhook).
 *     - mock: acredita el saldo al toque y registra la recarga (como el scaffold mock).
 * - withdraw (retiro / off-ramp): proyección del ledger de la demo en ambos modos.
 *   El off-ramp fiat real de Cosmos Pay no tiene contrato verificado (ítem abierto).
 * - listTransactions: lee del store en ambos modos.
 */

import type { Transaction, TxResult } from "@/domain/types";
import { useDemoStore } from "@/store/demo-store";
import type { PaymentsService } from "../interfaces";
import { moveFunds, randomHash, recordTransaction } from "../mock/ledger";
import { getStellarRuntime, type StellarRuntime } from "./runtime";
import { txExplorerUrl } from "./stellar-utils";

export class StellarPaymentsService implements PaymentsService {
  constructor(private readonly runtime: () => Promise<StellarRuntime> = getStellarRuntime) {}

  async topUp(address: string, amount: number): Promise<TxResult<Transaction>> {
    if (amount <= 0) throw new Error("El monto tiene que ser mayor a 0");
    const rt = await this.runtime();

    if (rt.config.mode.cosmosPay === "testnet" && rt.cosmos) {
      const intent = await rt.cosmos.createPaymentIntent({
        amount: String(amount),
        memo: "Recarga CityPooling",
        destination: address,
      });
      // No acreditamos: es un link de pago. Se liquida al completar el checkout.
      const transaction = recordTransaction({
        address,
        type: "recarga",
        amount,
        description: "Recarga con Cosmos Pay (pago pendiente)",
        txHash: intent.id,
      });
      return { txHash: intent.id, explorerUrl: intent.checkoutUrl, data: transaction };
    }

    const txHash = randomHash();
    moveFunds(address, amount);
    const transaction = recordTransaction({
      address,
      type: "recarga",
      amount,
      description: "Recarga de saldo",
      txHash,
    });
    return { txHash, explorerUrl: txExplorerUrl(rt.config.explorerBase, txHash), data: transaction };
  }

  async withdraw(address: string, amount: number): Promise<TxResult<Transaction>> {
    if (amount <= 0) throw new Error("El monto tiene que ser mayor a 0");
    const rt = await this.runtime();
    const txHash = randomHash();
    moveFunds(address, -amount);
    const transaction = recordTransaction({
      address,
      type: "retiro",
      amount: -amount,
      description: "Retiro de saldo",
      txHash,
    });
    return { txHash, explorerUrl: txExplorerUrl(rt.config.explorerBase, txHash), data: transaction };
  }

  async listTransactions(address: string): Promise<Transaction[]> {
    return useDemoStore.getState().transactions.filter((t) => t.address === address);
  }
}
