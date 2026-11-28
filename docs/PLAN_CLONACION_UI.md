# Plan: clonación de UI de CityPooling-App para la demo Stellar

Contexto del producto, de cómo funcionan hoy los pagos y del objetivo de la integración: [CONTEXTO_CITYPOOLING.md](CONTEXTO_CITYPOOLING.md).

## Decisiones tomadas

| Tema | Decisión |
|---|---|
| Stack | **Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4**, sobre Node. Casi todo son client components (estado mock en el navegador y wallet en extensión) |
| Plataforma | Web en vista mobile (marco de celular en desktop), deploy en Vercel |
| Flujos | Reservar viaje · Viaje activo y fin · Billetera y pagos · Reseña y disputas |
| Disputas | CityPooling actúa como árbitro, con una pantalla de admin que resuelve |
| Datos | 100% mock, sin Firebase ni backend |
| Referencia visual | Capturas reales de la app + código Dart + Design System (ver abajo) |

## Hallazgo clave: la app ya tiene un "escrow" off-chain

Las capturas muestran que el modelo de pago actual ya funciona como un escrow:

- Al enviar la petición, el saldo se **reserva**: "Total a reservar", y "Reservas con saldo en cuenta que al finalizar el viaje se le transfieren al conductor" (`Send_request_2.jpg`).
- En Saldo existen **"Saldo congelado"** y el aviso "Tenés saldo reservado por una solicitud en curso" (`Saldo.jpg`).

**Consecuencia:** Stellar no inventa un flujo nuevo, sino que reemplaza el saldo congelado en nuestra base de datos por un escrow on-chain en USDC. Eso le da fuerza al pitch ("lo que hoy custodiamos nosotros pasa a custodiarlo un contrato") y reduce la UI nueva: las pantallas existentes ganan un estado on-chain en vez de ser reemplazadas.

| Concepto actual | Equivalente Stellar |
|---|---|
| Saldo disponible | USDC en la wallet del usuario |
| Total a reservar / saldo congelado | Escrow fondeado (Trustless Work) |
| "Al finalizar se transfiere al conductor" | Liberación del escrow |
| Cargar saldo (MercadoPago) | Recarga de USDC (Cosmos Pay) |
| Extraer | Retiro / off-ramp |
| (no existe) | Disputa → resolución de CityPooling |

## Fuentes para replicar la UI

1. **Capturas** (fidelidad visual): `OneDrive/CityPooling/Claude/CityPooling Genérico/02_Producto/Capturas_de_Pantalla/Screenshots_Crudas/`.
2. **Design System** (tokens y componentes React): `../CityPooling Design System/` (tokens CSS, `TripCard.jsx`, `RouteRow.jsx`, `ui_kits/app/`).
3. **Código Dart** (copy, estados y casos borde que no aparecen en las capturas): `../CityPooling-App/lib/pages/...`.

Hay dos generaciones visuales en las capturas: las viejas (oct, nav inferior oscura de 5 tabs) y las nuevas (nov, nav clara de 4 tabs: **Viajar · Chats · Saldo · Perfil**). **Usamos la nueva** (`Home.jpg`, `Saldo.jpg`, `Send_request(2_option).jpeg`). De las viejas tomamos solo el contenido de pantallas que no tienen versión nueva (Search_trip, Trips_details, Mi_trips).

**Privacidad:** las capturas tienen nombres, caras, patentes y direcciones reales. Se usan **solo como referencia de diseño**: no se commitean al repo ni aparecen en la demo. Todos los usuarios, fotos (avatares generados o ilustraciones), patentes y direcciones de los mocks son ficticios.

## Arquitectura: el punto de enganche del mentor

```
src/
  app/                    # rutas Next (una por pantalla)
  components/             # UI portada del DS
  domain/                 # tipos: Trip, Booking, Escrow, Transaction, Dispute, User
  services/
    interfaces.ts         # WalletService, EscrowService, PaymentsService, DisputeService
    mock/                 # implementación mock (la de hoy)
    stellar/              # vacío: acá trabaja el mentor
    index.ts              # elige mock|stellar con NEXT_PUBLIC_SERVICES=mock
  mocks/fixtures/*.json   # usuarios, comunidades, viajes, transacciones
  store/                  # estado de la demo (zustand + localStorage)
```

**Regla:** ninguna pantalla importa mocks directamente. Todo pasa por `services/`. El mentor implementa las interfaces en `services/stellar/` y cambia una variable de entorno; las pantallas no se tocan.

Interfaces (borrador, a validar con el mentor):

- `WalletService`: `connect()`, `getAddress()`, `getBalance()` (USDC).
- `EscrowService`: `create(booking)`, `fund(escrowId)`, `markCompleted(escrowId)`, `approve(escrowId)`, `release(escrowId)`, `getStatus(escrowId)`.
- `PaymentsService`: `topUp(amount)` (Cosmos Pay), `withdraw()`, `listTransactions()`.
- `DisputeService`: `open(escrowId, reason, evidence)`, `get(id)`, `resolve(id, split)` (solo admin).

Cada operación mock devuelve un `txHash` simulado y un delay, para que la UI ya tenga los estados "firmando", "confirmando" y "listo", y el link al explorer.

## Ciclo de vida del dinero

```
Pasajero "Sumarse al viaje" → Detalles de la reserva → "Enviar petición" = crear + fondear escrow
   → conductor acepta (si rechaza: reembolso del escrow)
   → viaje activo → "Viaje finalizado" → pasajero aprueba (o se aprueba solo a las X hs) → se libera al conductor
                                       ↘ cualquiera abre disputa → admin CityPooling resuelve el reparto → se libera
```

Pregunta para el mentor: ¿el escrow se fondea al enviar la petición (como el "reservar" de hoy) o recién cuando el conductor acepta? Hoy la app reserva al enviar.

Los roles mapean a Trustless Work así: el pasajero aprueba, el conductor presta el servicio y recibe, y CityPooling es quien resuelve disputas. El mentor lo confirma.

## Pantallas incluidas

| # | Pantalla demo | Rol | Captura de referencia | Fuente en CityPooling-App |
|---|---|---|---|---|
| 1 | Home: calendario semanal, toggle conductor/pasajero, accesos rápidos | ambos | `Home.jpg`, `Home_con_rutina.jpg` | `pages/home/home/` |
| 2 | Buscar viajes publicados | pasajero | `Search_trip.jpg`, `Search_trip_Sofia.jpg` | `pages/buscar_conductor/` |
| 3 | Propuesta de viaje (mapa, conductor, "Sumarse al viaje") | pasajero | `Send_request(2_option).jpeg`, `Send_request.jpg` | `enviar_peticion/enviar_peticion_con_logica/` |
| 4 | Detalles de la reserva, **con paso de escrow y wallet** | pasajero | `Send_request_2.jpg` | `enviar_peticion/review_request_price/`, `detalles_calculo_pago/` |
| 5 | Tus viajes (Próximos / Historial) | ambos | `Mi_trips.jpg` | `pages/home/scheduled_trips/` |
| 6 | Detalle del viaje del conductor: pasajeros, aceptar, **estado del escrow por pasajero** | conductor | `Trips_details.jpg` | `viaje_detalles/trip_details_bottom_sheet/`, `confirmar_pasajero/` |
| 7 | Viaje activo: timeline de subidas y bajadas | ambos | `Trip_details_finalizado.jpg` (timeline) | `pages/viaje_activo/` |
| 8 | Fin de viaje, **con aprobación y liberación** | ambos | sin captura | `pages/trip_ending/` |
| 9 | Reseña, **con botón "Tuve un problema"** | ambos | sin captura | `pages/review/` |
| 10 | Saldo: disponible / **en escrow** / total, Cargar, Extraer, **wallet Stellar** | ambos | `Saldo.jpg` | `pages/pago/`, `components/payments_info/` |
| 11 | Cargar saldo (USDC) | ambos | sin captura | `pago/recharge_balance/` |
| 12 | Historial y detalle de transacción, **con tx hash** | ambos | sin captura | `payments_info/transaction_detail_bottom_sheet.dart` |
| 13 | **Abrir disputa** (motivo, evidencia, monto) | ambos | nueva | base visual en `bug_report/support_submit_ticket/` |
| 14 | **Estado de disputa** | ambos | nueva | base visual en `bug_report/support_ticket_details/` |
| 15 | **Admin: cola de disputas y resolución** | admin | nueva | nueva |
| — | Selector de rol y botón "reiniciar demo" | demo | — | nuevo (reemplaza el login) |

Lo que está en **negrita** es UI nueva o modificada para Stellar. Para las pantallas sin captura, la UI sale del Dart y del DS; si conseguimos capturas de fin de viaje, reseña, recarga e historial, mejor.

## Detalles de UI

- **Mapas:** Leaflet + OpenStreetMap con una polilínea fija por viaje (gratis, sin API key, se ve real). Pines como los de la app: origen azul con "play", destino verde con bandera.
- **Nav inferior:** Viajar · Chats · Saldo · Perfil. Chats y Perfil quedan visibles pero deshabilitados (o con un estado vacío).
- **Elementos que se quitan:** badge de notificaciones, FAB de regalos, "Mis beneficios" e "Invitá amigos" en Saldo (o se muestran sin acción).
- **Formato:** `$1.200` en pesos, `18:30`, voseo y sentence case, según `DESIGN_SYSTEM.md`.

## Pantallas omitidas

Login, registro y onboarding (los reemplaza el selector de rol), validación de identidad (Didit), documentación del conductor, comunidades, chat, notificaciones, creación de rutinas y viajes (los viajes vienen sembrados), invitar pasajeros por QR, referidos, beneficios, parking, calc pool, soporte con Intercom, deuda límite y penalidades.

## Fases

| Fase | Entregable | Responsable |
|---|---|---|
| 0 | Scaffold Next + Tailwind, tokens y fuentes del DS, marco mobile, nav inferior, selector de rol | nosotros |
| 1 | `domain/`, `services/interfaces.ts`, mocks y fixtures ficticios, store | nosotros (revisión del mentor) |
| 2 | Pantallas 1 a 4 (búsqueda y reserva con escrow) | nosotros |
| 3 | Pantallas 5 a 9 (tus viajes, conductor, viaje activo, cierre, reseña) | nosotros |
| 4 | Pantallas 10 a 12 (saldo y wallet) | nosotros |
| 5 | Pantallas 13 a 15 (disputas y admin) | nosotros |
| 6 | Deploy en Vercel + `HANDOFF.md` para el mentor (qué implementar y dónde) | nosotros |
| 7 | Implementación de `services/stellar/` | mentor |

**Estado:** las fases 0 a 6 están completas. El deploy en Vercel queda listo para hacer (ver [HANDOFF.md](HANDOFF.md)). La fase 7 (implementación de `services/stellar/`) la entregó Leo en el PR #2.

Recomendación original: entregar la **fase 1 cuanto antes**, para que el mentor arranque en paralelo contra las interfaces mientras terminamos las pantallas.

## Preguntas abiertas

1. ~~¿Next.js o Vite?~~ Decidido: Next.js.
2. Moneda en la UI: ¿solo USDC, o ARS con su equivalente en USDC? (la app hoy muestra `$` en pesos)
3. ¿El escrow se fondea al enviar la petición o cuando el conductor acepta?
4. ¿Testnet de Stellar para la demo? (asumimos que sí)
5. ¿Fecha de entrega del hackathon y fecha en que el mentor necesita la base?
6. ¿Hay capturas de fin de viaje, reseña, recarga e historial de transacciones?
