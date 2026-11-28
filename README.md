# citypooling-stellar-payments

Stellar payment layer for the CityPooling carpooling app, providing wallet connection, Trustless Work escrow, and Cosmos Pay USDC settlement. It handles the on-chain money flows that back carpool rides — letting users connect a Stellar wallet, hold ride payments in escrow until completion, and settle in USDC via Cosmos Pay.

Esta app es una réplica web de la UI de CityPooling con datos mock, hecha para el hackathon de Stellar.

**Demo en vivo: https://citypooling-stellar-payments.vercel.app**

Abrila desde el celular o en una ventana angosta. Corre live sobre Stellar testnet: la wallet es real (Varial/Freighter, xBull, Albedo, Cosmos Pay Wallet, …), los escrows son contratos de Trustless Work y las recargas son links de pago de Cosmos Pay. Es testnet: no se mueve dinero real. Los perfiles y viajes publicados son de ejemplo; reservas, escrows y disputas se crean on-chain desde la app.

- [docs/CONTEXTO_CITYPOOLING.md](docs/CONTEXTO_CITYPOOLING.md): qué es CityPooling, cómo maneja la plata hoy, cómo está construido y qué busca la integración. Empezá por acá.
- [docs/HANDOFF.md](docs/HANDOFF.md): qué implementar para Stellar, dónde lo llama la UI y el guion de la demo.
- [docs/PLAN_CLONACION_UI.md](docs/PLAN_CLONACION_UI.md): plan de trabajo de la demo (pantallas, fases y arquitectura).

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

La demo está en Vercel, en el proyecto `citypooling-stellar-payments`. El link público de arriba es el deploy de producción del proyecto. Para actualizarlo:

1. Tener la [CLI de Vercel](https://vercel.com/docs/cli) con una sesión iniciada (`npx vercel login`) en una cuenta con acceso al equipo de Vercel donde está el proyecto.
2. Pararse en `main` actualizado y con el árbol limpio: se publica lo que hay en la carpeta, incluidos los cambios sin commitear.
3. Correr los chequeos y desplegar a producción:

```bash
git checkout main && git pull
npm run lint && npm run typecheck && npm test
npx vercel deploy --prod
```

La primera vez en una máquina nueva, la CLI pregunta a qué proyecto vincular la carpeta: elegí el proyecto existente `citypooling-stellar-payments`. El vínculo queda en `.vercel/`, que está en `.gitignore`.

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
