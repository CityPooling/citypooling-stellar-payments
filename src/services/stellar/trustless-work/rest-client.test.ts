import { afterEach, describe, expect, it } from "vitest";
import { RestTrustlessWorkClient, twErrorMessage } from "./rest-client";

const original = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = original;
});

describe("RestTrustlessWorkClient", () => {
  it("consulta el escrow con contractIds[] y validateOnChain (como el SDK oficial)", async () => {
    let url = "";
    let headers: Record<string, string> = {};
    globalThis.fetch = (async (u: RequestInfo | URL, init?: RequestInit) => {
      url = String(u);
      headers = init?.headers as Record<string, string>;
      return new Response(JSON.stringify([{ contractId: "C1", balance: 1.1 }]), { status: 200 });
    }) as typeof fetch;

    const escrow = await new RestTrustlessWorkClient("https://dev.api.trustlesswork.com", "k").getEscrowByContractId("C1");

    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/helper/get-escrow-by-contract-ids");
    expect(parsed.searchParams.get("contractIds[]")).toBe("C1");
    expect(parsed.searchParams.get("validateOnChain")).toBe("true");
    expect(headers["x-api-key"]).toBe("k");
    expect(escrow).toMatchObject({ contractId: "C1" });
  });

  it("traduce los errores de la API", () => {
    expect(twErrorMessage(401, {})).toMatch(/API key/);
    expect(twErrorMessage(429, {})).toMatch(/50 por minuto/);
    expect(twErrorMessage(400, { message: ["a", "b"] })).toBe("a · b");
  });
});
