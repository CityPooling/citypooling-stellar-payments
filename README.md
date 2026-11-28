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
    stellar/              # a implementar: hoy todos los métodos tiran "no implementado"
    index.ts              # elige la implementación con NEXT_PUBLIC_SERVICES
```

Las pantallas solo hablan con `services`, nunca con los mocks. Para integrar:

1. Implementar las cuatro interfaces de `src/services/interfaces.ts` en `src/services/stellar/`.
2. Copiar `.env.example` a `.env.local` y poner `NEXT_PUBLIC_SERVICES=stellar`.
3. Validar el ciclo completo en `/dev/servicios`, que recorre crear → fondear → completar → aprobar → liberar, más el camino de reembolso y el de disputa.

El ciclo de vida del escrow y los roles (pasajero aprueba, conductor recibe, CityPooling resuelve disputas) están documentados en el plan.
