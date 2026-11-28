/**
 * Arma de payloads de Trustless Work: verifica que, en modo testnet, los
 * servicios Stellar construyen exactamente los payloads que espera la API
 * (mapeo de roles, índice de hito como string, platformFee en porcentaje,
 * trustline, distribuciones de la resolución).
 */

import { beforeEach, describe, expect, it } from "vitest";
import type {
  ApproveMilestonePayload,
  ChangeMilestoneStatusPayload,
  EscrowRequestResponse,
  FundEscrowPayload,
  GetEscrowsFromIndexerResponse,
  InitializeSingleReleaseEscrowPayload,
  InitializeSingleReleaseEscrowResponse,
  SendTransactionResponse,
  SingleReleaseReleaseFundsPayload,
  SingleReleaseStartDisputePayload,
} from "@trustless-work/escrow/types";
import type { Booking } from "@/domain/types";
import { PLATFORM_ADDRESS, USER_IDS } from "@/mocks/fixtures";
import { useDemoStore } from "@/store/demo-store";
import { StellarDisputeService } from "./dispute-service";
import { StellarEscrowService } from "./escrow-service";
import type { StellarRuntime } from "./runtime";
import { AnyXdrWallet, connectAllWallets, makeRuntime, stubHorizonWithUsdc, USDC_ISSUER } from "./test-support";
import type { ResolveDisputePayload, TrustlessWorkClient } from "./trustless-work/client";

const DISPUTE = "GDISPUTEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

const state = () => useDemoStore.getState();
const userById = (id: string) => state().users.find((u) => u.id === id)!;
const passenger = () => userById(USER_IDS.pasajera);
const driver = () => userById(USER_IDS.conductor);

/** Cliente que registra los payloads para después revisarlos. */
class RecordingClient implements TrustlessWorkClient {
  deployPayload?: InitializeSingleReleaseEscrowPayload;
  fundPayload?: FundEscrowPayload;
  changePayload?: ChangeMilestoneStatusPayload;
  approvePayload?: ApproveMilestonePayload;
  releasePayload?: SingleReleaseReleaseFundsPayload;
  disputePayload?: SingleReleaseStartDisputePayload;
  resolvePayload?: ResolveDisputePayload;

  async deploySingleRelease(
    payload: InitializeSingleReleaseEscrowPayload,
  ): Promise<InitializeSingleReleaseEscrowResponse> {
    this.deployPayload = payload;
    return {
      status: "SUCCESS",
      message: "ok",
      unsignedTransaction: "U_DEPLOY",
      contractId: "C1",
      escrow: {
        signer: payload.signer,
        contractId: "C1",
        engagementId: payload.engagementId,
        title: payload.title,
        roles: payload.roles,
        description: payload.description,
        amount: payload.amount,
        platformFee: payload.platformFee,
        balance: 0,
        milestones: payload.milestones.map((m) => ({ description: m.description })),
        trustline: payload.trustline,
      },
    };
  }
  async fundEscrow(payload: FundEscrowPayload): Promise<EscrowRequestResponse> {
    this.fundPayload = payload;
    return { status: "SUCCESS", unsignedTransaction: "U_FUND" };
  }
  async changeMilestoneStatus(
    payload: ChangeMilestoneStatusPayload,
  ): Promise<EscrowRequestResponse> {
    this.changePayload = payload;
    return { status: "SUCCESS", unsignedTransaction: "U_CHANGE" };
  }
  async approveMilestone(payload: ApproveMilestonePayload): Promise<EscrowRequestResponse> {
    this.approvePayload = payload;
    return { status: "SUCCESS", unsignedTransaction: "U_APPROVE" };
  }
  async releaseFunds(
    payload: SingleReleaseReleaseFundsPayload,
  ): Promise<EscrowRequestResponse> {
    this.releasePayload = payload;
    return { status: "SUCCESS", unsignedTransaction: "U_RELEASE" };
  }
  async startDispute(
    payload: SingleReleaseStartDisputePayload,
  ): Promise<EscrowRequestResponse> {
    this.disputePayload = payload;
    return { status: "SUCCESS", unsignedTransaction: "U_DISPUTE" };
  }
  async resolveDispute(payload: ResolveDisputePayload): Promise<EscrowRequestResponse> {
    this.resolvePayload = payload;
    return { status: "SUCCESS", unsignedTransaction: "U_RESOLVE" };
  }
  async sendTransaction(): Promise<SendTransactionResponse & { contractId?: string }> {
    return { status: "SUCCESS", message: "ok", contractId: "C1" };
  }
  async getEscrowByContractId(): Promise<GetEscrowsFromIndexerResponse> {
    throw new Error("no usado en los tests de payload");
  }
}

function setup() {
  const client = new RecordingClient();
  const rt: StellarRuntime = makeRuntime({
    twMode: "testnet",
    tw: client,
    wallet: new AnyXdrWallet(),
    platformAddress: PLATFORM_ADDRESS,
    disputeResolverAddress: DISPUTE,
  });
  const resolver = async () => rt;
  return {
    client,
    escrow: new StellarEscrowService(resolver),
    disputes: new StellarDisputeService(resolver),
  };
}

function newBooking(): Booking {
  const trip = state().trips.find((t) => t.id === "t_manana_martin")!;
  const booking: Booking = {
    id: "b_payload",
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
  };
  state().addBooking(booking);
  return booking;
}

async function create(escrow: StellarEscrowService) {
  const booking = newBooking();
  const { data } = await escrow.create({
    booking,
    passengerAddress: passenger().stellarAddress,
    driverAddress: driver().stellarAddress,
  });
  return data;
}

beforeEach(() => {
  state().reset();
  connectAllWallets();
  return stubHorizonWithUsdc();
});

describe("armado de payloads de Trustless Work", () => {
  it("arma el deploy single-release con roles, trustline y fee en porcentaje", async () => {
    const { client, escrow } = setup();
    const created = await create(escrow);
    expect(created.contractId).toBe("C1");

    const p = client.deployPayload!;
    expect(p.signer).toBe(passenger().stellarAddress);
    expect(p.engagementId).toBe("b_payload");
    expect(p.amount).toBe(1.65);
    // platformFee en PORCENTAJE con 2 decimales (el contrato guarda puntos básicos): 0.15 / 1.65 * 100
    expect(p.platformFee).toBe(9.09);
    expect(p.roles.approver).toBe(passenger().stellarAddress);
    expect(p.roles.serviceProvider).toBe(driver().stellarAddress);
    expect(p.roles.receiver).toBe(driver().stellarAddress);
    expect(p.roles.releaseSigner).toBe(passenger().stellarAddress);
    expect(p.roles.disputeResolver).toBe(DISPUTE);
    expect(p.roles.platformAddress).toBe(PLATFORM_ADDRESS);
    expect(p.trustline.symbol).toBe("USDC");
    expect(p.trustline.address).toBe(USDC_ISSUER);
    expect(p.milestones).toHaveLength(1);
    expect(typeof p.milestones[0].description).toBe("string");
  });

  it("arma fund, change-milestone, approve y release con los firmantes correctos", async () => {
    const { client, escrow } = setup();
    const created = await create(escrow);

    await escrow.fund(created.id);
    expect(client.fundPayload).toEqual({
      contractId: "C1",
      signer: passenger().stellarAddress,
      amount: 1.65,
    });

    await escrow.markCompleted(created.id);
    const c = client.changePayload!;
    expect(c.contractId).toBe("C1");
    expect(c.milestoneIndex).toBe("0");
    expect(typeof c.milestoneIndex).toBe("string");
    expect(c.newStatus).toBe("Completed");
    // newEvidence es obligatorio en el Swagger aunque el SDK lo tipe opcional.
    expect(c.newEvidence).toEqual(expect.any(String));
    expect(c.newEvidence).not.toBe("");
    expect(c.serviceProvider).toBe(driver().stellarAddress);

    await escrow.approve(created.id);
    expect(client.approvePayload).toEqual({
      contractId: "C1",
      milestoneIndex: "0",
      approver: passenger().stellarAddress,
    });

    await escrow.release(created.id);
    expect(client.releasePayload).toEqual({
      contractId: "C1",
      releaseSigner: passenger().stellarAddress,
    });
  });

  it("arma dispute y resolve con las distribuciones al pasajero y al conductor", async () => {
    const { client, escrow, disputes } = setup();
    const created = await create(escrow);
    await escrow.fund(created.id);

    const { data: dispute } = await disputes.open({
      escrowId: created.id,
      openedBy: passenger().stellarAddress,
      reason: "ruta_distinta",
      description: "",
      evidenceUrls: [],
    });
    expect(client.disputePayload).toEqual({
      contractId: "C1",
      signer: passenger().stellarAddress,
    });

    // Las distribuciones suman el total del escrow (DistributionsMustEqualEscrowBalance).
    await disputes.resolve({
      disputeId: dispute.id,
      passengerAmount: 1.1,
      driverAmount: 0.55,
      note: "",
    });
    expect(client.resolvePayload).toEqual({
      contractId: "C1",
      disputeResolver: DISPUTE,
      distributions: [
        { address: passenger().stellarAddress, amount: 1.1 },
        { address: driver().stellarAddress, amount: 0.55 },
      ],
    });
  });
});
