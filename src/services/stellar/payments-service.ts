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
import { fetchUsdcBalance, txExplorerUrl } from "./stellar-utils";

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
      // No acreditamos: es un link de pago que hay que pagar desde otra wallet o
      // un exchange. Queda pendiente hasta que Cosmos confirma (refreshTopUp).
      const transaction = recordTransaction({
        address,
        type: "recarga",
        amount,
        description: "Recarga con Cosmos Pay",
        txHash: intent.id,
        status: "pendiente",
        payment: { intentId: intent.id, uri: intent.uri, qr: intent.qr },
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

  /**
   * Consulta el link de pago de una recarga pendiente en Cosmos Pay. Si se pagó,
   * la marca acreditada (con el hash real) y relee el saldo en Horizon; si venció
   * o se canceló, la marca fallida. Cualquier otro estado la deja pendiente.
   */
  async refreshTopUp(transactionId: string): Promise<Transaction> {
    const tx = useDemoStore.getState().transactions.find((t) => t.id === transactionId);
    if (!tx) throw new Error("No encontramos esa recarga.");
    if (tx.status !== "pendiente" || !tx.payment) return tx;
    const rt = await this.runtime();
    if (!rt.cosmos) throw new Error("Las recargas no están configuradas: falta COSMOS_PAY_API_KEY en el servidor.");

    const intent = await rt.cosmos.getPaymentIntent(tx.payment.intentId);
    let patch: Partial<Transaction> | null = null;
    if (intent.status === "SUCCEEDED") {
      patch = { status: "acreditada", txHash: intent.txHash ?? tx.txHash };
    } else if (["FAILED", "CANCELLED", "EXPIRED"].includes(intent.status)) {
      patch = { status: "fallida" };
    }
    if (!patch) return tx;

    const updated = { ...tx, ...patch };
    useDemoStore.setState((s) => ({
      transactions: s.transactions.map((t) => (t.id === tx.id ? updated : t)),
    }));
    if (updated.status === "acreditada") {
      try {
        const balance = await fetchUsdcBalance(tx.address, rt.config.network, rt.config.usdc);
        useDemoStore.setState((s) => ({ balances: { ...s.balances, [tx.address]: balance } }));
      } catch {
        /* el polling de Saldo lo vuelve a leer */
      }
    }
    return updated;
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
