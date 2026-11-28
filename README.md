# citypooling-stellar-payments

Stellar payment layer for the CityPooling carpooling app, providing wallet connection, Trustless Work escrow, and Cosmos Pay USDC settlement. It handles the on-chain money flows that back carpool rides — letting users connect a Stellar wallet, hold ride payments in escrow until completion, and settle in USDC via Cosmos Pay.

Esta app es una réplica web de la UI de CityPooling con datos mock, hecha para el hackathon de Stellar.

- [docs/CONTEXTO_CITYPOOLING.md](docs/CONTEXTO_CITYPOOLING.md): qué es CityPooling, cómo maneja la plata hoy, cómo está construido y qué busca la integración. Empezá por acá.
- [docs/HANDOFF.md](docs/HANDOFF.md): qué implementar para Stellar, dónde lo llama la UI y el guion de la demo.
- [docs/PLAN_CLONACION_UI.md](docs/PLAN_CLONACION_UI.md): plan de trabajo de la demo (pantallas, fases y arquitectura).

## Correr la demo

```bash
npm install
npm run dev
```

Abrir http://localhost:3000. En desktop, el panel "Controles de demo" permite cambiar de rol (pasajero, conductor, admin) y reiniciar el estado. En mobile, ese panel se abre con el botón de la esquina superior derecha.

El estado de la demo se guarda en `localStorage`, así que sobrevive a recargas hasta que se reinicia.

```bash
npm test           # tests de servicios mock, fixtures y formato
npm run typecheck
npm run lint
```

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

1. Copiar `.env.example` a `.env.local` y poner `NEXT_PUBLIC_SERVICES=stellar`.
2. Sin API keys, la capa corre en modo mock (fallback por defecto, marcado en el panel de demo y en `/dev/servicios`). Con `TRUSTLESS_WORK_API_KEY` y `COSMOS_PAY_API_KEY` pasa a testnet.
3. Validar el ciclo completo en `/dev/servicios`, que recorre crear → fondear → completar → aprobar → liberar, más el camino de reembolso y el de disputa.

El ciclo de vida del escrow y los roles (pasajero aprueba, conductor recibe, CityPooling firma la liberación y resuelve disputas) están documentados en el plan.

## Stellar integration

The Stellar payment layer (wallet connect, Trustless Work escrow, Cosmos Pay
top-ups), its flow, role mapping, env vars, mock vs testnet mode, how to get a
Trustless Work API key and testnet USDC, and the Cosmos Pay status are documented
in English in [docs/STELLAR_INTEGRATION.md](docs/STELLAR_INTEGRATION.md).
