/**
 * POST /api/stellar/tw
 * Proxy del lado del servidor hacia Trustless Work. El navegador manda
 * { method, args } y acá se usa el cliente real (con x-api-key del env) o el mock.
 * Así la API key nunca llega al browser. `method` está restringido a una allowlist.
 */

import type {
  ApproveMilestonePayload,
  ChangeMilestoneStatusPayload,
  FundEscrowPayload,
  InitializeSingleReleaseEscrowPayload,
  SingleReleaseReleaseFundsPayload,
  SingleReleaseStartDisputePayload,
} from "@trustless-work/escrow/types";
import { getServerConfig } from "@/services/stellar/config";
import {
  TW_METHODS,
  type ResolveDisputePayload,
  type TwMethod,
} from "@/services/stellar/trustless-work/client";
import { getTrustlessWorkClient } from "@/services/stellar/trustless-work/factory";
import { fail, handle, ok } from "../_lib/http";

export const dynamic = "force-dynamic";

interface Body {
  method: TwMethod;
  args: unknown;
}

export async function POST(req: Request) {
  return handle(async () => {
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body || !TW_METHODS.includes(body.method)) {
      return fail(`Método de Trustless Work inválido: ${body?.method}`, 400);
    }
    const client = getTrustlessWorkClient(getServerConfig());
    const { method, args } = body;

    switch (method) {
      case "deploySingleRelease":
        return ok(await client.deploySingleRelease(args as InitializeSingleReleaseEscrowPayload));
      case "fundEscrow":
        return ok(await client.fundEscrow(args as FundEscrowPayload));
      case "changeMilestoneStatus":
        return ok(await client.changeMilestoneStatus(args as ChangeMilestoneStatusPayload));
      case "approveMilestone":
        return ok(await client.approveMilestone(args as ApproveMilestonePayload));
      case "releaseFunds":
        return ok(await client.releaseFunds(args as SingleReleaseReleaseFundsPayload));
      case "startDispute":
        return ok(await client.startDispute(args as SingleReleaseStartDisputePayload));
      case "resolveDispute":
        return ok(await client.resolveDispute(args as ResolveDisputePayload));
      case "sendTransaction":
        return ok(await client.sendTransaction(args as string));
      case "getEscrowByContractId":
        return ok(await client.getEscrowByContractId(args as string));
      default: {
        const _exhaustive: never = method;
        return fail(`Método no soportado: ${_exhaustive}`, 400);
      }
    }
  });
}
