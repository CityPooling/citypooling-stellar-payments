/**
 * Wallet de bajo nivel para FIRMAR XDR. Es distinta de la WalletService del
 * scaffold (connect/getConnection/getBalance): esta solo firma.
 *
 * SOLO NAVEGADOR en modo testnet: la real usa @creit.tech/stellar-wallets-kit
 * v2.8.0 (API estática) que depende de extensiones del navegador, así que el kit
 * se importa dinámicamente dentro de los métodos: importar este módulo nunca
 * evalúa código browser-only.
 */

import { MOCK_SIGNED_PREFIX, MOCK_XDR_PREFIX } from "./trustless-work/mock-client";

export interface SignOptions {
  address?: string;
}

export interface SignerWallet {
  readonly isMock: boolean;
  readonly walletName: string;
  /** Abre el selector de wallet y devuelve la clave pública conectada. */
  connect(): Promise<{ address: string }>;
  /** Dirección actualmente conectada, o null. */
  getAddress(): Promise<{ address: string } | null>;
  /** Firma un XDR sin firmar y devuelve el XDR firmado (base64). */
  signTransaction(xdr: string, opts?: SignOptions): Promise<string>;
  disconnect(): Promise<void>;
}

const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
const PUBLIC_PASSPHRASE = "Public Global Stellar Network ; September 2015";

function networkLabel(passphrase: string): string {
  if (passphrase === TESTNET_PASSPHRASE) return "Testnet";
  if (passphrase === PUBLIC_PASSPHRASE) return "Mainnet (Public)";
  return passphrase;
}

function short(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/**
 * Stellar Wallets Kit y sus módulos rechazan con objetos planos `{ code, message }`
 * (no con Error), así que `(e as Error).message` llegaba vacío a la UI. Esto los
 * pasa a un Error con un mensaje en castellano para los casos comunes.
 */
export function toWalletError(err: unknown, fallback = "La wallet devolvió un error."): Error {
  if (err instanceof Error && err.message) return err;
  const raw =
    typeof err === "string"
      ? err
      : err && typeof err === "object" && "message" in err && typeof err.message === "string"
        ? err.message
        : "";
  const msg = raw.toLowerCase();
  if (/(reject|declin|denied|cancel|closed|user refused)/.test(msg)) {
    return new Error("Cancelaste la operación en la wallet.");
  }
  if (/(not installed|not available|no wallet)/.test(msg)) {
    return new Error("No encontramos esa wallet en el navegador. Instalala o elegí otra.");
  }
  return new Error(raw || fallback);
}

/** Lo que el firmante necesita del kit (subconjunto de la API estática v2). */
interface KitApi {
  authModal(): Promise<{ address: string }>;
  getAddress(): Promise<{ address: string }>;
  /** Pide la cuenta activa a la wallet misma (no a la memoria del kit). */
  fetchAddress(): Promise<{ address: string }>;
  getNetwork(): Promise<{ network: string; networkPassphrase: string }>;
  signTransaction(
    xdr: string,
    opts?: { networkPassphrase?: string; address?: string },
  ): Promise<{ signedTxXdr: string; signerAddress?: string }>;
  disconnect(): Promise<void>;
}

export interface StellarWalletsKitSignerOptions {
  /**
   * Origen del Cosmos Pay Wallet alojado (sin instalar nada). Si falta, Cosmos Pay
   * Wallet solo aparece para quien tiene la extensión. Ver NEXT_PUBLIC_COSMOS_WALLET_URL.
   */
  cosmosWalletUrl?: string;
  /** Inyección para tests: reemplaza la carga dinámica del kit. */
  loadKit?: () => Promise<KitApi>;
}

/**
 * Wallet real con Stellar Wallets Kit (API estática v2). Instanciarla es barato;
 * el kit se inicializa de forma perezosa en el primer uso. El kit guarda en
 * localStorage la wallet elegida y la cuenta activa, así que después de recargar
 * la página firma con la misma wallet sin volver a abrir el selector.
 */
export class StellarWalletsKitSigner implements SignerWallet {
  readonly isMock = false;
  readonly walletName = "Stellar Wallets Kit";
  private kitPromise: Promise<KitApi> | null = null;
  private connectedAddress: string | null = null;

  constructor(
    private readonly networkPassphrase: string = TESTNET_PASSPHRASE,
    private readonly options: StellarWalletsKitSignerOptions = {},
  ) {}

  private kit(): Promise<KitApi> {
    if (!this.kitPromise) {
      this.kitPromise = (this.options.loadKit ?? (() => this.loadKit()))().catch((err) => {
        this.kitPromise = null; // que el próximo intento reintente la carga
        throw err;
      });
    }
    return this.kitPromise;
  }

  private async loadKit(): Promise<KitApi> {
    const [
      { StellarWalletsKit, Networks, ModuleType },
      { VarialModule },
      { xBullModule },
      { AlbedoModule },
      { RabetModule },
      { LobstrModule },
      { HanaModule },
      { CosmosWalletModule },
    ] = await Promise.all([
      import("@creit.tech/stellar-wallets-kit"),
      // Freighter pasó a llamarse Varial; `modules/freighter` es un alias deprecado.
      import("@creit.tech/stellar-wallets-kit/modules/varial"),
      import("@creit.tech/stellar-wallets-kit/modules/xbull"),
      import("@creit.tech/stellar-wallets-kit/modules/albedo"),
      import("@creit.tech/stellar-wallets-kit/modules/rabet"),
      import("@creit.tech/stellar-wallets-kit/modules/lobstr"),
      import("@creit.tech/stellar-wallets-kit/modules/hana"),
      import("@cosmosapp/pay_sdk/swk"),
    ]);
    StellarWalletsKit.init({
      network: this.networkPassphrase === Networks.PUBLIC ? Networks.PUBLIC : Networks.TESTNET,
      modules: [
        new CosmosWalletModule({
          moduleType: ModuleType.HOT_WALLET,
          walletUrl: this.options.cosmosWalletUrl,
        }),
        new VarialModule(),
        new xBullModule(),
        new AlbedoModule(),
        new RabetModule(),
        new LobstrModule(),
        new HanaModule(),
      ],
    });
    return StellarWalletsKit;
  }

  /** Corta con un mensaje claro si la wallet está en otra red (p. ej. Mainnet vs Testnet). */
  private async assertNetwork(kit: KitApi): Promise<void> {
    let passphrase: string | undefined;
    try {
      passphrase = (await kit.getNetwork()).networkPassphrase;
    } catch {
      return; // hay wallets (Albedo, hardware) que no informan la red: no bloqueamos
    }
    if (passphrase && passphrase !== this.networkPassphrase) {
      throw new Error(
        `Tu wallet está en ${networkLabel(passphrase)} y la app usa ${networkLabel(this.networkPassphrase)}. ` +
          "Cambiá la red en la wallet y volvé a conectar.",
      );
    }
  }

  async connect(): Promise<{ address: string }> {
    const kit = await this.kit();
    let address: string;
    try {
      ({ address } = await kit.authModal());
    } catch (err) {
      throw toWalletError(err, "No se pudo conectar la wallet.");
    }
    if (!address) throw new Error("La wallet no devolvió ninguna cuenta.");
    await this.assertNetwork(kit);
    this.connectedAddress = address;
    return { address };
  }

  async getAddress(): Promise<{ address: string } | null> {
    try {
      const kit = await this.kit();
      const { address } = await kit.getAddress();
      if (address) this.connectedAddress = address;
      return address ? { address } : null;
    } catch {
      return null;
    }
  }

  async signTransaction(xdr: string, opts?: SignOptions): Promise<string> {
    const kit = await this.kit();
    const expected = opts?.address ?? this.connectedAddress ?? undefined;

    // Cada rol de la demo (pasajero, conductor, admin) firma con su propia cuenta,
    // pero el kit tiene una sola cuenta activa. Si no es la que corresponde, la
    // firma sale con otra clave y la red la rechaza recién al enviar: mejor avisar.
    let active = (await this.getAddress())?.address;
    if (expected && active && active !== expected) {
      // El kit recuerda la última cuenta conectada; si el usuario cambió de cuenta
      // en la extensión, se la preguntamos a la wallet antes de cortar.
      try {
        active = (await kit.fetchAddress()).address || active;
        this.connectedAddress = active;
      } catch {
        /* nos quedamos con la que recuerda el kit */
      }
    }
    if (expected && active && active !== expected) {
      throw new Error(
        `Esta operación la firma la cuenta ${short(expected)}, pero tu wallet tiene activa ` +
          `${short(active)}. Cambiá a esa cuenta en la wallet y reintentá.`,
      );
    }
    await this.assertNetwork(kit);

    try {
      const { signedTxXdr } = await kit.signTransaction(xdr, {
        networkPassphrase: this.networkPassphrase,
        address: expected,
      });
      if (!signedTxXdr) throw new Error("La wallet no devolvió la transacción firmada.");
      return signedTxXdr;
    } catch (err) {
      throw toWalletError(err, "No se pudo firmar la transacción.");
    }
  }

  async disconnect(): Promise<void> {
    this.connectedAddress = null;
    if (!this.kitPromise) return;
    try {
      await (await this.kit()).disconnect();
    } catch {
      /* desconectar nunca debería trabar la UI */
    }
  }
}

/**
 * Wallet mock: "firma" transacciones MOCK:* pasándolas con un prefijo. Deja correr
 * todo el flujo en cualquier navegador (o en Node) sin extensión, para modo mock.
 * La dirección la fija quien la crea (en la demo, el usuario activo según el rol).
 */
export class MockSignerWallet implements SignerWallet {
  readonly isMock = true;
  readonly walletName = "Freighter (simulada)";

  constructor(private address: string) {}

  setAddress(address: string): void {
    this.address = address;
  }

  async connect(): Promise<{ address: string }> {
    return { address: this.address };
  }

  async getAddress(): Promise<{ address: string } | null> {
    return { address: this.address };
  }

  async signTransaction(xdr: string): Promise<string> {
    if (!xdr.startsWith(MOCK_XDR_PREFIX)) {
      throw new Error("La wallet mock solo firma transacciones MOCK:* (¿estás en modo mock?)");
    }
    return `${MOCK_SIGNED_PREFIX}${xdr}`;
  }

  async disconnect(): Promise<void> {
    /* no-op */
  }
}
