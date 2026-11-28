/**
 * Implementación Stellar de la PaymentsService del scaffold.
 *
 * - topUp (recarga USDC):
 *     - live: crea un link de pago REAL de Cosmos Pay (payment-intent) con
 *       destino la wallet del usuario; registra la recarga como PENDIENTE y NO
 *       acredita el saldo (el saldo real se lee de Horizon cuando el pago llega).
 *       Sin COSMOS_PAY_API_KEY falla con un mensaje claro.
 *     - runtimes de prueba en mock: acredita el saldo al toque.
 * - withdraw (retiro / off-ramp): en live falla con un aviso (el off-ramp fiat de
 *   Cosmos Pay no tiene contrato publicado); en mock, proyección del ledger.
 * - listTransactions: lee del store en ambos modos.
 */

import type { Transaction, TxResult } from "@/domain/types";
import { useDemoStore } from "@/store/demo-store";
import type { PaymentsService } from "../interfaces";
import { moveFunds, randomHash, recordTransaction } from "../mock/ledger";
import { getPaymentsContext, type PaymentsContext } from "./runtime";
import { txExplorerUrl } from "./stellar-utils";

export class StellarPaymentsService implements PaymentsService {
  constructor(
    // Solo red + Cosmos Pay: las recargas no dependen de la key de Trustless Work.
    private readonly runtime: () => Promise<PaymentsContext> = getPaymentsContext,
    /** Live: sin Cosmos Pay no se inventa saldo. Los tests inyectan runtimes en mock. */
    private readonly live: boolean = process.env.NEXT_PUBLIC_SERVICES !== "mock",
  ) {}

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

    if (this.live) {
      // Live sin Cosmos Pay: no inventamos saldo.
      throw new Error("Las recargas no están configuradas: falta COSMOS_PAY_API_KEY en el servidor.");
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
    if (this.live) {
      // El off-ramp a pesos de Cosmos Pay no tiene contrato publicado: no simulamos el retiro.
      throw new Error(
        "El retiro a pesos todavía no está disponible. Tus USDC están en tu wallet: podés moverlos desde ahí.",
      );
    }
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
