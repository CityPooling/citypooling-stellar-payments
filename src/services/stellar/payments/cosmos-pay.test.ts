/**
 * Forma de las requests a Cosmos Pay, alineada con el SDK oficial
 * (@cosmosapp/pay_sdk 2.5: REST.buildHeaders y resolveIntentBody).
 */

import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_TESTNET_USDC_ISSUER, type ServerConfig } from "../config";
import { CosmosPayProvider, cosmosPayIntentBody } from "./cosmos-pay";

const DEST = "GDESTAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

function cfg(): ServerConfig {
  return {
    network: "testnet",
    networkPassphrase: "Test SDF Network ; September 2015",
    explorerBase: "https://stellar.expert/explorer/testnet",
    horizonUrl: "https://horizon-testnet.stellar.org",
    trustlessWork: { mode: "mock", apiUrl: "https://dev.api.trustlesswork.com" },
    cosmosPay: {
      mode: "testnet",
      apiKey: "dv_test",
      apiUrl: "https://api.cosmospay.lat/cosmos-api/v1",
      destination: DEST,
      checkoutUrl: "https://payments.cosmospay.lat",
    },
    platformFeePct: 0,
    usdc: { code: "USDC", issuer: DEFAULT_TESTNET_USDC_ISSUER },
  };
}

const original = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = original;
});

describe("Cosmos Pay", () => {
  it("cobra en USDC por código + emisor (un asset suelto quedaría en XLM)", () => {
    expect(
      cosmosPayIntentBody({ destination: DEST, amount: "10", usdc: { code: "USDC", issuer: DEFAULT_TESTNET_USDC_ISSUER }, msg: "Recarga" }),
    ).toEqual({
      chain: "stellar",
      destination: DEST,
      amount: "10",
      assetCode: "USDC",
      assetIssuer: DEFAULT_TESTNET_USDC_ISSUER,
      msg: "Recarga",
    });
  });

  it("manda la key como Bearer y como apikey, y usa el URI SEP-7 como link de pago", async () => {
    let seen: { url: string; headers: Record<string, string>; body: unknown } | undefined;
    globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
      seen = { url: String(url), headers: init?.headers as Record<string, string>, body: JSON.parse(String(init?.body)) };
      return new Response(
        JSON.stringify({ id: "pi_1", status: "PENDING", uri: "web+stellar:pay?destination=G...", qr: "data:image/png;base64,AA" }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const intent = await new CosmosPayProvider(cfg()).createPaymentIntent({ amount: "10", memo: "Recarga", destination: DEST });

    expect(seen!.url).toBe("https://api.cosmospay.lat/cosmos-api/v1/payment-intents/pay");
    expect(seen!.headers.Authorization).toBe("Bearer dv_test");
    expect(seen!.headers.apikey).toBe("dv_test");
    expect(seen!.body).toMatchObject({ assetCode: "USDC", assetIssuer: DEFAULT_TESTNET_USDC_ISSUER });
    expect(intent.checkoutUrl).toBe("web+stellar:pay?destination=G...");
  });
});
