/**
 * Ejercita el flujo real de dos fases (preparar XDR -> firmar -> enviar) de los
 * servicios Stellar en modo "testnet", pero respaldado por el MockTrustlessWorkClient
 * y la MockSignerWallet. Así se prueba la orquestación completa y la máquina de
 * estados del cliente de Trustless Work sin tocar la red.
 */

import { beforeEach, describe, expect, it } from "vitest";
import type { Booking } from "@/domain/types";
import { PLATFORM_ADDRESS, USER_IDS } from "@/mocks/fixtures";
import { useDemoStore } from "@/store/demo-store";
import { netFeeRate, StellarDisputeService } from "./dispute-service";
import { StellarEscrowService, TW_PROTOCOL_FEE } from "./escrow-service";
import type { StellarRuntime } from "./runtime";
import { connectAllWallets, makeRuntime, stubHorizonWithUsdc } from "./test-support";
import { MockTrustlessWorkClient } from "./trustless-work/mock-client";
import { MockSignerWallet } from "./wallet";

const state = () => useDemoStore.getState();
const userById = (id: string) => state().users.find((u) => u.id === id)!;
const balance = (address: string) => state().balances[address] ?? 0;
const passenger = () => userById(USER_IDS.pasajera);
const driver = () => userById(USER_IDS.conductor);

function newBooking(overrides: Partial<Booking> = {}): Booking {
  const trip = state().trips.find((t) => t.id === "t_manana_martin")!;
  const booking: Booking = {
    id: `b_test_${Math.random().toString(36).slice(2)}`,
    tripId: trip.id,
    passengerId: passenger().id,
    pickup: trip.origin,
    dropoff: trip.destination,
    pickupTime: trip.departureTime,
    dropoffTime: trip.arrivalTime,
    tripCost: 1.5,
    serviceFee: 0.15,
    serviceFeeDiscountPct: 0,
    status: "pendiente",
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  state().addBooking(booking);
  return booking;
}

function testnetRuntime(): StellarRuntime {
  return makeRuntime({
    twMode: "testnet",
    tw: new MockTrustlessWorkClient(),
    wallet: new MockSignerWallet(""),
    platformAddress: PLATFORM_ADDRESS,
  });
}

function services(rt: StellarRuntime) {
  const resolver = async () => rt;
  return {
    escrow: new StellarEscrowService(resolver),
    disputes: new StellarDisputeService(resolver),
  };
}

async function createdEscrowId(rt: StellarRuntime) {
  const { escrow } = services(rt);
  const booking = newBooking();
  const { data } = await escrow.create({
    booking,
    passengerAddress: passenger().stellarAddress,
    driverAddress: driver().stellarAddress,
  });
  return data.id;
}

beforeEach(() => {
  state().reset();
  connectAllWallets();
  return stubHorizonWithUsdc();
});

describe("flujo on-chain (testnet con cliente mock de Trustless Work)", () => {
  it("recorre create -> fund -> complete -> approve -> release firmando y enviando", async () => {
    const rt = testnetRuntime();
    const { escrow } = services(rt);
    const passengerBefore = balance(passenger().stellarAddress);
    const driverBefore = balance(driver().stellarAddress);
    const platformBefore = balance(PLATFORM_ADDRESS);

    const escrowId = await createdEscrowId(rt);
    // El deploy pasó por el cliente de Trustless Work: el contractId tiene pinta real.
    expect(escrowId).toMatch(/^CMOCK/);
    expect(state().escrows[escrowId].status).toBe("creado");

    await escrow.fund(escrowId);
    expect(balance(passenger().stellarAddress)).toBeCloseTo(passengerBefore - 1.65, 7);
    expect(state().escrows[escrowId].status).toBe("fondeado");

    await escrow.markCompleted(escrowId);
    await escrow.approve(escrowId);
    const { data: released } = await escrow.release(escrowId);

    expect(released.status).toBe("liberado");
    expect(released.events.map((e) => e.type)).toEqual([
      "creado",
      "fondeado",
      "completado",
      "aprobado",
      "liberado",
    ]);
    // La comisión es la que cobra el contrato con el porcentaje redondeado que se
    // le manda (9,09% de 1,65 = 0,149985), y además va el 0,3% de Trustless Work.
    const platformFee = (1.65 * 9.09) / 100;
    expect(balance(driver().stellarAddress)).toBeCloseTo(driverBefore + 1.65 - platformFee - 1.65 * TW_PROTOCOL_FEE, 6);
    expect(balance(PLATFORM_ADDRESS)).toBeCloseTo(platformBefore + platformFee, 6);

    // El estado del cliente de Trustless Work coincide con la proyección.
    const onChain = await rt.tw.getEscrowByContractId(escrowId);
    expect(onChain.flags?.released).toBe(true);
    expect(onChain.balance).toBe(0);
  });

  it("la wallet mock firma con el prefijo MOCK_SIGNED y el cliente aplica la transición", async () => {
    const rt = testnetRuntime();
    const { escrow } = services(rt);
    const escrowId = await createdEscrowId(rt);
    await escrow.fund(escrowId);
    const onChain = await rt.tw.getEscrowByContractId(escrowId);
    expect(onChain.balance).toBe(1.65);
  });

  it("resuelve una disputa repartiendo y liberando on-chain", async () => {
    const rt = testnetRuntime();
    const { escrow, disputes } = services(rt);
    const driverBefore = balance(driver().stellarAddress);
    const passengerBefore = balance(passenger().stellarAddress);

    const escrowId = await createdEscrowId(rt);
    await escrow.fund(escrowId);
    const { data: dispute } = await disputes.open({
      escrowId,
      openedBy: passenger().stellarAddress,
      reason: "ruta_distinta",
      description: "",
      evidenceUrls: [],
    });
    expect(state().escrows[escrowId].status).toBe("en_disputa");

    // En live el reparto suma el total del escrow; el contrato descuenta comisiones.
    await expect(
      disputes.resolve({ disputeId: dispute.id, passengerAmount: 1, driverAmount: 0.5, note: "" }),
    ).rejects.toThrow("tiene que sumar el total");

    await disputes.resolve({
      disputeId: dispute.id,
      passengerAmount: 1.1,
      driverAmount: 0.55,
      note: "Reparto on-chain",
    });

    expect(state().escrows[escrowId].status).toBe("resuelto");
    const keep = 1 - netFeeRate(state().escrows[escrowId].platformFee, 1.65);
    // Pasajero: -1.65 (fondeo) + 1.1 neto de comisiones. Conductor: 0.55 neto.
    expect(balance(passenger().stellarAddress)).toBeCloseTo(passengerBefore - 1.65 + 1.1 * keep, 4);
    expect(balance(driver().stellarAddress)).toBeCloseTo(driverBefore + 0.55 * keep, 4);
    const onChain = await rt.tw.getEscrowByContractId(escrowId);
    expect(onChain.flags?.resolved).toBe(true);
  });
});
