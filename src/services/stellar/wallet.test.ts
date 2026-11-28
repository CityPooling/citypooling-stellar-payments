/**
 * Conexión y firma con Stellar Wallets Kit, usando un kit falso inyectado: no
 * carga el kit real (depende de extensiones del navegador).
 */

import { beforeEach, describe, expect, it } from "vitest";
import { USER_IDS } from "@/mocks/fixtures";
import { findUserByAddress, getWalletAddress, useDemoStore } from "@/store/demo-store";
import { assertRealParties } from "./escrow-service";
import { StellarWalletsKitSigner, toWalletError } from "./wallet";

const TESTNET = "Test SDF Network ; September 2015";
const PUBLIC = "Public Global Stellar Network ; September 2015";
const A = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const B = "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";

function fakeKit(opts: {
  modalAddress?: string;
  remembered?: string;
  inWallet?: string;
  passphrase?: string;
  modalError?: unknown;
  signError?: unknown;
}) {
  const calls = { sign: [] as { xdr: string; address?: string; networkPassphrase?: string }[] };
  let remembered = opts.remembered;
  const kit = {
    async authModal() {
      if (opts.modalError) throw opts.modalError;
      remembered = opts.modalAddress ?? A;
      return { address: remembered };
    },
    async getAddress() {
      if (!remembered) throw { code: -1, message: "No wallet has been connected" };
      return { address: remembered };
    },
    async fetchAddress() {
      remembered = opts.inWallet ?? remembered;
      return { address: remembered! };
    },
    async getNetwork() {
      return { network: "", networkPassphrase: opts.passphrase ?? TESTNET };
    },
    async signTransaction(xdr: string, o?: { address?: string; networkPassphrase?: string }) {
      if (opts.signError) throw opts.signError;
      calls.sign.push({ xdr, ...o });
      return { signedTxXdr: `signed:${xdr}` };
    },
    async disconnect() {
      remembered = undefined;
    },
  };
  return { kit, calls };
}

function signer(kit: ReturnType<typeof fakeKit>["kit"]) {
  return new StellarWalletsKitSigner(TESTNET, { loadKit: async () => kit });
}

describe("StellarWalletsKitSigner", () => {
  it("conecta y devuelve la cuenta elegida en el selector", async () => {
    const { kit } = fakeKit({ modalAddress: A });
    await expect(signer(kit).connect()).resolves.toEqual({ address: A });
  });

  it("rechaza la conexión si la wallet está en otra red", async () => {
    const { kit } = fakeKit({ modalAddress: A, passphrase: PUBLIC });
    await expect(signer(kit).connect()).rejects.toThrow(/Mainnet.*Testnet/);
  });

  it("traduce el rechazo plano del kit a un Error legible", async () => {
    const { kit } = fakeKit({ modalError: { code: -1, message: "The user closed the modal." } });
    await expect(signer(kit).connect()).rejects.toThrow("Cancelaste la operación en la wallet.");
  });

  it("firma con la cuenta esperada y la red de la app", async () => {
    const { kit, calls } = fakeKit({ remembered: A });
    await expect(signer(kit).signTransaction("XDR", { address: A })).resolves.toBe("signed:XDR");
    expect(calls.sign).toEqual([{ xdr: "XDR", address: A, networkPassphrase: TESTNET }]);
  });

  it("si el kit recuerda otra cuenta pero la wallet ya cambió a la correcta, firma", async () => {
    const { kit, calls } = fakeKit({ remembered: B, inWallet: A });
    await expect(signer(kit).signTransaction("XDR", { address: A })).resolves.toBe("signed:XDR");
    expect(calls.sign).toHaveLength(1);
  });

  it("no firma con una cuenta distinta a la que corresponde", async () => {
    const { kit, calls } = fakeKit({ remembered: B, inWallet: B });
    await expect(signer(kit).signTransaction("XDR", { address: A })).rejects.toThrow(/GAAA…AAAA.*GBBB…BBBB/);
    expect(calls.sign).toHaveLength(0);
  });

  it("toWalletError respeta los Error y nombra el rechazo del usuario", () => {
    expect(toWalletError(new Error("x")).message).toBe("x");
    expect(toWalletError({ code: -4, message: "User declined access" }).message).toBe(
      "Cancelaste la operación en la wallet.",
    );
    expect(toWalletError(undefined, "fallback").message).toBe("fallback");
  });
});

describe("dirección efectiva de cada usuario", () => {
  const state = () => useDemoStore.getState();
  const user = (id: string) => state().users.find((u) => u.id === id)!;

  beforeEach(() => state().reset());

  it("usa la wallet conectada y, si no hay, la del fixture", () => {
    const p = user(USER_IDS.pasajera);
    expect(getWalletAddress(p)).toBe(p.stellarAddress);
    useDemoStore.setState({ walletByUser: { [p.id]: { address: A, walletName: "Varial" } } });
    expect(getWalletAddress(p)).toBe(A);
    expect(findUserByAddress(state(), A)?.id).toBe(p.id);
  });

  it("en testnet exige pasajero y conductor con wallets reales y distintas", () => {
    const p = user(USER_IDS.pasajera);
    const d = user(USER_IDS.conductor);
    expect(() => assertRealParties(A, B)).toThrow(/Conectá tu wallet/);

    useDemoStore.setState({ walletByUser: { [p.id]: { address: A, walletName: "w" } } });
    expect(() => assertRealParties(A, B)).toThrow(/conductor todavía no conectó/);

    useDemoStore.setState({ walletByUser: { [p.id]: { address: A, walletName: "w" }, [d.id]: { address: A, walletName: "w" } } });
    expect(() => assertRealParties(A, A)).toThrow(/misma cuenta/);

    useDemoStore.setState({ walletByUser: { [p.id]: { address: A, walletName: "w" }, [d.id]: { address: B, walletName: "w" } } });
    expect(() => assertRealParties(A, B)).not.toThrow();
  });
});
