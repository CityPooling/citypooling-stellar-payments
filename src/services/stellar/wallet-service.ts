/**
 * Implementación Stellar de la WalletService del scaffold.
 *
 * - connect(): abre Stellar Wallets Kit (authModal) y guarda la dirección real,
 *   por usuario de la demo, en el store. Con una wallet mock (runtimes de prueba)
 *   devuelve la dirección del fixture del usuario activo.
 * - getBalance(): saldo USDC real por Horizon; con wallet mock, del store.
 *
 * Solo necesita la red (config pública), no las keys de Trustless Work ni de
 * Cosmos Pay: conectar la wallet y ver el saldo anda aunque falte esa config.
 */

import type { StellarAddress, Usdc } from "@/domain/types";
import { getCurrentUser, useDemoStore } from "@/store/demo-store";
import type { WalletConnection, WalletService } from "../interfaces";
import { balanceOf } from "../mock/ledger";
import { getWalletContext, mockWallet, type WalletContext } from "./runtime";
import { fetchUsdcBalance } from "./stellar-utils";

export class StellarWalletService implements WalletService {
  constructor(private readonly context: () => Promise<WalletContext> = getWalletContext) {}

  async connect(): Promise<WalletConnection> {
    const ctx = await this.context();
    const user = getCurrentUser();

    let connection: WalletConnection;
    if (!ctx.wallet.isMock) {
      const connected = await ctx.wallet.connect();
      connection = {
        address: connected.address,
        walletName: connected.walletName ?? ctx.wallet.walletName,
        // Se guarda por usuario: al firmar como este rol se vuelve a elegir esta app.
        walletId: connected.walletId,
      };
    } else {
      mockWallet().setAddress(user.stellarAddress);
      connection = { address: user.stellarAddress, walletName: ctx.wallet.walletName };
    }

    useDemoStore.setState((s) => ({
      walletByUser: { ...s.walletByUser, [user.id]: connection },
    }));

    // El saldo que muestra la app es el real de la cuenta recién conectada (Horizon).
    if (!ctx.wallet.isMock) {
      try {
        const balance = await this.getBalance(connection.address);
        useDemoStore.setState((s) => ({ balances: { ...s.balances, [connection.address]: balance } }));
      } catch (err) {
        console.warn("[wallet] conectada, pero no se pudo leer el saldo en Horizon", err);
      }
    }
    return connection;
  }

  async disconnect(): Promise<void> {
    const ctx = await this.context();
    const user = getCurrentUser();
    const others = Object.entries(useDemoStore.getState().walletByUser).some(
      ([id, c]) => id !== user.id && !!c,
    );
    // La sesión del kit es una sola para todo el navegador: si otro rol de la demo
    // sigue conectado, no la cerramos o le cortaríamos la firma a ese rol.
    if (!ctx.wallet.isMock && !others) {
      await ctx.wallet.disconnect();
    }
    useDemoStore.setState((s) => ({
      walletByUser: { ...s.walletByUser, [user.id]: null },
    }));
  }

  getConnection(): WalletConnection | null {
    const user = getCurrentUser();
    return useDemoStore.getState().walletByUser[user.id] ?? null;
  }

  async getBalance(address: StellarAddress): Promise<Usdc> {
    const ctx = await this.context();
    if (!ctx.wallet.isMock) {
      return fetchUsdcBalance(address, ctx.config.network, ctx.config.usdc);
    }
    return balanceOf(address);
  }
}
