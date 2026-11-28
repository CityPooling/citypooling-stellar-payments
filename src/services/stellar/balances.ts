/**
 * Saldos después de una operación de escrow o disputa.
 *
 * - Live (Trustless Work en testnet): el saldo de una cuenta real sale SOLO de
 *   Horizon. No lo proyectamos localmente: el polling de useWalletBalance puede
 *   traer el saldo ya descontado antes de que termine el envío, y restar encima
 *   daba saldo negativo ("Saldo insuficiente") después de un depósito exitoso.
 * - Mock / runtimes de prueba: proyección en el ledger local, como siempre.
 */

import { useDemoStore } from "@/store/demo-store";
import { moveFunds } from "../mock/ledger";
import type { StellarRuntime } from "./runtime";
import { fetchUsdcBalance } from "./stellar-utils";

export async function applyBalanceChange(
  rt: Pick<StellarRuntime, "config">,
  address: string,
  delta: number,
): Promise<void> {
  if (rt.config.mode.trustlessWork !== "testnet") {
    moveFunds(address, delta);
    return;
  }
  try {
    const balance = await fetchUsdcBalance(address, rt.config.network, rt.config.usdc);
    useDemoStore.setState((s) => ({ balances: { ...s.balances, [address]: balance } }));
  } catch (err) {
    // La operación on-chain ya salió bien: un saldo desactualizado no la invalida.
    console.warn("[stellar] no se pudo releer el saldo en Horizon", err);
  }
}
