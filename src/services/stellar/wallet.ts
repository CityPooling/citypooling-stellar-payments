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
  /** Cuenta que tiene que firmar (la del rol en el escrow). */
  address?: string;
  /**
   * App de wallet con la que se conectó esa cuenta (productId del módulo del kit).
   * El kit tiene un solo módulo activo para todo el navegador: si cada rol de la
   * demo usa una app distinta, hay que volver a elegir la suya antes de firmar.
   */
  walletId?: string;
}

export interface ConnectedWallet {
  address: string;
  /** productId del módulo del kit (p. ej. "varial", "xbull", "cosmos-wallet"). */
  walletId?: string;
  /** Nombre visible de la app de wallet elegida. */
  walletName?: string;
}

export interface SignerWallet {
  readonly isMock: boolean;
  readonly walletName: string;
  /** Abre el selector de wallet y devuelve la clave pública conectada. */
  connect(): Promise<ConnectedWallet>;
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
  // Los módulos (Cosmos incluido) a veces rechazan con Error y a veces con objetos
  // planos: los dos pasan por los mismos patrones.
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
  if (/(set the wallet first|no wallet has been connected|no active address)/.test(msg)) {
    return new Error("Conectá tu wallet primero.");
  }
  if (/(not installed|not available|no wallet)/.test(msg)) {
    return new Error("No encontramos esa wallet en el navegador. Instalala o elegí otra.");
  }
  if (err instanceof Error && err.message) return err; // mensajes propios, ya en castellano
  return new Error(raw || fallback);
}

function mismatchError(expected: string, actual?: string): Error {
  return new Error(
    `Esta operación la firma la cuenta ${short(expected)}, pero tu wallet tiene activa ` +
      `${actual ? short(actual) : "otra cuenta"}. Cambiá a esa cuenta en la wallet y reintentá.`,
  );
}

/**
 * Chequea que el XDR firmado tenga una firma de `expected` (por el hint de la
 * firma). Algunos módulos (LOBSTR) ignoran la cuenta pedida y firman con la que
 * esté activa: sin esto la red lo rechaza recién al enviar, con un error críptico.
 * Si el XDR no se puede leer no bloquea (falla abierto).
 */
async function assertSignedBy(
  signedXdr: string,
  expected: string,
  networkPassphrase: string,
): Promise<void> {
  let signedByExpected: boolean;
  try {
    const { FeeBumpTransaction, Keypair, StrKey, TransactionBuilder } = await import("@stellar/stellar-sdk");
    if (!StrKey.isValidEd25519PublicKey(expected)) return;
    const parsed = TransactionBuilder.fromXDR(signedXdr, networkPassphrase);
    const tx = parsed instanceof FeeBumpTransaction ? parsed.innerTransaction : parsed;
    const hint = Keypair.fromPublicKey(expected).signatureHint();
    const sameHint = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
    signedByExpected = tx.signatures.some((s) => {
      const bytes = hintBytes((s as { hint: unknown }).hint);
      return !!bytes && sameHint(bytes, hint);
    });
  } catch {
    return;
  }
  if (!signedByExpected) throw mismatchError(expected);
}

/** Bytes del hint de una firma: en stellar-sdk 17 es una propiedad con `.value`; antes era un método. */
function hintBytes(hint: unknown): Uint8Array | undefined {
  const value = typeof hint === "function" ? (hint as () => unknown)() : hint;
  if (value instanceof Uint8Array) return value;
  const inner = (value as { value?: unknown } | null)?.value;
  return inner instanceof Uint8Array ? inner : undefined;
}

/** Lo que el firmante necesita del kit (subconjunto de la API estática v2). */
interface KitApi {
  /** Módulo activo. El getter del kit tira si todavía no se eligió ninguno. */
  readonly selectedModule: { productId: string; productName: string };
  setWallet(id: string): void;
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

  async connect(): Promise<ConnectedWallet> {
    const kit = await this.kit();
    // El selector pisa el módulo activo aunque la conexión falle: si falla,
    // volvemos al que estaba para no romperle la firma a otro rol.
    const previous = selectedModuleOf(kit);
    let address: string;
    try {
      ({ address } = await kit.authModal());
    } catch (err) {
      if (previous) restoreModule(kit, previous.productId);
      throw toWalletError(err, "No se pudo conectar la wallet.");
    }
    if (!address) throw new Error("La wallet no devolvió ninguna cuenta.");
    await this.assertNetwork(kit);
    this.connectedAddress = address;
    const chosen = selectedModuleOf(kit);
    return { address, walletId: chosen?.productId, walletName: chosen?.productName };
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

    // Cada rol de la demo (pasajero, conductor, admin) puede haberse conectado con
    // otra app de wallet: el kit tiene un solo módulo activo, así que antes de
    // firmar volvemos a elegir el de este rol.
    const switched = !!opts?.walletId && selectedModuleOf(kit)?.productId !== opts.walletId;
    if (switched) restoreModule(kit, opts!.walletId!);

    // El kit recuerda una sola cuenta activa (la última conectada, de cualquier
    // rol). Si no coincide, o si recién cambiamos de módulo, se la preguntamos a
    // la wallet misma: el usuario pudo haber cambiado de cuenta en la extensión.
    let active = switched ? undefined : (await this.getAddress())?.address;
    if (expected && active !== expected) {
      try {
        active = (await kit.fetchAddress()).address || active;
        this.connectedAddress = active ?? null;
      } catch {
        /* nos quedamos con lo que recuerda el kit */
      }
    }
    if (expected && active && active !== expected) throw mismatchError(expected, active);
    await this.assertNetwork(kit);

    let signed: { signedTxXdr: string; signerAddress?: string };
    try {
      signed = await kit.signTransaction(xdr, {
        networkPassphrase: this.networkPassphrase,
        address: expected,
      });
    } catch (err) {
      throw toWalletError(err, "No se pudo firmar la transacción.");
    }
    if (!signed.signedTxXdr) throw new Error("La wallet no devolvió la transacción firmada.");
    // Verificamos quién firmó de verdad, no solo lo que recordaba el kit.
    if (expected && signed.signerAddress && signed.signerAddress !== expected) {
      throw mismatchError(expected, signed.signerAddress);
    }
    if (expected) await assertSignedBy(signed.signedTxXdr, expected, this.networkPassphrase);
    return signed.signedTxXdr;
  }

  async disconnect(): Promise<void> {
    this.connectedAddress = null;
    // Cargamos el kit aunque nadie lo haya usado desde que se recargó la página:
    // si no, su sesión guardada en localStorage sobrevive al "Desconectar".
    try {
      await (await this.kit()).disconnect();
    } catch {
      /* desconectar nunca debería trabar la UI */
    }
  }
}

function selectedModuleOf(kit: KitApi): { productId: string; productName: string } | undefined {
  try {
    const m = kit.selectedModule;
    return m ? { productId: m.productId, productName: m.productName } : undefined;
  } catch {
    return undefined; // el kit tira "Please set the wallet first" si no hay módulo
  }
}

function restoreModule(kit: KitApi, productId: string): void {
  try {
    kit.setWallet(productId);
  } catch {
    /* módulo desconocido (otra versión del kit): firmamos con el que haya */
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
