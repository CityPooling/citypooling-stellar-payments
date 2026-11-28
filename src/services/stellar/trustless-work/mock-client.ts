/**
 * Implementación MOCK en memoria de la API de escrow single-release de Trustless
 * Work. Se usa automáticamente cuando falta TRUSTLESS_WORK_API_KEY.
 *
 * Imita el flujo real de dos fases (preparar XDR sin firmar -> firmar -> enviar)
 * para que el resto del código sea idéntico: cada "escritura" devuelve un XDR
 * centinela `MOCK:` que codifica la operación; al enviarlo se aplica la
 * transición de estado en memoria. Nada de esto toca la red.
 *
 * Es seguro en el navegador (no usa Buffer): base64 vía btoa/atob.
 */

import type {
  ApproveMilestonePayload,
  ChangeMilestoneStatusPayload,
  EscrowRequestResponse,
  Flags,
  FundEscrowPayload,
  GetEscrowsFromIndexerResponse,
  InitializeSingleReleaseEscrowPayload,
  InitializeSingleReleaseEscrowResponse,
  Roles,
  SendTransactionResponse,
  SingleReleaseEscrow,
  SingleReleaseMilestone,
  SingleReleaseReleaseFundsPayload,
  SingleReleaseStartDisputePayload,
  Trustline,
} from "@trustless-work/escrow/types";
import type { ResolveDisputePayload, TrustlessWorkClient } from "./client";

export const MOCK_XDR_PREFIX = "MOCK:";
export const MOCK_SIGNED_PREFIX = "MOCK_SIGNED:";

type MockOp =
  | { kind: "deploy"; contractId: string; escrow: SingleReleaseEscrow }
  | { kind: "fund"; contractId: string; amount: number }
  | {
      kind: "complete";
      contractId: string;
      milestoneIndex: number;
      newStatus: string;
      evidence?: string;
    }
  | { kind: "approve"; contractId: string; milestoneIndex: number }
  | { kind: "release"; contractId: string }
  | { kind: "dispute"; contractId: string }
  | {
      kind: "resolve";
      contractId: string;
      distributions: { address: string; amount: number }[];
    };

function toBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function encodeOp(op: MockOp): string {
  return MOCK_XDR_PREFIX + toBase64(JSON.stringify(op));
}

function decodeOp(xdr: string): MockOp {
  const cleaned = xdr.replace(new RegExp(`^${MOCK_SIGNED_PREFIX}`), "");
  if (!cleaned.startsWith(MOCK_XDR_PREFIX)) {
    throw new Error("No es una transacción mock (falta el prefijo MOCK:)");
  }
  return JSON.parse(fromBase64(cleaned.slice(MOCK_XDR_PREFIX.length))) as MockOp;
}

/** Id de contrato mock determinístico y con pinta de contrato Stellar (CMOCK...). */
function mockContractId(seed: string, counter: number): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let hash = 2166136261 >>> 0;
  const input = `${seed}:${counter}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  let body = "";
  let h = hash;
  for (let i = 0; i < 51; i++) {
    body += alphabet[h % 32];
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
  }
  return "CMOCK" + body;
}

interface StoredEscrow {
  escrow: SingleReleaseEscrow;
  createdAt: number;
  updatedAt: number;
}

export class MockTrustlessWorkClient implements TrustlessWorkClient {
  private readonly store = new Map<string, StoredEscrow>();
  private counter = 0;
  private txCounter = 0;

  async deploySingleRelease(
    payload: InitializeSingleReleaseEscrowPayload,
  ): Promise<InitializeSingleReleaseEscrowResponse> {
    const contractId = mockContractId(payload.engagementId, ++this.counter);
    const escrow: SingleReleaseEscrow = {
      signer: payload.signer,
      contractId,
      engagementId: payload.engagementId,
      title: payload.title,
      roles: payload.roles as Roles,
      description: payload.description,
      amount: payload.amount,
      platformFee: payload.platformFee,
      balance: 0,
      milestones: payload.milestones.map((m) => ({
        description: m.description,
        status: "pending",
        approved: false,
      })) as SingleReleaseMilestone[],
      flags: { disputed: false, released: false, resolved: false, approved: false },
      trustline: payload.trustline as Trustline,
    };
    // No se guarda hasta enviarlo (imita el deploy on-chain).
    return {
      status: "SUCCESS",
      message: "Escrow mock preparado para desplegar",
      unsignedTransaction: encodeOp({ kind: "deploy", contractId, escrow }),
      contractId,
      escrow,
    };
  }

  async fundEscrow(payload: FundEscrowPayload): Promise<EscrowRequestResponse> {
    return {
      status: "SUCCESS",
      unsignedTransaction: encodeOp({
        kind: "fund",
        contractId: payload.contractId,
        amount: payload.amount,
      }),
    };
  }

  async changeMilestoneStatus(
    payload: ChangeMilestoneStatusPayload,
  ): Promise<EscrowRequestResponse> {
    return {
      status: "SUCCESS",
      unsignedTransaction: encodeOp({
        kind: "complete",
        contractId: payload.contractId,
        milestoneIndex: Number(payload.milestoneIndex),
        newStatus: payload.newStatus,
        evidence: payload.newEvidence,
      }),
    };
  }

  async approveMilestone(
    payload: ApproveMilestonePayload,
  ): Promise<EscrowRequestResponse> {
    return {
      status: "SUCCESS",
      unsignedTransaction: encodeOp({
        kind: "approve",
        contractId: payload.contractId,
        milestoneIndex: Number(payload.milestoneIndex),
      }),
    };
  }

  async releaseFunds(
    payload: SingleReleaseReleaseFundsPayload,
  ): Promise<EscrowRequestResponse> {
    return {
      status: "SUCCESS",
      unsignedTransaction: encodeOp({ kind: "release", contractId: payload.contractId }),
    };
  }

  async startDispute(
    payload: SingleReleaseStartDisputePayload,
  ): Promise<EscrowRequestResponse> {
    return {
      status: "SUCCESS",
      unsignedTransaction: encodeOp({ kind: "dispute", contractId: payload.contractId }),
    };
  }

  async resolveDispute(payload: ResolveDisputePayload): Promise<EscrowRequestResponse> {
    return {
      status: "SUCCESS",
      unsignedTransaction: encodeOp({
        kind: "resolve",
        contractId: payload.contractId,
        distributions: payload.distributions.map((d) => ({
          address: d.address,
          amount: Number(d.amount),
        })),
      }),
    };
  }

  async sendTransaction(
    signedXdr: string,
  ): Promise<SendTransactionResponse & { contractId?: string }> {
    const op = decodeOp(signedXdr);
    const note = `mocktx_${++this.txCounter}`;

    switch (op.kind) {
      case "deploy": {
        this.store.set(op.contractId, {
          escrow: op.escrow,
          createdAt: this.txCounter,
          updatedAt: this.txCounter,
        });
        return { status: "SUCCESS", message: `Escrow mock desplegado (${note})`, contractId: op.contractId };
      }
      case "fund": {
        const e = this.require(op.contractId);
        e.escrow.balance = (e.escrow.balance ?? 0) + op.amount;
        return this.ok(op.contractId, `Escrow mock fondeado (${note})`);
      }
      case "complete": {
        const e = this.require(op.contractId);
        const m = e.escrow.milestones[op.milestoneIndex];
        if (!m) throw new Error(`Hito ${op.milestoneIndex} inexistente`);
        m.status = op.newStatus;
        m.evidence = op.evidence;
        return this.ok(op.contractId, `Hito mock actualizado (${note})`);
      }
      case "approve": {
        const e = this.require(op.contractId);
        const m = e.escrow.milestones[op.milestoneIndex];
        if (!m) throw new Error(`Hito ${op.milestoneIndex} inexistente`);
        m.approved = true;
        (e.escrow.flags as Flags).approved = true;
        return this.ok(op.contractId, `Hito mock aprobado (${note})`);
      }
      case "release": {
        const e = this.require(op.contractId);
        const flags = e.escrow.flags as Flags;
        if (flags.disputed && !flags.resolved) throw new Error("No se puede liberar: el escrow está en disputa");
        if (!e.escrow.milestones.every((m) => m.approved)) {
          throw new Error("No se puede liberar: no todos los hitos están aprobados");
        }
        flags.released = true;
        e.escrow.balance = 0;
        return this.ok(op.contractId, `Fondos mock liberados (${note})`);
      }
      case "dispute": {
        const e = this.require(op.contractId);
        (e.escrow.flags as Flags).disputed = true;
        return this.ok(op.contractId, `Disputa mock abierta (${note})`);
      }
      case "resolve": {
        const e = this.require(op.contractId);
        const flags = e.escrow.flags as Flags;
        if (!flags.disputed) throw new Error("No se puede resolver: el escrow no está en disputa");
        flags.resolved = true;
        e.escrow.balance = 0;
        return this.ok(op.contractId, `Disputa mock resuelta (${note})`);
      }
      default: {
        const _exhaustive: never = op;
        throw new Error(`Operación mock desconocida ${JSON.stringify(_exhaustive)}`);
      }
    }
  }

  async getEscrowByContractId(
    contractId: string,
  ): Promise<GetEscrowsFromIndexerResponse> {
    const e = this.require(contractId);
    const s = e.escrow;
    return {
      signer: s.signer,
      contractId: s.contractId,
      engagementId: s.engagementId,
      title: s.title,
      roles: s.roles,
      description: s.description,
      amount: s.amount,
      platformFee: s.platformFee,
      balance: s.balance,
      milestones: s.milestones,
      flags: s.flags,
      trustline: s.trustline,
      isActive: true,
      user: s.signer,
      createdAt: { _seconds: e.createdAt, _nanoseconds: 0 },
      updatedAt: { _seconds: e.updatedAt, _nanoseconds: 0 },
      type: "single-release",
    };
  }

  private require(contractId: string): StoredEscrow {
    const e = this.store.get(contractId);
    if (!e) throw new Error(`Escrow mock ${contractId} inexistente`);
    return e;
  }

  private ok(
    contractId: string,
    message: string,
  ): SendTransactionResponse & { contractId?: string } {
    const e = this.store.get(contractId);
    if (e) e.updatedAt = this.txCounter;
    return { status: "SUCCESS", message, contractId };
  }
}
