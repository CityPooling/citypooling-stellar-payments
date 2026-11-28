# citypooling-stellar-payments

Stellar payment layer for the CityPooling carpooling app, providing wallet connection, Trustless Work escrow, and Cosmos Pay USDC settlement. It handles the on-chain money flows that back carpool rides — letting users connect a Stellar wallet, hold ride payments in escrow until completion, and settle in USDC via Cosmos Pay.

Esta app es una réplica web de la UI de CityPooling, hecha para el hackathon de Stellar, con perfiles y viajes de ejemplo y los pagos sobre Stellar testnet.

**Demo en vivo (Stellar testnet): https://citypooling-stellar.vercel.app**

La demo anterior, todo simulado, sigue en https://citypooling-stellar-payments.vercel.app.

Abrila desde el celular o en una ventana angosta. Corre live sobre Stellar testnet: la wallet es real (Varial/Freighter, xBull, Albedo, Cosmos Pay Wallet, …), los escrows son contratos de Trustless Work y las recargas son links de pago de Cosmos Pay. Es testnet: no se mueve dinero real. Los perfiles y viajes publicados son de ejemplo; reservas, escrows y disputas se crean on-chain desde la app.

- [docs/CONTEXTO_CITYPOOLING.md](docs/CONTEXTO_CITYPOOLING.md): qué es CityPooling, cómo maneja la plata hoy, cómo está construido y qué busca la integración. Empezá por acá.
- [docs/HANDOFF.md](docs/HANDOFF.md): qué implementar para Stellar, dónde lo llama la UI y el guion de la demo.
- [docs/PLAN_CLONACION_UI.md](docs/PLAN_CLONACION_UI.md): plan de trabajo de la demo (pantallas, fases y arquitectura).

## Recorrido por la demo

Capturas de https://citypooling-stellar.vercel.app del 28/11/2026. En escritorio se ven el teléfono y, a la izquierda, los **controles de demo**: cambian de rol (pasajero, conductor, admin), avisan qué configuración falta en el servidor y reinician el estado. No son parte de la app.

**1. Inicio.** El pasajero elige a dónde va. El panel de demo avisa qué keys faltan en el servidor (hoy, Trustless Work y Cosmos Pay).

<img src="docs/screenshots/01-inicio.png" alt="Inicio con el panel de demo" width="720">

<table>
<tr>
<td width="33%"><b>2. Buscar.</b> Viajes publicados en la comunidad, con precio en USDC.<br><img src="docs/screenshots/02-buscar.png" alt="Buscar viaje" width="240"></td>
<td width="33%"><b>3. Propuesta de viaje.</b> Recorrido, conductor y "Sumarse al viaje".<br><img src="docs/screenshots/03-propuesta-de-viaje.png" alt="Propuesta de viaje" width="240"></td>
<td width="33%"><b>4. Reserva.</b> Costo, comisión y total que queda en escrow. Sin wallet conectada, lo primero que pide es conectarla.<br><img src="docs/screenshots/04-reserva-sin-wallet.png" alt="Hoja de reserva sin wallet" width="240"></td>
</tr>
</table>

**5. Conectar la wallet.** Selector de Stellar Wallets Kit con Cosmos Pay Wallet, Varial (ex Freighter), xBull, Albedo, Rabet, LOBSTR y Hana. Las que no están instaladas muestran "Install". Al conectar, la app usa esa cuenta real para el saldo, el escrow y las firmas.

<img src="docs/screenshots/05-selector-de-wallets.png" alt="Selector de wallets" width="720">

<table>
<tr>
<td width="33%"><b>6. Saldo.</b> El saldo real de la cuenta conectada se lee de Horizon; sin wallet muestra "…", nunca un 0 inventado.<br><img src="docs/screenshots/06-saldo.png" alt="Saldo" width="240"></td>
<td width="33%"><b>7. Cargar saldo.</b> El saldo es el USDC de la wallet del usuario. Cargar genera un link de pago de Cosmos Pay en USDC hacia esa wallet, que se paga desde otra (ver <a href="#recarga-desde-la-app">recarga desde la app</a>).<br><img src="docs/screenshots/07-cargar-con-cosmos-pay.png" alt="Cargar con Cosmos Pay" width="240"></td>
<td width="33%"><b>8. Vista del conductor.</b> Sus viajes publicados y las peticiones para aceptar o rechazar.<br><img src="docs/screenshots/08-conductor-viaje.png" alt="Viaje del conductor" width="240"></td>
</tr>
<tr>
<td width="33%"><b>9. Panel interno (admin).</b> Disputas pendientes y fondos congelados. El admin resuelve conectando la wallet de CityPooling.<br><img src="docs/screenshots/09-admin-disputas.png" alt="Panel de disputas" width="240"></td>
<td colspan="2"><b>10. Probar servicios.</b> Recorre el ciclo del escrow (crear, fondear, completar, aprobar, liberar, reembolsar, disputar) sin pasar por las pantallas. En live exige que la pasajera y el conductor tengan su wallet conectada.<br><img src="docs/screenshots/10-probar-servicios.png" alt="Probar servicios" width="480"></td>
</tr>
</table>

## Ciclo on-chain probado en testnet

El 28/11/2026, `npm run test:e2e` recorrió los flujos de escrow y de pagos contra Stellar testnet y el deploy de producción. Usó los mismos servicios de la app (escrow, disputas y pagos) y las cuentas de prueba de la tabla de abajo. La única diferencia con el navegador es que firma con las claves de esas cuentas en vez de con una extensión. Las 3 pruebas pasaron.

**1. Escrow: reserva, viaje y pago al conductor.** El escrow es de 1,10 USDC (1,00 de viaje y 0,10 de comisión).

| Paso | Quién firma | Transacción |
|---|---|---|
| Crear el escrow (Trustless Work, single-release) | Pasajero | [`5d09d783…`](https://stellar.expert/explorer/testnet/tx/5d09d7834efabd907ac56a508a9aa0242c00255577e60ba7e38cad718597da9e) |
| Fondear, marcar el viaje hecho, aprobar | Pasajero, conductor, pasajero | ver el [contrato del escrow](https://stellar.expert/explorer/testnet/contract/CBSJPLNO3JN3PYIVO2NI3QKCEXC6VG65EIVIFFXJGH6VRWRIGEF6HFZ3) |
| Liberar el pago | Pasajero | [`8496ea7b…`](https://stellar.expert/explorer/testnet/tx/8496ea7b8ebde1cb3df290c39f9922c5baeeb2d54e2e64ac180a39c23fc9bd26) |

El conductor recibió **0,99671 USDC**: 1,10 menos la comisión de CityPooling (9,09%) y el 0,3% de Trustless Work. Es lo que calcula la app y lo que confirma Horizon.

**2. Disputa resuelta por la plataforma.** Sobre otro escrow de 1,10 USDC, el pasajero abrió una disputa y CityPooling la resolvió 50/50 del total ([`61229a4d…`](https://stellar.expert/explorer/testnet/tx/61229a4d9a1d60605b477689fdf8d6945daa9454aa083b0f73ea7cd05dbbad5d)). Cada parte recibió **0,498355 USDC** neto de comisiones.

**3. Recarga con Cosmos Pay.** La app creó un link de pago real de 0,50 USDC de testnet a la wallet del pasajero: URI SEP-7 con `asset_code=USDC`, el emisor de testnet y memo. Lo pagó otra cuenta ([`3c53b5dc…`](https://stellar.expert/explorer/testnet/tx/3c53b5dc33f7bc3a0f3b86e4d41456716e8e30b658d19827ce5deae679ed7970)) y **Cosmos Pay lo marcó `SUCCEEDED`**.

<table>
<tr>
<td width="50%"><b>Escrow en el explorer</b><br><img src="docs/screenshots/11-escrow-en-explorer.png" alt="Contrato del escrow en stellar.expert" width="420"></td>
<td width="50%"><b>Liberación firmada por el pasajero</b><br><img src="docs/screenshots/12-liberacion-tx.png" alt="Transacción release_funds" width="420"></td>
</tr>
<tr>
<td width="50%"><b>Disputa resuelta por la plataforma</b><br><img src="docs/screenshots/13-disputa-resuelta-tx.png" alt="Transacción resolve_dispute" width="420"></td>
<td width="50%"><b>Pago de la recarga de Cosmos Pay</b><br><img src="docs/screenshots/14-recarga-cosmos-pay-tx.png" alt="Pago del link de Cosmos Pay" width="420"></td>
</tr>
</table>

### Recarga desde la app

El saldo de CityPooling es el USDC que el usuario tiene en su propia wallet Stellar; el escrow se fondea desde ahí al reservar, así que CityPooling nunca custodia fondos. **Cargar saldo** trae USDC a esa wallet desde afuera:

1. El usuario elige el monto y la app crea un link de pago de Cosmos Pay en USDC de testnet, con destino su wallet.
2. La pantalla de la recarga muestra el QR, el link SEP-7 ("Abrir en mi wallet") y "Pagar con la extensión". Este último paga con el `WebClient` de Cosmos desde **otra** cuenta: si la extensión tiene activa la misma cuenta que recibe, la app avisa.
3. La recarga queda **pendiente** y no suma saldo. La pantalla consulta a Cosmos Pay cada 5 segundos y, cuando el pago llega, la marca **acreditada** con el hash real. El saldo se relee de Horizon.

Probado en producción el 28/11/2026: carga de 0,50 USDC desde la UI, pagada por otra cuenta ([`aa524bd2…`](https://stellar.expert/explorer/testnet/tx/aa524bd2c5c1170052e641af28eef0a5bc5a67feead719f39fe82513ebaa705c)). La pantalla pasó sola a acreditada y Saldo mostró el saldo real.

<table>
<tr>
<td width="25%"><b>Monto</b><br><img src="docs/screenshots/15-cargar-monto.png" alt="Cargar saldo" width="200"></td>
<td width="25%"><b>Pendiente: QR y link</b><br><img src="docs/screenshots/16-recarga-pendiente-qr.png" alt="Recarga pendiente con QR" width="200"></td>
<td width="25%"><b>Acreditada sola al pagarse</b><br><img src="docs/screenshots/17-recarga-acreditada.png" alt="Recarga acreditada" width="200"></td>
<td width="25%"><b>Saldo real de la wallet</b><br><img src="docs/screenshots/18-saldo-con-recarga.png" alt="Saldo con la recarga" width="200"></td>
</tr>
</table>

Para repetir las pruebas on-chain: `npm run test:e2e`. Necesita las claves de las cuentas de prueba en `/root/.config/citypooling/testnet-wallets.json` (o en `E2E_WALLETS_FILE`) y al menos 2,20 USDC en la cuenta del pasajero. Cada corrida usa 2,20 USDC del pasajero, que vuelven en parte a él y en parte al conductor. No corre en CI.

## Cuentas de testnet de las pruebas

Estas son las cuentas de Stellar testnet con las que se probó la demo. Se crearon el 28/11/2026, se fondearon con XLM por Friendbot y tienen la trustline de USDC de testnet (emisor `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`). Las claves públicas están también en [docs/testnet-accounts.json](docs/testnet-accounts.json). Las secretas no están en el repo: para importarlas en una wallet, pedíselas a quien las generó.

| Rol | Cuenta | Para qué |
|---|---|---|
| Pasajero | [`GBJL3VFDXTAH3LJIWL4UFNM4T5GVVXFKVTASOUBOCNIHUDUCK5EUERZ6`](https://stellar.expert/explorer/testnet/account/GBJL3VFDXTAH3LJIWL4UFNM4T5GVVXFKVTASOUBOCNIHUDUCK5EUERZ6) | Reserva, fondea el escrow, aprueba y libera. |
| Conductor | [`GBICXF3GQKHY6D3I34V7T3OEUTL7PH6XYC6HNCIRSMQTFTSN2YKNY5F7`](https://stellar.expert/explorer/testnet/account/GBICXF3GQKHY6D3I34V7T3OEUTL7PH6XYC6HNCIRSMQTFTSN2YKNY5F7) | Marca el viaje hecho y cobra. |
| Plataforma | [`GASI7DN2KH73TV6XWQ3O3SNG4FH5RDHKHO4OLTJ4IVWEGEHUMQIYGU7L`](https://stellar.expert/explorer/testnet/account/GASI7DN2KH73TV6XWQ3O3SNG4FH5RDHKHO4OLTJ4IVWEGEHUMQIYGU7L) | `PLATFORM_ADDRESS` y `DISPUTE_RESOLVER_ADDRESS`: cobra la comisión y resuelve disputas. El admin la conecta para resolver. |

Para reservar, el pasajero necesita USDC de testnet: se pide gratis en [faucet.circle.com](https://faucet.circle.com) eligiendo Stellar testnet.

## Pruebas

```bash
npm test                 # 90 tests unitarios y de flujo (mock y testnet con clientes de prueba)
npm run smoke:live       # chequeo live del deploy y de las cuentas de testnet
npm run test:e2e         # ciclo on-chain real en testnet (mueve USDC de testnet; no corre en CI)
```

Resultado del 28/11/2026 sobre https://citypooling-stellar.vercel.app:

| Prueba | Resultado |
|---|---|
| Lint, typecheck, build y 90 tests (local y CI) | Pasan |
| Páginas principales y `GET /api/stellar/config` del deploy | Pasan (200, red testnet, emisor de USDC de testnet) |
| `PLATFORM_ADDRESS` cargada en el servidor | Pasa (cuenta de plataforma de la tabla) |
| Las 3 cuentas existen en testnet con XLM y trustline de USDC | Pasan |
| Selector de wallets en Chromium sobre producción | Pasa: lista Cosmos Pay Wallet, Varial (Freighter), xBull, Albedo, Rabet, LOBSTR y Hana, sin errores de consola |
| Recorrido de 10 pantallas en Chromium sobre producción (ver [Recorrido por la demo](#recorrido-por-la-demo)) | Pasa, sin errores de consola |
| Sin key, Trustless Work y Cosmos Pay responden un error que nombra la variable (no simulan) | Pasan (503, antes de cargar las keys) |
| Keys de Trustless Work y Cosmos Pay (`dv_`) en el deploy | Pasan: las dos autentican |
| Escrow on-chain: crear, fondear, viaje hecho, aprobar y liberar (`test:e2e`) | Pasa, ver [Ciclo on-chain](#ciclo-on-chain-probado-en-testnet) |
| Disputa on-chain resuelta por la plataforma (`test:e2e`) | Pasa |
| Recarga con Cosmos Pay: link real, pagado on-chain, `SUCCEEDED` (`test:e2e`) | Pasa |

## Correr la demo

```bash
npm install
npm run dev
```

Abrir http://localhost:3000. En desktop, el panel "Controles de demo" permite cambiar de rol (pasajero, conductor, admin) y reiniciar el estado. En mobile, ese panel se abre con la pestaña oscura del borde derecho.

El estado de la demo se guarda en `localStorage`, así que sobrevive a recargas hasta que se reinicia.

```bash
npm test           # tests de servicios mock, fixtures y formato
npm run typecheck
npm run lint
```

## Deploy de la demo

La demo live está en Vercel, en el proyecto `citypooling-stellar` (https://citypooling-stellar.vercel.app). La demo simulada anterior está en el proyecto `citypooling-stellar-payments`, en otro equipo de Vercel. Para actualizar un deploy:

1. Tener la [CLI de Vercel](https://vercel.com/docs/cli) con una sesión iniciada (`npx vercel login`) en una cuenta con acceso al equipo de Vercel donde está el proyecto.
2. Pararse en `main` actualizado y con el árbol limpio: se publica lo que hay en la carpeta, incluidos los cambios sin commitear.
3. Correr los chequeos y desplegar a producción:

```bash
git checkout main && git pull
npm run lint && npm run typecheck && npm test
npx vercel deploy --prod
```

La primera vez en una máquina nueva, la CLI pregunta a qué proyecto vincular la carpeta: elegí el proyecto existente (`citypooling-stellar` para la demo live). El vínculo queda en `.vercel/`, que está en `.gitignore`. El proyecto tiene que tener el preset de framework en Next.js: si se crea desde la CLI queda en "Other" y todas las rutas dan 404.

- **Usá `--prod`.** Sin esa opción, Vercel genera un deploy de preview con otro link, y los previews de este proyecto piden iniciar sesión en Vercel: el jurado no podría abrirlos.
- **Variables de entorno.** La app es live por defecto. Cargá en Vercel (Settings → Environment Variables) las de `.env.example`: como mínimo `TRUSTLESS_WORK_API_KEY`, `PLATFORM_ADDRESS` y `COSMOS_PAY_API_KEY`, y volvé a desplegar. Si falta alguna, el panel de demo lo avisa y la operación que la necesita falla con un mensaje claro (no se simula nada). Las claves son secretos del servidor: nunca con prefijo `NEXT_PUBLIC_`. Si quedó cargada `NEXT_PUBLIC_SERVICES=mock` de antes, borrala.
- **Volver atrás.** Desde el dashboard del proyecto (Deployments → un deploy anterior → Promote to Production), o con `npx vercel rollback`.

## Dónde se integra Stellar

```
src/
  domain/types.ts         # Booking, Escrow, Transaction, Dispute, ...
  services/
    interfaces.ts         # WalletService, EscrowService, PaymentsService, DisputeService
    mock/                 # implementación actual (simula la red)
    stellar/              # implementación real: Trustless Work + Stellar Wallets Kit + Cosmos Pay
    index.ts              # elige la implementación con NEXT_PUBLIC_SERVICES
```

Las pantallas solo hablan con `services`, nunca con los mocks. Las cuatro
interfaces ya están implementadas en `src/services/stellar/` (Trustless Work,
Stellar Wallets Kit y Cosmos Pay). Para usarlas:

1. Copiar `.env.example` a `.env.local` y completar las keys (`TRUSTLESS_WORK_API_KEY`, `PLATFORM_ADDRESS`, `COSMOS_PAY_API_KEY`).
2. Sin keys no hay fallback a mock: conectar la wallet y ver el saldo andan igual, pero reservar, recargar y resolver disputas fallan diciendo qué falta. Para una demo sin red, `NEXT_PUBLIC_SERVICES=mock` (es lo que usan los tests).
3. Para probar el ciclo hacen falta dos cuentas de testnet con XLM (Friendbot) y trustline de USDC: una para el pasajero y otra para el conductor. Conectá cada una desde Saldo, cambiando de rol en el panel de demo. Para resolver disputas, el admin conecta la cuenta de `PLATFORM_ADDRESS` (o `DISPUTE_RESOLVER_ADDRESS`).

Roles del escrow: el pasajero aprueba y firma la liberación, el conductor marca el viaje hecho y recibe, CityPooling cobra la comisión y resuelve disputas (ver `src/services/stellar/roles.ts`).

## Stellar integration

The Stellar payment layer (wallet connect, Trustless Work escrow, Cosmos Pay
top-ups), its flow, role mapping, env vars, mock vs testnet mode, how to get a
Trustless Work API key and testnet USDC, and the Cosmos Pay status are documented
in English in [docs/STELLAR_INTEGRATION.md](docs/STELLAR_INTEGRATION.md).
