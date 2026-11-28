#!/usr/bin/env node
/**
 * Chequeo live de la demo desplegada contra Stellar testnet.
 *
 *   npm run smoke:live                       # usa https://citypooling-stellar.vercel.app
 *   npm run smoke:live -- https://otra-url   # o la URL que le pases
 *
 * Verifica, sin firmar ni mover fondos:
 *   1. Que la app responde (páginas principales y GET /api/stellar/config).
 *   2. Que la config pública es testnet y tiene la cuenta de la plataforma.
 *   3. Que las cuentas de prueba (docs/testnet-accounts.json) existen en testnet,
 *      tienen XLM y la trustline de USDC del emisor de testnet.
 *   4. Que, si falta una key en el servidor, Trustless Work y Cosmos Pay
 *      responden un error claro (no simulan): live sin mock silencioso.
 *
 * Sale con código 1 si algo falla. Los "pendiente" no cuentan como falla: son
 * cosas que dependen de configuración que todavía no está (keys).
 */

import { readFileSync } from "node:fs";

const BASE = (process.argv[2] ?? "https://citypooling-stellar.vercel.app").replace(/\/$/, "");
const HORIZON = "https://horizon-testnet.stellar.org";
const accounts = JSON.parse(readFileSync(new URL("../docs/testnet-accounts.json", import.meta.url), "utf8"));

const results = [];
const ok = (name, detail = "") => results.push({ status: "OK", name, detail });
const fail = (name, detail = "") => results.push({ status: "FALLA", name, detail });
const pending = (name, detail = "") => results.push({ status: "PENDIENTE", name, detail });

async function check(name, fn) {
  try {
    await fn();
  } catch (err) {
    fail(name, err instanceof Error ? err.message : String(err));
  }
}

// 1. Páginas
for (const path of ["/", "/buscar", "/saldo", "/saldo/cargar", "/viajes", "/admin/disputas", "/dev/servicios"]) {
  await check(`GET ${path}`, async () => {
    const res = await fetch(BASE + path, { redirect: "follow" });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    ok(`GET ${path}`, "200");
  });
}

// 2. Config pública
let config;
await check("config pública", async () => {
  const res = await fetch(`${BASE}/api/stellar/config`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  config = await res.json();
  if (config.network !== "testnet") throw new Error(`red ${config.network}`);
  if (config.usdc?.issuer !== accounts.usdc.issuer) throw new Error("emisor de USDC distinto al de testnet");
  ok("config pública", `red ${config.network}, USDC ${config.usdc.code}`);
  if (config.platformAddress === accounts.accounts.plataforma) {
    ok("PLATFORM_ADDRESS", `cuenta de prueba plataforma (${short(config.platformAddress)})`);
  } else if (config.platformAddress) {
    ok("PLATFORM_ADDRESS", `configurada (${short(config.platformAddress)}), distinta de la de prueba`);
  } else {
    fail("PLATFORM_ADDRESS", "no configurada en el servidor");
  }
});

// 3. Cuentas de prueba en testnet
for (const [role, address] of Object.entries(accounts.accounts)) {
  await check(`cuenta ${role}`, async () => {
    const res = await fetch(`${HORIZON}/accounts/${address}`);
    if (res.status === 404) throw new Error("no existe en testnet (fondearla con Friendbot)");
    if (!res.ok) throw new Error(`Horizon HTTP ${res.status}`);
    const data = await res.json();
    const xlm = Number(data.balances.find((b) => b.asset_type === "native")?.balance ?? 0);
    const usdc = data.balances.find((b) => b.asset_code === accounts.usdc.code && b.asset_issuer === accounts.usdc.issuer);
    if (xlm <= 0) throw new Error("sin XLM");
    if (!usdc) throw new Error("sin trustline de USDC");
    ok(`cuenta ${role}`, `${short(address)} · ${xlm.toFixed(2)} XLM · ${Number(usdc.balance).toFixed(2)} USDC`);
    if (role === "pasajero" && Number(usdc.balance) <= 0) {
      pending("USDC del pasajero", "0 USDC: cargar en faucet.circle.com (Stellar testnet) para poder reservar");
    }
  });
}

// 4. Integraciones: live real o error claro (nunca simulación)
await check("Trustless Work", async () => {
  if (config?.mode?.trustlessWork === "testnet") {
    ok("Trustless Work", "key cargada en el servidor (testnet)");
    return;
  }
  const res = await fetch(`${BASE}/api/stellar/tw`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "getEscrowByContractId", args: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }),
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 503 && /TRUSTLESS_WORK_API_KEY/.test(body.error ?? "")) {
    ok("Trustless Work sin key: error claro", `503 "${body.error}"`);
    pending("Trustless Work", "falta TRUSTLESS_WORK_API_KEY en Vercel para operar escrows");
  } else {
    throw new Error(`sin key debería responder 503 con el nombre de la variable; respondió ${res.status} ${JSON.stringify(body)}`);
  }
});

await check("Cosmos Pay", async () => {
  if (config?.mode?.cosmosPay === "testnet") {
    ok("Cosmos Pay", "key cargada en el servidor (testnet)");
    return;
  }
  const res = await fetch(`${BASE}/api/stellar/cosmos-pay`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: "getPaymentIntent", args: "pi_smoke" }),
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 503 && /COSMOS_PAY_API_KEY/.test(body.error ?? "")) {
    ok("Cosmos Pay sin key: error claro", `503 "${body.error}"`);
    pending("Cosmos Pay", "falta COSMOS_PAY_API_KEY (dv_…) en Vercel para las recargas");
  } else {
    throw new Error(`sin key debería responder 503 con el nombre de la variable; respondió ${res.status} ${JSON.stringify(body)}`);
  }
});

function short(a) {
  return `${a.slice(0, 4)}…${a.slice(-4)}`;
}

console.log(`\nChequeo live de ${BASE}\n`);
for (const r of results) console.log(`${r.status.padEnd(9)} ${r.name}${r.detail ? `  ${r.detail}` : ""}`);
const failed = results.filter((r) => r.status === "FALLA").length;
console.log(`\n${results.filter((r) => r.status === "OK").length} OK · ${failed} fallas · ${results.filter((r) => r.status === "PENDIENTE").length} pendientes`);
process.exit(failed ? 1 : 0);
