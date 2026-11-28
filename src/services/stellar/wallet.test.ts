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

/**
 * Kit falso con varias apps de wallet (módulos). Como el kit real: un solo
 * módulo activo para todo el navegador, una cuenta "recordada" en memoria, y el
 * selector pisa el módulo activo aunque la conexión falle.
 */
function fakeKit(opts: {
  /** Cuenta activa dentro de cada app de wallet (productId -> cuenta). */
  wallets?: Record<string, string>;
  selected?: string;
  remembered?: string;
  /** Módulo que el usuario elige en el selector. */
  modalPick?: string;
  passphrase?: string;
  modalError?: unknown;
  /** Cuenta con la que la wallet firma de verdad (si ignora la pedida). */
  signsAs?: string;
}) {
  const wallets = opts.wallets ?? { varial: A };
  const calls = {
    sign: [] as { xdr: string; address?: string; networkPassphrase?: string; module?: string }[],
    disconnect: 0,
  };
  let selected = opts.selected;
  let remembered = opts.remembered;
  const kit = {
    get selectedModule() {
      if (!selected) throw { code: -3, message: "Please set the wallet first" };
      return { productId: selected, productName: selected.toUpperCase() };
    },
    setWallet(id: string) {
      selected = id;
    },
    async authModal() {
      if (opts.modalPick) selected = opts.modalPick;
      if (opts.modalError) throw opts.modalError;
      remembered = wallets[selected!];
      return { address: remembered };
    },
    async getAddress() {
      if (!remembered) throw { code: -1, message: "No wallet has been connected" };
      return { address: remembered };
    },
    async fetchAddress() {
      if (!selected) throw { code: -3, message: "Please set the wallet first" };
      remembered = wallets[selected];
      return { address: remembered };
    },
    async getNetwork() {
      return { network: "", networkPassphrase: opts.passphrase ?? TESTNET };
    },
    async signTransaction(xdr: string, o?: { address?: string; networkPassphrase?: string }) {
      if (!selected) throw { code: -3, message: "Please set the wallet first" };
      calls.sign.push({ xdr, ...o, module: selected });
      return { signedTxXdr: `signed:${xdr}`, signerAddress: opts.signsAs ?? wallets[selected] };
    },
    async disconnect() {
      calls.disconnect++;
      remembered = undefined;
      selected = undefined;
    },
  };
  return { kit, calls, state: () => ({ selected, remembered }) };
}

function signer(kit: ReturnType<typeof fakeKit>["kit"]) {
  return new StellarWalletsKitSigner(TESTNET, { loadKit: async () => kit });
}

describe("StellarWalletsKitSigner", () => {
  it("conecta y devuelve la cuenta y la app de wallet elegidas en el selector", async () => {
    const { kit } = fakeKit({ wallets: { varial: A }, modalPick: "varial" });
    await expect(signer(kit).connect()).resolves.toEqual({ address: A, walletId: "varial", walletName: "VARIAL" });
  });

  it("conecta aunque la wallet informe otra red (hay wallets que la informan mal)", async () => {
    // Caso real: wallet en testnet que reportaba Mainnet y no dejaba conectar.
    const { kit } = fakeKit({ wallets: { varial: A }, modalPick: "varial", passphrase: PUBLIC });
    await expect(signer(kit).connect()).resolves.toMatchObject({ address: A });
  });

  it("si la wallet rechaza la firma por la red, el mensaje lo dice", () => {
    expect(toWalletError({ code: -1, message: "Network passphrase mismatch" }).message).toMatch(/Testnet/);
    expect(toWalletError(new Error("Wrong network: switch to TESTNET")).message).toMatch(/Testnet/);
  });

  it("si la conexión falla, vuelve a la app de wallet que estaba (no le rompe la firma a otro rol)", async () => {
    const { kit, state } = fakeKit({
      wallets: { xbull: B },
      selected: "xbull",
      remembered: B,
      modalPick: "cosmos-wallet",
      modalError: { code: -1, message: "The user closed the modal." },
    });
    await expect(signer(kit).connect()).rejects.toThrow("Cancelaste la operación en la wallet.");
    expect(state().selected).toBe("xbull");
  });

  it("firma con la cuenta esperada y la red de la app", async () => {
    const { kit, calls } = fakeKit({ wallets: { varial: A }, selected: "varial", remembered: A });
    await expect(signer(kit).signTransaction("XDR", { address: A })).resolves.toBe("signed:XDR");
    expect(calls.sign).toEqual([{ xdr: "XDR", address: A, networkPassphrase: TESTNET, module: "varial" }]);
  });

  it("si el kit recuerda otra cuenta pero la wallet ya cambió a la correcta, firma", async () => {
    const { kit, calls } = fakeKit({ wallets: { varial: A }, selected: "varial", remembered: B });
    await expect(signer(kit).signTransaction("XDR", { address: A })).resolves.toBe("signed:XDR");
    expect(calls.sign).toHaveLength(1);
  });

  it("no firma con una cuenta distinta a la que corresponde", async () => {
    const { kit, calls } = fakeKit({ wallets: { varial: B }, selected: "varial", remembered: B });
    await expect(signer(kit).signTransaction("XDR", { address: A })).rejects.toThrow(/GAAA…AAAA.*GBBB…BBBB/);
    expect(calls.sign).toHaveLength(0);
  });

  it("multi-rol: vuelve a elegir la app de wallet de quien firma antes de firmar", async () => {
    // Pasajero conectó Varial (A); después el conductor conectó xBull (B), que quedó activo.
    const { kit, calls } = fakeKit({ wallets: { varial: A, xbull: B }, selected: "xbull", remembered: B });
    await expect(signer(kit).signTransaction("XDR", { address: A, walletId: "varial" })).resolves.toBe("signed:XDR");
    expect(calls.sign).toEqual([{ xdr: "XDR", address: A, networkPassphrase: TESTNET, module: "varial" }]);
  });

  it("verifica quién firmó de verdad, no solo lo que recordaba el kit", async () => {
    // LOBSTR y otros ignoran la cuenta pedida y firman con la activa en la extensión.
    const { kit } = fakeKit({ wallets: { lobstr: A }, selected: "lobstr", remembered: A, signsAs: B });
    await expect(signer(kit).signTransaction("XDR", { address: A })).rejects.toThrow(/GAAA…AAAA.*GBBB…BBBB/);
  });

  it("desconectar limpia la sesión del kit aunque no se haya usado desde que se recargó la página", async () => {
    const { kit, calls } = fakeKit({ selected: "varial", remembered: A });
    await signer(kit).disconnect();
    expect(calls.disconnect).toBe(1);
  });

  it("toWalletError traduce también los Error de los módulos y deja pasar los propios", () => {
    expect(toWalletError(new Error("x")).message).toBe("x");
    expect(toWalletError({ code: -4, message: "User declined access" }).message).toBe(
      "Cancelaste la operación en la wallet.",
    );
    expect(toWalletError(new Error("Cosmos Pay Wallet is not available.")).message).toBe(
      "No encontramos esa wallet en el navegador. Instalala o elegí otra.",
    );
    expect(toWalletError({ code: -3, message: "Please set the wallet first" }).message).toBe(
      "Conectá tu wallet primero.",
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
