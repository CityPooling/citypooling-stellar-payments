# Stellar payment layer

This document describes the Stellar payment integration for the CityPooling demo:
wallet connection, Trustless Work single-release escrow, and Cosmos Pay USDC
settlement. It is written in English (the rest of the product docs are in
Spanish, per the scaffold convention). The product context is in
[CONTEXTO_CITYPOOLING.md](CONTEXTO_CITYPOOLING.md).

## Overview

The scaffold defines four service interfaces in `src/services/interfaces.ts`
(`WalletService`, `EscrowService`, `PaymentsService`, `DisputeService`). Screens
only ever talk to `services`, never to a concrete implementation. The
implementation is picked at load time by `NEXT_PUBLIC_SERVICES`:

- `mock` (default): the in-browser simulation that ships with the scaffold.
- `stellar`: the implementation added here, in `src/services/stellar/`.

Inside `stellar` mode each provider decides at runtime whether it runs against
Stellar testnet (real) or an in-memory mock, based on whether its server-side API
key is present. No key means mock, and that is the automatic fallback. The mode
is surfaced three ways: a `mode` field in config and payment responses, a console
warning on first use, and an indicator in the demo panel plus a banner on
`/dev/servicios`.

```
NEXT_PUBLIC_SERVICES=mock     -> scaffold mock (unchanged)
NEXT_PUBLIC_SERVICES=stellar  -> src/services/stellar/
    TRUSTLESS_WORK_API_KEY set -> escrow on testnet, otherwise MOCK
    COSMOS_PAY_API_KEY set     -> top-up links on testnet, otherwise MOCK
```

## Architecture

Every escrow write in Trustless Work is a two-phase flow: the server builds an
unsigned transaction (XDR), the wallet signs it, and the signed XDR is submitted.
The API key must stay on the server, so the browser never calls Trustless Work or
Cosmos Pay directly.

```
Screen / /dev/servicios
   |  (await services.escrow.create / fund / ...)
   v
src/services/stellar/*-service.ts   (orchestrator + store projection)
   |                         |
   |  testnet                |  sign
   v                         v
HttpTrustlessWorkClient   Stellar Wallets Kit (browser extension)
   |  POST /api/stellar/tw
   v
RestTrustlessWorkClient (server, x-api-key)  ->  https://dev.api.trustlesswork.com
```

- In `mock` mode the orchestrator never hits the network: it keeps the domain
  projection in the zustand store (balances, escrow events, transactions) exactly
  like the scaffold mock, so the screens render identically. The in-memory
  `MockTrustlessWorkClient` and a pass-through mock wallet exercise the same
  two-phase shape when driven in tests.
- In `testnet` mode the orchestrator additionally prepares, signs, and submits the
  real transaction before projecting the result into the store. The on-chain
  escrow contract is the source of truth; the in-app balances remain a local demo
  projection for display (see Open items).

Key files:

| File | Role |
| --- | --- |
| `config.ts` | Server config (reads secrets) and public config (`/api/stellar/config`) |
| `roles.ts` | CityPooling actors to Trustless Work roles |
| `rating.ts` | Pure rating policy (high rating releases, low rating can dispute) |
| `trustless-work/` | Client interface, REST client (server), mock client, HTTP proxy, factory |
| `payments/` | Cosmos Pay provider interface, REST provider, mock, HTTP proxy, factory |
| `wallet.ts` | Low level signer: Stellar Wallets Kit (real) and mock |
| `runtime.ts` | Picks testnet vs mock clients from the fetched public config |
| `escrow-service.ts`, `dispute-service.ts`, `payments-service.ts`, `wallet-service.ts` | The four scaffold interfaces |
| `src/app/api/stellar/{config,tw,cosmos-pay}/route.ts` | Server routes that hold the keys |

## Flow

```mermaid
sequenceDiagram
    actor P as Passenger (rider)
    participant UI as Screen
    participant S as services.escrow
    participant API as /api/stellar/tw
    participant TW as Trustless Work
    participant W as Stellar Wallets Kit
    actor D as Driver
    actor C as CityPooling

    P->>UI: Send request (booking)
    UI->>S: create(booking)
    S->>API: deploySingleRelease(payload)
    API->>TW: POST /deployer/single-release
    TW-->>S: unsignedTransaction + contractId
    S->>W: signTransaction(xdr)
    W-->>S: signedXdr
    S->>API: sendTransaction(signedXdr)
    API->>TW: POST /helper/send-transaction
    S-->>UI: escrow "creado"

    P->>UI: Fund
    UI->>S: fund(escrowId)
    Note over S,TW: prepare -> sign -> submit (passenger signs)
    S-->>UI: escrow "fondeado"

    D->>UI: Trip done
    UI->>S: markCompleted(escrowId)
    Note over S,TW: driver signs change-milestone-status

    P->>UI: Rate trip
    alt good rating
        UI->>S: approve then release
        Note over S,TW: passenger approves, CityPooling release signer releases
        S-->>UI: escrow "liberado" (driver paid, platform fee kept)
    else low rating (optional)
        UI->>S: openDispute
        C->>UI: resolve split
        Note over S,TW: CityPooling dispute resolver distributes funds
        S-->>UI: escrow "resuelto"
    end
```

Escrow lifecycle (scaffold statuses to Trustless Work actions):

```mermaid
stateDiagram-v2
    [*] --> creado: create (deploy)
    creado --> fondeado: fund
    creado --> reembolsado: refund (unfunded)
    fondeado --> completado: markCompleted
    fondeado --> reembolsado: refund (dispute path on testnet)
    completado --> aprobado: approve
    aprobado --> liberado: release
    fondeado --> en_disputa: dispute
    completado --> en_disputa: dispute
    aprobado --> en_disputa: dispute
    en_disputa --> resuelto: resolve
    liberado --> [*]
    resuelto --> [*]
    reembolsado --> [*]
```

## Role mapping

| Trustless Work role | CityPooling actor | Signs |
| --- | --- | --- |
| approver | Passenger (rider) | fund, approve |
| serviceProvider | Driver | markCompleted |
| receiver | Driver | (receives on release) |
| releaseSigner | CityPooling (platform) | release |
| disputeResolver | CityPooling (platform) | resolve |
| platformAddress | CityPooling (platform) | (collects the fee) |

Note on `releaseSigner`: the original brief suggested the rider as release signer
(non custodial). The scaffold docs (`docs/CONTEXTO_CITYPOOLING.md`) instead model
CityPooling as the release signer, which matches the current "security period"
(a deferred automatic approval signed by the platform). Per the task instruction
to follow the docs when they differ from the brief, this integration uses
CityPooling as the release signer and dispute resolver. Changing it is a one line
edit in `roles.ts`.

Platform fee: in the scaffold domain the fee is an absolute USDC amount
(`booking.serviceFee`). Trustless Work expects `platformFee` as a percentage,
deducted at release alongside a fixed 0.3 percent protocol fee. The escrow service
builds the Trustless Work payload with `platformFee = serviceFee / amount * 100`
and keeps the absolute value for the in-app projection.

## Environment variables

Copy `.env.example` to `.env.local`. Secrets are server only. Never prefix a
secret with `NEXT_PUBLIC_`.

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SERVICES` | public | `mock` or `stellar` |
| `NEXT_PUBLIC_STELLAR_NETWORK` | public | `testnet` (only testnet is intended) |
| `TRUSTLESS_WORK_API_KEY` | server | Trustless Work key. Absent means escrow runs in mock |
| `TRUSTLESS_WORK_API_URL` | server | Default `https://dev.api.trustlesswork.com` |
| `PLATFORM_ADDRESS` | server | CityPooling G address (release signer, dispute resolver, fee collector) |
| `DISPUTE_RESOLVER_ADDRESS` | server | Defaults to `PLATFORM_ADDRESS` |
| `PLATFORM_FEE_PCT` | server | Platform fee percentage (for example 10 for 10 percent) |
| `USDC_CODE`, `USDC_ISSUER` | server | Trustline. Default is the testnet USDC issuer |
| `COSMOS_PAY_API_KEY` | server | Cosmos Pay key (`dv_` testnet, `prod_` mainnet). Absent means top-up runs in mock |
| `COSMOS_PAY_API_URL` | server | Default `https://api.cosmospay.lat/cosmos-api/v1` |
| `COSMOS_PAY_CHECKOUT_URL` | server | Default `https://payments.cosmospay.lat` |
| `COSMOS_PAY_DESTINATION` | server | Merchant destination. Defaults to `PLATFORM_ADDRESS` |

## Mock vs testnet

- The default is mock. The whole `/dev/servicios` cycle (create, fund, complete,
  approve, release, plus refund and dispute) runs with no keys and no wallet,
  clearly flagged as mock.
- Set `TRUSTLESS_WORK_API_KEY` (and `PLATFORM_ADDRESS`) to move the escrow layer to
  testnet. Set `COSMOS_PAY_API_KEY` (a `dv_` key) to create real USDC payment
  links. The two are independent: you can run escrow on testnet and top-ups on
  mock, or any combination.
- Testnet operations require a connected wallet that is the expected signer for
  each step (passenger funds and approves, driver marks the trip done, CityPooling
  releases and resolves). In a single browser you realistically drive one role at a
  time. The seeded demo history is mock data and does not exist on chain, so
  testnet operations apply to escrows you create in the session.

## How to get a Trustless Work API key

1. Open the Trustless Work dashboard at https://dapp.trustlesswork.com (dev) and
   sign in.
2. Create an API key for the development environment.
3. Put it in `.env.local` as `TRUSTLESS_WORK_API_KEY`. The dev base URL is
   `https://dev.api.trustlesswork.com`.
4. Docs: https://docs.trustlesswork.com.

## How to get testnet USDC

1. Create and fund a testnet account (XLM) with Friendbot:
   `https://friendbot.stellar.org/?addr=YOUR_G_ADDRESS`.
2. Add a trustline to the testnet USDC asset
   (`USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`). You can do this
   from a wallet (Freighter on testnet) or with a small script using
   `@stellar/stellar-sdk`.
3. Get testnet USDC from the Stellar testnet anchor / USDC faucet
   (for example the Circle/Stellar testnet faucet linked from the Trustless Work
   docs), or from a Cosmos Pay `dv_` payment link created by this app.
4. Explorer: https://stellar.expert/explorer/testnet.

## Cosmos Pay status

Cosmos Pay is used as the USDC-on-Stellar top-up option. The live REST API was
verified against the canonical skill at
`https://raw.githubusercontent.com/CosmosPay/cosmospay-skill/main/SKILL.md`
(referenced by stellar/stellar-dev-skill PR 138) and a live probe of
`https://api.cosmospay.lat/cosmos-api/v1` (401 without a key).

- Real and verified: create a payment intent
  (`POST /payment-intents/pay` with `{ chain: "stellar", destination, amount,
  asset, msg }`), which returns `{ id, status, uri, qr, link }`, plus a hosted
  checkout at `https://payments.cosmospay.lat/<id>` and
  `GET /payment-intents/{id}`. The note field is `msg`, not `memo`.
- Mock only: the fiat on-ramp and off-ramp contracts are advertised in the SDK
  (`client.onramp` / `client.offramp`) but their request and response shapes are
  not published, so `createOnRampSession` is a clearly labeled mock and throws in
  the real provider. Wire it to the real contract once Cosmos Pay publishes it.

In this app, `payments.topUp` creates a real Cosmos Pay payment link in testnet
mode (it records the recharge as pending and does not credit the balance, since
settlement happens on checkout / webhook) and credits immediately in mock mode.

## What is real vs mocked

- Real against testnet when keys are set: Trustless Work single-release escrow
  (deploy, fund, change milestone, approve, release, dispute, resolve) via the
  verified REST contract; wallet connection and XDR signing via Stellar Wallets Kit
  2.8.0; Cosmos Pay USDC payment links via the verified payment-intents API; USDC
  balance reads via Horizon.
- Mocked or simulated: everything when keys are absent (the default here); the
  seeded demo history; the fiat on-ramp and off-ramp; and the in-app balance
  ledger, which is a display projection even in testnet mode.

## Open items

- Single browser multi-role signing: driving every role from one wallet is not
  realistic on testnet. A production integration would sign each step from the
  right party (backend for the platform, rider and driver wallets for theirs).
- Refund of a funded escrow on testnet: Trustless Work has no single refund
  endpoint. The honest path is dispute then resolve 100 percent to the rider. The
  `refund` method does the local projection for an unfunded escrow and throws on
  testnet for a funded one, pointing to the dispute flow.
- In-app balances are a local projection. For testnet, read the authoritative
  state from the escrow contract on the explorer.
- Cosmos Pay fiat on-ramp and off-ramp need their published contract to move off
  mock.
- Settlement webhooks (Cosmos Pay `PaymentIntentSucceeded`) are not implemented;
  top-up settlement is not reflected back into the demo ledger.
```
