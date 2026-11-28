/**
 * Recarga con Cosmos Pay en live: el link queda pendiente (no suma saldo) hasta
 * que Cosmos confirma el pago; ahí se acredita con el hash real.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrateLegacyTopUps, useDemoStore } from "@/store/demo-store";
import { StellarPaymentsService } from "./payments-service";
import type { PaymentIntent, PaymentProvider } from "./payments/provider";
import { mockConfig, stubHorizonWithUsdc } from "./test-support";

const ADDR = "GBJL3VFDXTAH3LJIWL4UFNM4T5GVVXFKVTASOUBOCNIHUDUCK5EUERZ6";

function fakeCosmos(statusSequence: string[]): PaymentProvider {
  const statuses = [...statusSequence];
  const base: PaymentIntent = {
    mode: "testnet",
    provider: "cosmos-pay",
    id: "pi_1",
    status: "PENDING",
    uri: "web+stellar:pay?destination=G...&amount=5&asset_code=USDC",
    qr: "data:image/png;base64,AA",
    checkoutUrl: "web+stellar:pay?destination=G...",
    amount: "5",
    destination: ADDR,
    isMock: false,
  };
  return {
    mode: "testnet",
    name: "cosmos-pay",
    async createPaymentIntent() {
      return base;
    },
    async getPaymentIntent() {
      const status = statuses.shift() ?? "PENDING";
      return { ...base, status, txHash: status === "SUCCEEDED" ? "abc123" : undefined };
    },
    async createOnRampSession() {
      throw new Error("no");
    },
  };
}

function service(cosmos: PaymentProvider) {
  const config = mockConfig({ mode: { trustlessWork: "testnet", cosmosPay: "testnet" } });
  return new StellarPaymentsService(async () => ({ config, cosmos }), true);
}

let restore: () => void;
beforeEach(() => {
  useDemoStore.getState().reset();
  restore = stubHorizonWithUsdc("25");
});
afterEach(() => restore());

describe("recarga con Cosmos Pay (live)", () => {
  it("queda pendiente con su link y no suma saldo", async () => {
    const { data } = await service(fakeCosmos([])).topUp(ADDR, 5);
    expect(data.status).toBe("pendiente");
    expect(data.payment).toMatchObject({ intentId: "pi_1", qr: "data:image/png;base64,AA" });
    expect(data.payment?.uri).toMatch(/^web\+stellar:pay/);
    expect(useDemoStore.getState().balances[ADDR]).toBeUndefined();
  });

  it("sigue pendiente mientras Cosmos no confirma, y se acredita con el hash real al pagarse", async () => {
    const svc = service(fakeCosmos(["PENDING", "SUCCEEDED"]));
    const { data } = await svc.topUp(ADDR, 5);

    expect((await svc.refreshTopUp(data.id)).status).toBe("pendiente");
    const done = await svc.refreshTopUp(data.id);
    expect(done.status).toBe("acreditada");
    expect(done.txHash).toBe("abc123");
    // El saldo que se muestra es el real de Horizon (el stub responde 25).
    expect(useDemoStore.getState().balances[ADDR]).toBe(25);
    expect(useDemoStore.getState().transactions.find((t) => t.id === data.id)?.status).toBe("acreditada");
  });

  it("migra las recargas viejas sin link de pago a no completadas (no suman saldo)", () => {
    const legacy = {
      ...useDemoStore.getState(),
      transactions: [
        { id: "t1", address: ADDR, type: "recarga" as const, amount: 5, description: "Recarga con Cosmos Pay (pago pendiente)", createdAt: "", txHash: "pi_x" },
        { id: "t2", address: ADDR, type: "escrow_fondeo" as const, amount: -1.1, description: "Reserva", createdAt: "", txHash: "h" },
      ],
    };
    const migrated = migrateLegacyTopUps(legacy);
    expect(migrated.transactions[0].status).toBe("fallida");
    expect(migrated.transactions[1].status).toBeUndefined();
  });

  it("si el link vence, la recarga queda como no completada", async () => {
    const svc = service(fakeCosmos(["EXPIRED"]));
    const { data } = await svc.topUp(ADDR, 5);
    expect((await svc.refreshTopUp(data.id)).status).toBe("fallida");
  });
});
