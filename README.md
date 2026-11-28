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
<td width="33%"><b>7. Cargar saldo.</b> Genera un link de pago de Cosmos Pay en USDC con destino la wallet del usuario.<br><img src="docs/screenshots/07-cargar-con-cosmos-pay.png" alt="Cargar con Cosmos Pay" width="240"></td>
<td width="33%"><b>8. Vista del conductor.</b> Sus viajes publicados y las peticiones para aceptar o rechazar.<br><img src="docs/screenshots/08-conductor-viaje.png" alt="Viaje del conductor" width="240"></td>
</tr>
<tr>
<td width="33%"><b>9. Panel interno (admin).</b> Disputas pendientes y fondos congelados. El admin resuelve conectando la wallet de CityPooling.<br><img src="docs/screenshots/09-admin-disputas.png" alt="Panel de disputas" width="240"></td>
<td colspan="2"><b>10. Probar servicios.</b> Recorre el ciclo del escrow (crear, fondear, completar, aprobar, liberar, reembolsar, disputar) sin pasar por las pantallas. En live exige que la pasajera y el conductor tengan su wallet conectada.<br><img src="docs/screenshots/10-probar-servicios.png" alt="Probar servicios" width="480"></td>
</tr>
</table>

Las capturas del ciclo on-chain (reserva fondeada, viaje, liberación y disputa resuelta con sus transacciones en el explorer) se suman cuando estén cargadas las keys de Trustless Work y Cosmos Pay de testnet.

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
npm test                 # 87 tests unitarios y de flujo (mock y testnet con clientes de prueba)
npm run smoke:live       # chequeo live del deploy y de las cuentas de testnet
```

Resultado del 28/11/2026 sobre https://citypooling-stellar.vercel.app:

| Prueba | Resultado |
|---|---|
| Lint, typecheck, build y 87 tests (local y CI) | Pasan |
| Páginas principales y `GET /api/stellar/config` del deploy | Pasan (200, red testnet, emisor de USDC de testnet) |
| `PLATFORM_ADDRESS` cargada en el servidor | Pasa (cuenta de plataforma de la tabla) |
| Las 3 cuentas existen en testnet con XLM y trustline de USDC | Pasan |
| Selector de wallets en Chromium sobre producción | Pasa: lista Cosmos Pay Wallet, Varial (Freighter), xBull, Albedo, Rabet, LOBSTR y Hana, sin errores de consola |
| Recorrido de 10 pantallas en Chromium sobre producción (ver [Recorrido por la demo](#recorrido-por-la-demo)) | Pasa, sin errores de consola |
| Sin key, Trustless Work y Cosmos Pay responden un error que nombra la variable (no simulan) | Pasan (503) |
| Ciclo de escrow on-chain (reserva, fondeo, viaje, aprobación, liberación y disputa) | Pendiente: falta `TRUSTLESS_WORK_API_KEY` en Vercel y USDC en la cuenta del pasajero |
| Recarga con Cosmos Pay | Pendiente: falta una `COSMOS_PAY_API_KEY` de testnet (`dv_…`) válida |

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
