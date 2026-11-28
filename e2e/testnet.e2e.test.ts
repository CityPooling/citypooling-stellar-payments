/**
 * Ciclo completo on-chain contra Stellar TESTNET y el deploy real.
 *
 * Usa los mismos servicios de la app (StellarEscrowService, StellarDisputeService)
 * y el proxy del deploy (/api/stellar/tw, que tiene la key de Trustless Work).
 * La única diferencia con el navegador es el firmante: en vez de una extensión,
 * firma con las claves de las cuentas de prueba (docs/testnet-accounts.json),
 * leídas de un archivo local que NO está en el repo.
 *
 *   E2E_BASE_URL     deploy a probar (default https://citypooling-stellar.vercel.app)
 *   E2E_WALLETS_FILE claves de las cuentas (default /root/.config/citypooling/testnet-wallets.json)
 *
 * Necesita USDC de testnet en la cuenta del pasajero (faucet.circle.com).
 * Si faltan las claves o el USDC, los tests se saltean con el motivo.
 */

import { existsSync, readFileSync } from "node:fs";
import { Asset, BASE_FEE, Horizon, Keypair, Memo, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { HttpCosmosPayProvider } from "@/services/stellar/payments/http-provider";
import { beforeAll, describe, expect, it } from "vitest";
import type { Booking } from "@/domain/types";
import { USER_IDS } from "@/mocks/fixtures";
import { useDemoStore } from "@/store/demo-store";
import type { PublicStellarConfig } from "@/services/stellar/config";
import { StellarDisputeService } from "@/services/stellar/dispute-service";
import { StellarEscrowService, TW_PROTOCOL_FEE } from "@/services/stellar/escrow-service";
import type { StellarRuntime } from "@/services/stellar/runtime";
import { fetchUsdcAccountState } from "@/services/stellar/stellar-utils";
import { HttpTrustlessWorkClient } from "@/services/stellar/trustless-work/http-client";
import type { ConnectedWallet, SignerWallet } from "@/services/stellar/wallet";

const BASE = (process.env.E2E_BASE_URL ?? "https://citypooling-stellar.vercel.app").replace(/\/$/, "");
const WALLETS_FILE = process.env.E2E_WALLETS_FILE ?? "/root/.config/citypooling/testnet-wallets.json";
const HORIZON = "https://horizon-testnet.stellar.org";

/** Monto chico por viaje para no gastar el USDC del faucet: 1 + 0,10 de comisión. */
const TRIP_COST = 1;
const SERVICE_FEE = 0.1;
const AMOUNT = TRIP_COST + SERVICE_FEE;

type Role = "pasajero" | "conductor" | "plataforma";
type Wallets = Record<Role, { publicKey: string; secret: string }>;

/** Firmante de Node: firma con la clave de la cuenta que pide cada operación. */
class KeypairSigner implements SignerWallet {
  readonly isMock = false;
  readonly walletName = "Claves de prueba (e2e)";
  constructor(
    private readonly keys: Map<string, Keypair>,
    private readonly passphrase: string,
  ) {}
  async connect(): Promise<ConnectedWallet> {
    throw new Error("No aplica en e2e");
  }
  async getAddress() {
    return null;
  }
  async signTransaction(xdr: string, opts?: { address?: string }): Promise<string> {
    const kp = opts?.address ? this.keys.get(opts.address) : undefined;
    if (!kp) throw new Error(`No hay clave de prueba para ${opts?.address}`);
    const tx = TransactionBuilder.fromXDR(xdr, this.passphrase);
    tx.sign(kp);
    return tx.toXDR();
  }
  async disconnect() {}
}

let wallets: Wallets | undefined;
let runtime: StellarRuntime | undefined;
let skipReason = "";

const state = () => useDemoStore.getState();

async function usdc(address: string): Promise<number> {
  const s = await fetchUsdcAccountState(address, "testnet", runtime!.config.usdc);
  return s.kind === "ok" ? s.balance : 0;
}

/** Espera a que Trustless Work indexe el estado del escrow (validateOnChain). */
async function escrowOnChain(contractId: string, predicate: (e: Record<string, unknown>) => boolean) {
  let last: unknown;
  for (let i = 0; i < 12; i++) {
    try {
      const res = (await runtime!.tw.getEscrowByContractId(contractId)) as unknown;
      const escrow = (Array.isArray(res) ? res[0] : res) as Record<string, unknown>;
      last = escrow;
      if (escrow && predicate(escrow)) return escrow;
    } catch (err) {
      last = err instanceof Error ? `error: ${err.message}` : err;
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`Trustless Work no reflejó el estado esperado: ${JSON.stringify(last).slice(0, 400)}`);
}

async function txExists(hash: string): Promise<boolean> {
  const res = await fetch(`${HORIZON}/transactions/${hash}`);
  return res.ok;
}

function newBooking(): Booking {
  const trip = state().trips.find((t) => t.id === "t_manana_martin")!;
  const booking: Booking = {
    id: `b_e2e_${Date.now().toString(36)}`,
    tripId: trip.id,
    passengerId: USER_IDS.pasajera,
    pickup: trip.origin,
    dropoff: trip.destination,
    pickupTime: trip.departureTime,
    dropoffTime: trip.arrivalTime,
    tripCost: TRIP_COST,
    serviceFee: SERVICE_FEE,
    serviceFeeDiscountPct: 0,
    status: "pendiente",
    createdAt: new Date().toISOString(),
  };
  state().addBooking(booking);
  return booking;
}

beforeAll(async () => {
  if (!existsSync(WALLETS_FILE)) {
    skipReason = `no está el archivo de claves ${WALLETS_FILE}`;
    return;
  }
  wallets = JSON.parse(readFileSync(WALLETS_FILE, "utf8")).accounts as Wallets;
  const config = (await (await fetch(`${BASE}/api/stellar/config`)).json()) as PublicStellarConfig;
  if (config.mode.trustlessWork !== "testnet") {
    skipReason = "el deploy no tiene TRUSTLESS_WORK_API_KEY";
    return;
  }
  if (config.platformAddress !== wallets.plataforma.publicKey) {
    skipReason = "PLATFORM_ADDRESS del deploy no es la cuenta de prueba de plataforma (no podríamos firmar la resolución)";
    return;
  }
  const keys = new Map(
    (Object.values(wallets) as { secret: string }[]).map((w) => {
      const kp = Keypair.fromSecret(w.secret);
      return [kp.publicKey(), kp] as const;
    }),
  );
  runtime = {
    config,
    tw: new HttpTrustlessWorkClient(BASE),
    wallet: new KeypairSigner(keys, config.networkPassphrase),
    cosmos: null,
  };
  const passengerUsdc = await usdc(wallets.pasajero.publicKey);
  if (passengerUsdc < AMOUNT * 2) {
    skipReason = `el pasajero tiene ${passengerUsdc} USDC y hacen falta ${AMOUNT * 2} (faucet.circle.com)`;
    return;
  }
  // Las wallets "conectadas" de la demo son las cuentas de prueba.
  state().reset();
  useDemoStore.setState({
    walletByUser: {
      [USER_IDS.pasajera]: { address: wallets.pasajero.publicKey, walletName: "e2e" },
      [USER_IDS.conductor]: { address: wallets.conductor.publicKey, walletName: "e2e" },
      [USER_IDS.admin]: { address: wallets.plataforma.publicKey, walletName: "e2e" },
    },
  });
});

describe("ciclo on-chain en Stellar testnet", () => {
  it("reserva, fondeo, viaje, aprobación y liberación al conductor", async (ctx) => {
    if (skipReason) ctx.skip(skipReason);
    const rt = runtime!;
    const services = { escrow: new StellarEscrowService(async () => rt) };
    const { pasajero, conductor } = wallets!;
    const driverBefore = await usdc(conductor.publicKey);
    const passengerBefore = await usdc(pasajero.publicKey);

    const booking = newBooking();
    const created = await services.escrow.create({
      booking,
      passengerAddress: pasajero.publicKey,
      driverAddress: conductor.publicKey,
    });
    const contractId = created.data.contractId;
    expect(contractId).toMatch(/^C[A-Z2-7]{55}$/);
    expect(await txExists(created.txHash)).toBe(true);
    console.log(`escrow ${contractId} (deploy ${created.txHash})`);

    const funded = await services.escrow.fund(contractId);
    expect(await txExists(funded.txHash)).toBe(true);
    await escrowOnChain(contractId, (e) => Number(e.balance) >= AMOUNT - 1e-7);
    expect(await usdc(pasajero.publicKey)).toBeCloseTo(passengerBefore - AMOUNT, 6);

    const done = await services.escrow.markCompleted(contractId);
    expect(await txExists(done.txHash)).toBe(true);
    const approved = await services.escrow.approve(contractId);
    expect(await txExists(approved.txHash)).toBe(true);
    const released = await services.escrow.release(contractId);
    expect(await txExists(released.txHash)).toBe(true);
    expect(released.data.status).toBe("liberado");

    const onChain = await escrowOnChain(contractId, (e) => (e.flags as { released?: boolean })?.released === true);
    expect((onChain.flags as { released?: boolean }).released).toBe(true);

    // El conductor recibe el total menos la comisión de la plataforma y el 0,3% de Trustless Work.
    const fee = released.data.platformFee;
    const expectedToDriver = AMOUNT - fee - AMOUNT * TW_PROTOCOL_FEE;
    expect(await usdc(conductor.publicKey)).toBeCloseTo(driverBefore + expectedToDriver, 5);
    console.log(`liberado: conductor +${expectedToDriver.toFixed(7)} USDC (tx ${released.txHash})`);
  });

  it("disputa resuelta por la plataforma: el reparto suma el total y cada parte recibe su neto", async (ctx) => {
    if (skipReason) ctx.skip(skipReason);
    const rt = runtime!;
    const escrow = new StellarEscrowService(async () => rt);
    const disputes = new StellarDisputeService(async () => rt);
    const { pasajero, conductor } = wallets!;

    const booking = newBooking();
    const created = await escrow.create({
      booking,
      passengerAddress: pasajero.publicKey,
      driverAddress: conductor.publicKey,
    });
    const contractId = created.data.contractId;
    await escrow.fund(contractId);
    await escrowOnChain(contractId, (e) => Number(e.balance) >= AMOUNT - 1e-7);

    const passengerBefore = await usdc(pasajero.publicKey);
    const driverBefore = await usdc(conductor.publicKey);

    const opened = await disputes.open({
      escrowId: contractId,
      openedBy: pasajero.publicKey,
      reason: "ruta_distinta",
      description: "Prueba e2e en testnet",
      evidenceUrls: [],
    });
    expect(await txExists(opened.txHash)).toBe(true);

    // 50/50 del total del escrow (DistributionsMustEqualEscrowBalance), firma la plataforma.
    const half = Math.round((AMOUNT / 2) * 100) / 100;
    const resolved = await disputes.resolve({
      disputeId: opened.data.id,
      passengerAmount: half,
      driverAmount: Math.round((AMOUNT - half) * 100) / 100,
      note: "Reparto 50/50 de prueba e2e",
    });
    expect(await txExists(resolved.txHash)).toBe(true);
    const onChain = await escrowOnChain(contractId, (e) => (e.flags as { resolved?: boolean })?.resolved === true);
    expect((onChain.flags as { resolved?: boolean }).resolved).toBe(true);

    const { passengerAmount, driverAmount } = resolved.data.resolution!;
    expect(await usdc(pasajero.publicKey)).toBeCloseTo(passengerBefore + passengerAmount, 5);
    expect(await usdc(conductor.publicKey)).toBeCloseTo(driverBefore + driverAmount, 5);
    console.log(`disputa resuelta: pasajero +${passengerAmount}, conductor +${driverAmount} (tx ${resolved.txHash})`);
  });

  it("recarga con Cosmos Pay: link de pago real en USDC de testnet, pagado on-chain", async (ctx) => {
    if (skipReason) ctx.skip(skipReason);
    const rt = runtime!;
    if (rt.config.mode.cosmosPay !== "testnet") ctx.skip("el deploy no tiene COSMOS_PAY_API_KEY");
    const { pasajero, conductor } = wallets!;
    // Paga el conductor con lo que cobró en los tests anteriores.
    const TOP_UP = 0.5;
    if ((await usdc(conductor.publicKey)) < TOP_UP) ctx.skip("el conductor no tiene USDC para pagar la recarga");

    const cosmos = new HttpCosmosPayProvider("testnet", BASE);
    const intent = await cosmos.createPaymentIntent({
      amount: String(TOP_UP),
      memo: "Recarga CityPooling e2e",
      destination: pasajero.publicKey,
    });
    expect(intent.isMock).toBe(false);
    expect(intent.id).toBeTruthy();
    console.log(`intent ${intent.id} · ${intent.status} · ${intent.uri}`);

    // El URI SEP-7 tiene que pedir USDC del emisor de testnet (no XLM) al destino correcto.
    const sep7 = new URL(intent.uri!.replace(/^web\+stellar:/, "https://sep7/"));
    expect(sep7.pathname).toBe("/pay");
    expect(sep7.searchParams.get("destination")).toBe(pasajero.publicKey);
    expect(Number(sep7.searchParams.get("amount"))).toBe(TOP_UP);
    expect(sep7.searchParams.get("asset_code")).toBe("USDC");
    expect(sep7.searchParams.get("asset_issuer")).toBe(rt.config.usdc.issuer);

    // El conductor paga el link: pago en USDC con el memo que pide el URI.
    const passengerBefore = await usdc(pasajero.publicKey);
    const horizon = new Horizon.Server(HORIZON);
    const source = await horizon.loadAccount(conductor.publicKey);
    const memoValue = sep7.searchParams.get("memo");
    const memoType = (sep7.searchParams.get("memo_type") ?? "MEMO_TEXT").toUpperCase();
    const memo = !memoValue
      ? Memo.none()
      : memoType.includes("ID")
        ? Memo.id(memoValue)
        : memoType.includes("HASH")
          ? Memo.hash(Buffer.from(memoValue, "base64").toString("hex"))
          : Memo.text(memoValue);
    const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: rt.config.networkPassphrase, memo })
      .addOperation(
        Operation.payment({
          destination: pasajero.publicKey,
          asset: new Asset("USDC", rt.config.usdc.issuer),
          amount: String(TOP_UP),
        }),
      )
      .setTimeout(120)
      .build();
    tx.sign(Keypair.fromSecret(conductor.secret));
    const sent = await horizon.submitTransaction(tx);
    expect(await txExists(sent.hash)).toBe(true);
    expect(await usdc(pasajero.publicKey)).toBeCloseTo(passengerBefore + TOP_UP, 6);

    // Cosmos detecta el pago (lo reporta; el observer puede tardar).
    let status = intent.status;
    for (let i = 0; i < 12 && status !== "SUCCEEDED"; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      status = (await cosmos.getPaymentIntent(intent.id)).status;
    }
    console.log(`recarga pagada (tx ${sent.hash}); estado en Cosmos Pay: ${status}`);
  });
});
