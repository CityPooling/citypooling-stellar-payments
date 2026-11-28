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

/**
 * Wallet real con Stellar Wallets Kit (API estática v2). Instanciarla es barato;
 * el kit se inicializa de forma perezosa en el primer uso.
 */
export class StellarWalletsKitSigner implements SignerWallet {
  readonly isMock = false;
  readonly walletName = "Stellar Wallets Kit";
  private initialized = false;
  private connectedAddress: string | null = null;

  constructor(private readonly networkPassphrase: string = TESTNET_PASSPHRASE) {}

  private async kit() {
    const mod = await import("@creit.tech/stellar-wallets-kit");
    const { StellarWalletsKit, Networks } = mod;
    if (!this.initialized) {
      const [
        { FreighterModule },
        { xBullModule },
        { AlbedoModule },
        { RabetModule },
        { LobstrModule },
        { HanaModule },
      ] = await Promise.all([
        import("@creit.tech/stellar-wallets-kit/modules/freighter"),
        import("@creit.tech/stellar-wallets-kit/modules/xbull"),
        import("@creit.tech/stellar-wallets-kit/modules/albedo"),
        import("@creit.tech/stellar-wallets-kit/modules/rabet"),
        import("@creit.tech/stellar-wallets-kit/modules/lobstr"),
        import("@creit.tech/stellar-wallets-kit/modules/hana"),
      ]);
      StellarWalletsKit.init({
        network:
          this.networkPassphrase === Networks.PUBLIC ? Networks.PUBLIC : Networks.TESTNET,
        modules: [
          new FreighterModule(),
          new xBullModule(),
          new AlbedoModule(),
          new RabetModule(),
          new LobstrModule(),
          new HanaModule(),
        ],
      });
      this.initialized = true;
    }
    return StellarWalletsKit;
  }

  async connect(): Promise<{ address: string }> {
    const kit = await this.kit();
    const { address } = await kit.authModal();
    this.connectedAddress = address;
    return { address };
  }

  async getAddress(): Promise<{ address: string } | null> {
    if (!this.initialized) return null;
    const kit = await this.kit();
    try {
      const { address } = await kit.getAddress();
      this.connectedAddress = address ?? this.connectedAddress;
      return address ? { address } : null;
    } catch {
      return null;
    }
  }

  async signTransaction(xdr: string, opts?: SignOptions): Promise<string> {
    const kit = await this.kit();
    const { signedTxXdr } = await kit.signTransaction(xdr, {
      networkPassphrase: this.networkPassphrase,
      address: opts?.address ?? this.connectedAddress ?? undefined,
    });
    return signedTxXdr;
  }

  async disconnect(): Promise<void> {
    if (!this.initialized) return;
    const kit = await this.kit();
    await kit.disconnect();
    this.connectedAddress = null;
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
