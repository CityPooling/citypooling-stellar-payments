# Handoff: integrar Stellar en la demo

Mapa de la demo para quien integra o presenta: qué pantalla llama a qué servicio, cómo validar y el guion para mostrarla.

- La implementación de Stellar (Trustless Work, Stellar Wallets Kit y Cosmos Pay) está en `src/services/stellar/` y se documenta en [STELLAR_INTEGRATION.md](STELLAR_INTEGRATION.md).
- Contexto del producto y del objetivo: [CONTEXTO_CITYPOOLING.md](CONTEXTO_CITYPOOLING.md).

## 1. Arranque

```bash
npm install
cp .env.example .env.local
npm run dev          # http://localhost:3000
npm test             # tests de servicios mock y flujos
```

Para usar la capa Stellar: `NEXT_PUBLIC_SERVICES=stellar` en `.env.local`. Sin API keys corre con su propio backend mock; con `TRUSTLESS_WORK_API_KEY` va a testnet.

## 2. Contrato de los servicios

Las pantallas solo usan las cuatro interfaces de [src/services/interfaces.ts](../src/services/interfaces.ts). La implementación mock en [src/services/mock/index.ts](../src/services/mock/index.ts) es la especificación ejecutable: cada método valida el estado del escrow antes de operar y los tests en `mock-services.test.ts` describen el comportamiento esperado.

| Método | Qué hace en la demo | Equivalente esperado |
|---|---|---|
| `wallet.connect()` | Conecta la wallet del usuario activo | Stellar Wallets Kit (Freighter, xBull, Albedo…) |
| `wallet.getConnection()` | Sincrónico. Lo usa la UI para saber si pedir conexión | Estado cacheado del kit |
| `wallet.getBalance(address)` | Saldo USDC | Horizon: balance del trustline USDC |
| `escrow.create({ booking, passengerAddress, driverAddress })` | Al enviar la petición | Deploy de un escrow single-release con los roles de abajo |
| `escrow.fund(id)` | El pasajero deposita el total | Fund escrow, firmado por el pasajero |
| `escrow.markCompleted(id)` | El conductor finaliza el viaje | Cambiar el estado del milestone, firmado por el conductor |
| `escrow.approve(id)` | El pasajero confirma el viaje | Aprobar el milestone, firmado por el pasajero |
| `escrow.release(id)` | Inmediatamente después de aprobar | Release funds, firmado por el release signer (CityPooling) |
| `escrow.refund(id)` | Petición rechazada, cancelada o no respondida al iniciar el viaje | Devolución al pasajero (ver pregunta 2) |
| `disputes.open(input)` | "Tuve un problema" | Dispute escrow, firmado por pasajero o conductor |
| `disputes.resolve(input)` | Panel de admin | Resolve dispute, firmado por el dispute resolver, con el reparto |
| `payments.topUp(address, amount)` | Pantalla Cargar | Cosmos Pay |
| `payments.withdraw(address, amount)` | Pantalla Extraer | Pago USDC u off-ramp |
| `payments.listTransactions(address)` | Movimientos en Saldo | Horizon (pagos de la cuenta) o un índice propio |

**Roles del escrow** (`EscrowRoles` en `src/domain/types.ts`):

| Rol | Quién |
|---|---|
| approver | pasajero |
| serviceProvider, receiver | conductor |
| releaseSigner, disputeResolver, platformAddress | CityPooling |

**Monto:** `amount` es el total que deposita el pasajero (costo del viaje + comisión); `platformFee` es la comisión que se queda CityPooling al liberar. Al resolver una disputa, `passengerAmount + driverAmount` es como máximo `amount - platformFee`; la plataforma conserva el resto.

**Contrato de retorno:** las operaciones que escriben devuelven `TxResult<T>` con `txHash` y `explorerUrl`. La UI muestra ese hash en cada paso del modal de progreso y en el historial.

## 3. Dónde llama la UI a cada servicio

Toda la orquestación está en [src/data/actions.ts](../src/data/actions.ts). Cada flujo es una lista de pasos que el modal `TxProgress` ejecuta en orden, con reintento desde el paso que falló.

| Flujo | Pantalla | Pasos |
|---|---|---|
| `requestSeatSteps` | Propuesta de viaje → Detalles de la reserva | connect (si hace falta) → create → fund |
| `refundBookingSteps` | Conductor rechaza / pasajero cancela | refund |
| `startTripSteps` | Conductor: Empezar viaje | refund de peticiones sin responder → viaje en curso |
| `finishTripSteps` | Conductor: Finalizar viaje | markCompleted por cada pasajero |
| `confirmTripSteps` | Pasajero: Fin del viaje | approve → release |
| `openDisputeSteps` | Tuve un problema (pasajero o conductor) | disputes.open |
| `resolveDisputeSteps` | Admin: Revisar disputa | disputes.resolve |
| `topUpSteps` / `withdrawSteps` | Saldo | payments |

Las firmas que en la realidad hace otro actor (por ejemplo, el release signer al liberar) hoy se disparan desde el cliente del pasajero. En la integración real esas firmas de CityPooling deberían salir de un backend; para la demo alcanza con una cuenta de CityPooling en testnet.

## 4. Validar la integración

1. `/dev/servicios` recorre el ciclo completo, el reembolso y la disputa llamando a los servicios directamente.
2. Después, el guion de la demo (abajo) pasa por todas las pantallas.

## 5. Guion de la demo (unos 4 minutos)

El panel "Controles de demo" cambia entre pasajera (Valentina), conductor (Martín) y admin (CityPooling). "Reiniciar demo" vuelve al estado inicial.

1. **Valentina · Saldo.** Conectar la wallet. Mostrar el saldo en USDC y los movimientos con su hash.
2. **Valentina · Reserva.** Viajar → "¿A dónde vas hoy?" → viaje de Martín de mañana → **Sumarse al viaje** → "¿Cómo funciona el pago?" → **Enviar petición de viaje**. El modal crea y fondea el escrow; cada paso muestra su transacción. En Saldo aparece el monto "En escrow".
3. **Martín · Conductor.** Tus viajes → viaje de mañana. Hay dos peticiones con fondos en escrow: Valentina y Joaquín (sembrada). **Aceptar** las dos → **Empezar viaje** → **Finalizar viaje**. Cada escrow pasa a "Esperando aprobación".
4. **Valentina · Fin del viaje.** Inicio → su reserva → **Confirmar viaje y liberar pago** → calificar → el escrow le paga a Martín al instante (se ve en el Saldo de Martín).
5. **Martín · Disputa.** En el viaje, Joaquín sigue esperando aprobación → **Reportar** → "El pasajero no se presentó" → **Abrir disputa**. El escrow queda congelado.
6. **Admin · Resolución.** Disputas → la de Martín con Joaquín → **Todo al conductor** → **Resolver y repartir fondos**. Mostrar el reparto y la transacción. Hay además una disputa sembrada (Joaquín con Lucía) para mostrar un reparto parcial.

## 6. Deploy

La demo está publicada en **https://citypooling-stellar-payments.vercel.app** (Vercel, modo mock). Cómo actualizarla, pasarla a testnet o volver atrás: sección "Deploy de la demo" del [README](../README.md#deploy-de-la-demo).

## 7. Preguntas abiertas

1. ¿Se fondea al enviar la petición (como hoy) o cuando el conductor acepta?
2. **Reembolsos en testnet.** Trustless Work no tiene reembolso directo de un escrow fondeado, y `services/stellar` tira un error explicándolo. En testnet, rechazar o cancelar una reserva fondeada (y empezar un viaje con peticiones sin responder) va a fallar hasta que `refundBookingSteps` use el camino de disputa resuelta 100% a favor del pasajero. En modo mock funciona.
3. ¿El período de seguridad de la app actual (aprobación automática a las N horas) se modela como una aprobación firmada por CityPooling?
4. Onboarding: ¿wallet propia o embebida para usuarios que no conocen cripto?
