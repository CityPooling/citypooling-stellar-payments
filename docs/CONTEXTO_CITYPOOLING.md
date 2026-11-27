# Contexto: CityPooling y la integración con Stellar

Documento para quien se suma al proyecto del hackathon (mentor, jurados, equipo) y necesita entender qué es CityPooling, cómo maneja la plata hoy y qué cambia con Stellar. El plan de trabajo de la demo está en [PLAN_CLONACION_UI.md](PLAN_CLONACION_UI.md).

## Qué es CityPooling

CityPooling es una app argentina de carpooling **dentro de comunidades cerradas**: universidades, empresas y otras organizaciones. Solo pueden viajar juntos los miembros de una misma comunidad ("círculo de confianza"), lo que baja la barrera de subirse al auto de alguien que no conocés.

- **Conductores** publican viajes: únicos o **rutinas** (viajes que se repiten, con ida y vuelta).
- **Pasajeros** buscan viajes publicados en su comunidad y envían una petición para sumarse, eligiendo su punto de subida y de bajada.
- El conductor **acepta o rechaza** cada petición.
- Al terminar el viaje, el pasajero le **paga su parte de los gastos** al conductor, y ambos se califican.

El precio no es una tarifa de taxi: es un reparto de costos por kilómetro entre quienes viajan. CityPooling cobra una **comisión de servicio** sobre cada reserva (10% por defecto, configurable), que algunas comunidades bonifican total o parcialmente.

## Cómo funciona la plata hoy

Todo el dinero vive como **saldo interno** de cada usuario, guardado en Firestore. CityPooling custodia ese dinero y lo mueve entre usuarios.

### Saldos de un usuario

| Concepto en la app | Qué es |
|---|---|
| Saldo disponible | Lo que se puede usar para reservar. Incluye el saldo de regalo |
| Saldo de regalo | Saldo promocional (referidos, bonificaciones). Se usa para viajar pero no se puede extraer |
| Saldo congelado (`blockedBalance`) | Plata reservada por una petición en curso, o pendiente de liquidar al conductor |
| Saldo total | Disponible + congelado |

### Ciclo de vida de un pago

Cada reserva genera un documento de pago dentro del viaje (`viajes/{id}/payments`), con estos estados:

```
BOOKED ──(el viaje se activa)──▶ SECURITY_PERIOD ──(pasan N horas)──▶ PAID_TO_DRIVER
   │                                   │
   ├──▶ REFUNDED  (rechazo o cancelación)
   ├──▶ PENALIZED (cancelación tardía, menos de 30 min antes de salir)
   └──────────────────────────────────▶ IN_CONFLICT (la liquidación lo saltea)
```

1. **Reserva.** Al enviar la petición, el total (costo del viaje + comisión) pasa de disponible a congelado. La pantalla lo dice explícitamente: "Reservas con saldo en cuenta que al finalizar el viaje se le transfieren al conductor".
2. **Rechazo o cancelación.** El monto vuelve a disponible (`REFUNDED`). Si el pasajero cancela con menos de 30 minutos de anticipación, se aplica una penalidad (`PENALIZED`).
3. **Viaje activo.** Cuando el conductor arranca el viaje, los pagos pasan a `SECURITY_PERIOD` y se encola una tarea de liquidación.
4. **Período de seguridad.** Es una ventana de N horas (Remote Config `trip_security_period_hours`) durante la cual el pago todavía no se liquida. Funciona como una **aprobación automática diferida**.
5. **Liquidación.** Al vencer la ventana, `settleTripFundsV2` descongela el saldo del pasajero, acredita al conductor y marca el pago como `PAID_TO_DRIVER`.

### Carga y extracción

- **Cargar saldo:** link de pago de **MercadoPago** generado por una Cloud Function (`createPaymentLink`). El webhook de MercadoPago acredita el saldo.
- **Extraer:** el usuario pide una extracción a su alias bancario. Ese monto queda congelado hasta que el equipo lo transfiere y la marca como completada (`completeWithdrawal`). Es un proceso **manual**.

### Disputas: lo que falta

El estado `IN_CONFLICT` existe en el backend y la liquidación lo respeta (no le paga al conductor un pago en conflicto). Pero:

- **No hay forma de abrir un conflicto desde la app.** Hoy un problema se reporta por soporte (tickets o chat con Intercom) y el equipo interviene a mano.
- **No hay flujo de resolución:** ni reparto parcial entre las partes, ni registro de quién decidió qué.
- **Todo depende de confiar en CityPooling** como custodio del dinero y como árbitro.

## Cómo está construido

| Pieza | Tecnología | Repo |
|---|---|---|
| App mobile (iOS, Android y web) | Flutter, originado en FlutterFlow; unos 1.200 archivos Dart | `CityPooling/CityPooling-App` |
| Backend | Firebase: Cloud Functions en Node 22, Firestore, Auth, Storage, Remote Config y Cloud Tasks | `CityPooling/CityPooling-Backend` |
| Pagos | MercadoPago (links de pago + webhook) | dentro del backend |
| Identidad | Didit (validación de DNI) | |
| Mapas y búsqueda | Google Maps, Places y Directions; Algolia | |
| Soporte | Intercom (Fin AI) | |
| Analítica | Mixpanel, Firebase Analytics y Crashlytics | |
| Deep links | Branch | |
| Design System | Tokens CSS y componentes React extraídos de la app | `CityPooling Design System` (local) |

Piezas de pagos en el backend (`functions/src/`):

- `services/payments/settleTripFundsV2.js`: liquidación del viaje al conductor.
- `services/trips/markTripAsActiveService.js`: pasa los pagos a período de seguridad y encola la liquidación.
- `services/trips/tripRefundHelper.js`: reembolsos.
- `services/payments/mercadopagoService.js`, `cloud_functions/api/paymentWebHook.js`: cargas.
- `services/payments/withdrawalRequestService.js`, `completeWithdrawalService.js`: extracciones.
- `constants/tripPaymentStatus.js`: estados del pago.

## Objetivo de la integración con Stellar

**Reemplazar el saldo congelado que custodia CityPooling por un escrow on-chain en USDC, y sumar un flujo de disputas con resolución transparente.**

La app ya funciona como un escrow, pero off-chain y basado en confianza. Stellar no inventa un flujo nuevo: lleva a un contrato lo que hoy es un número en nuestra base de datos.

### Qué se mapea a qué

| Hoy (off-chain) | Con Stellar |
|---|---|
| Saldo disponible en Firestore | USDC en la wallet Stellar del usuario |
| Carga con MercadoPago | Recarga de USDC con Cosmos Pay |
| Extracción manual a alias bancario | Retiro u off-ramp de USDC |
| `BOOKED` (saldo congelado) | Escrow creado y fondeado (Trustless Work) |
| `REFUNDED` | Reembolso del escrow al pasajero |
| `SECURITY_PERIOD` | Escrow con el viaje marcado como completado, esperando la aprobación del pasajero (o la aprobación automática al vencer la ventana) |
| `PAID_TO_DRIVER` | Liberación del escrow al conductor, con la comisión para CityPooling |
| `IN_CONFLICT` (sin flujo) | Disputa abierta en el escrow, resuelta por CityPooling como *dispute resolver*, con reparto entre las partes registrado on-chain |

### Roles en el escrow (Trustless Work)

| Rol | Quién |
|---|---|
| Approver (aprueba el servicio) | Pasajero |
| Service provider y receiver (presta el servicio y cobra) | Conductor |
| Release signer | CityPooling |
| Dispute resolver | CityPooling |
| Platform address (cobra la comisión) | CityPooling |

### Qué gana cada uno

- **Pasajero:** su plata no la tiene CityPooling sino un contrato verificable. Si algo sale mal, abre una disputa desde la app en vez de escribirle a soporte.
- **Conductor:** el cobro está garantizado por el escrow desde que acepta la reserva, y la liquidación es inmediata al aprobarse.
- **CityPooling:** deja de custodiar fondos de terceros, automatiza la extracción (hoy manual) y la resolución de conflictos queda auditable.

### Alcance de la demo del hackathon

- Web en vista mobile, con todos los datos mock (sin Firebase).
- Flujos: buscar y reservar (crear y fondear el escrow), viaje activo y fin (completar, aprobar y liberar), billetera (saldo, recarga, historial con tx hash) y disputas (abrir, seguir y resolver desde un panel de admin).
- Red: Stellar testnet.
- La app de producción no se toca: si la demo valida la idea, la integración real se haría en el backend (reemplazando la custodia en Firestore) y en la app Flutter.

### Preguntas abiertas para la integración real

1. ¿El escrow se fondea al enviar la petición (como hoy) o cuando el conductor acepta? Fondear al enviar implica crear y reembolsar escrows por cada petición rechazada.
2. ¿Cómo se traduce el período de seguridad? Opciones: aprobación automática firmada por CityPooling al vencer la ventana, o liberación solo con la aprobación explícita del pasajero.
3. ¿Penalidades por cancelación tardía? Requieren un reparto parcial del escrow sin disputa.
4. ¿Rutinas? Un escrow por viaje o uno por semana con varios hitos (milestones).
5. Onboarding: ¿wallet propia del usuario o wallet custodiada o embebida para quien no conoce cripto?
6. Moneda: los usuarios piensan en pesos. ¿Se muestra USDC, pesos o ambos?
