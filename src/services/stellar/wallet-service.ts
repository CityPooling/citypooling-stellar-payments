/**
 * Implementación Stellar de la WalletService del scaffold.
 *
 * - connect(): en testnet abre Stellar Wallets Kit (authModal) y guarda la
 *   dirección real; en mock devuelve la dirección del usuario activo según el rol
 *   (igual que el mock del scaffold). La conexión se guarda en el store por usuario.
 * - getBalance(): en testnet lee el saldo USDC real por Horizon; en mock, del store.
 */

import type { StellarAddress, Usdc } from "@/domain/types";
import { getCurrentUser, useDemoStore } from "@/store/demo-store";
import type { WalletConnection, WalletService } from "../interfaces";
import { balanceOf } from "../mock/ledger";
import { getStellarRuntime, mockWallet, type StellarRuntime } from "./runtime";
import { fetchUsdcBalance } from "./stellar-utils";

export class StellarWalletService implements WalletService {
  constructor(private readonly runtime: () => Promise<StellarRuntime> = getStellarRuntime) {}

  async connect(): Promise<WalletConnection> {
    const rt = await this.runtime();
    const user = getCurrentUser();

    let connection: WalletConnection;
    if (rt.config.mode.trustlessWork === "testnet") {
      const { address } = await rt.wallet.connect();
      connection = { address, walletName: rt.wallet.walletName };
    } else {
      mockWallet().setAddress(user.stellarAddress);
      connection = { address: user.stellarAddress, walletName: rt.wallet.walletName };
    }

    useDemoStore.setState((s) => ({
      walletByUser: { ...s.walletByUser, [user.id]: connection },
    }));
    return connection;
  }

  async disconnect(): Promise<void> {
    const rt = await this.runtime();
    if (rt.config.mode.trustlessWork === "testnet") {
      await rt.wallet.disconnect();
    }
    const user = getCurrentUser();
    useDemoStore.setState((s) => ({
      walletByUser: { ...s.walletByUser, [user.id]: null },
    }));
  }

  getConnection(): WalletConnection | null {
    const user = getCurrentUser();
    return useDemoStore.getState().walletByUser[user.id] ?? null;
  }

  async getBalance(address: StellarAddress): Promise<Usdc> {
    const rt = await this.runtime();
    if (rt.config.mode.trustlessWork === "testnet") {
      return fetchUsdcBalance(address, rt.config.network, rt.config.usdc);
    }
    return balanceOf(address);
  }
}
