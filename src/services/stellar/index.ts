import type { Services } from "../interfaces";

function notImplemented(method: string): never {
  throw new Error(`services/stellar: ${method} todavía no está implementado`);
}

export const stellarServices: Services = {
  wallet: {
    connect: () => notImplemented("wallet.connect"),
    disconnect: () => notImplemented("wallet.disconnect"),
    getConnection: () => notImplemented("wallet.getConnection"),
    getBalance: () => notImplemented("wallet.getBalance"),
  },
  escrow: {
    create: () => notImplemented("escrow.create"),
    fund: () => notImplemented("escrow.fund"),
    markCompleted: () => notImplemented("escrow.markCompleted"),
    approve: () => notImplemented("escrow.approve"),
    release: () => notImplemented("escrow.release"),
    refund: () => notImplemented("escrow.refund"),
    get: () => notImplemented("escrow.get"),
  },
  payments: {
    topUp: () => notImplemented("payments.topUp"),
    withdraw: () => notImplemented("payments.withdraw"),
    listTransactions: () => notImplemented("payments.listTransactions"),
  },
  disputes: {
    open: () => notImplemented("disputes.open"),
    resolve: () => notImplemented("disputes.resolve"),
    get: () => notImplemented("disputes.get"),
    list: () => notImplemented("disputes.list"),
  },
};
