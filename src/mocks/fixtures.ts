import type {
  Booking,
  Community,
  Dispute,
  Escrow,
  Place,
  Transaction,
  Trip,
  User,
} from "@/domain/types";
import { localIsoDay } from "@/lib/dates";

export const PLATFORM_ADDRESS = fakeAddress("citypooling-platform");

export const USER_IDS = {
  pasajera: "u_valentina",
  pasajero2: "u_joaquin",
  conductor: "u_martin",
  conductora2: "u_lucia",
  conductor3: "u_tomas",
  admin: "u_soporte",
} as const;

function fakeAddress(seed: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let hash = 2166136261;
  let out = "G";
  for (let i = 0; i < 55; i++) {
    hash ^= seed.charCodeAt(i % seed.length) + i;
    hash = Math.imul(hash, 16777619) >>> 0;
    out += alphabet[hash % 32];
  }
  return out;
}

export const communities: Community[] = [
  { id: "c_campus", name: "Campus Pilar (demo)", shortName: "CAMPUS PILAR" },
];

export const users: User[] = [
  {
    id: USER_IDS.pasajera,
    firstName: "Valentina",
    lastName: "Ríos",
    role: "pasajero",
    rating: 4.9,
    tripsCount: 18,
    identityValidated: true,
    isNewUser: false,
    communityIds: ["c_campus"],
    stellarAddress: fakeAddress("valentina"),
  },
  {
    id: USER_IDS.pasajero2,
    firstName: "Joaquín",
    lastName: "Pérez",
    role: "pasajero",
    rating: 4.7,
    tripsCount: 6,
    identityValidated: true,
    isNewUser: false,
    communityIds: ["c_campus"],
    stellarAddress: fakeAddress("joaquin"),
  },
  {
    id: USER_IDS.conductor,
    firstName: "Martín",
    lastName: "Gómez",
    role: "conductor",
    rating: 5,
    tripsCount: 42,
    identityValidated: true,
    isNewUser: false,
    communityIds: ["c_campus"],
    stellarAddress: fakeAddress("martin"),
    vehicle: { model: "Renault Clio", color: "rojo", plate: "AB123CD" },
  },
  {
    id: USER_IDS.conductora2,
    firstName: "Lucía",
    lastName: "Fernández",
    role: "conductor",
    rating: 4.8,
    tripsCount: 27,
    identityValidated: true,
    isNewUser: false,
    communityIds: ["c_campus"],
    stellarAddress: fakeAddress("lucia"),
    vehicle: { model: "Fiat Cronos", color: "gris", plate: "AE456FG" },
  },
  {
    id: USER_IDS.conductor3,
    firstName: "Tomás",
    lastName: "Herrera",
    role: "conductor",
    rating: 5,
    tripsCount: 2,
    identityValidated: false,
    isNewUser: true,
    communityIds: ["c_campus"],
    stellarAddress: fakeAddress("tomas"),
    vehicle: { model: "Volkswagen Gol", color: "blanco", plate: "AC789HJ" },
  },
  {
    id: USER_IDS.admin,
    firstName: "Soporte",
    lastName: "CityPooling",
    role: "admin",
    rating: 5,
    tripsCount: 0,
    identityValidated: true,
    isNewUser: false,
    communityIds: ["c_campus"],
    stellarAddress: PLATFORM_ADDRESS,
  },
];

const places = {
  plazaPilar: { label: "Plaza 12 de Octubre", locality: "Pilar", lat: -34.4587, lng: -58.9142 },
  estacionPilar: { label: "Estación Pilar", locality: "Pilar", lat: -34.4612, lng: -58.9177 },
  delViso: { label: "Estación Del Viso", locality: "Del Viso", lat: -34.4515, lng: -58.7975 },
  derqui: { label: "Plaza Derqui", locality: "Pte. Derqui", lat: -34.4917, lng: -58.8544 },
  campus: { label: "Campus Pilar", locality: "Pilar", lat: -34.4402, lng: -58.8663 },
} satisfies Record<string, Place>;

function path(from: Place, to: Place): [number, number][] {
  const mid1: [number, number] = [from.lat + (to.lat - from.lat) * 0.35 + 0.004, from.lng + (to.lng - from.lng) * 0.3];
  const mid2: [number, number] = [from.lat + (to.lat - from.lat) * 0.7 - 0.003, from.lng + (to.lng - from.lng) * 0.72];
  return [[from.lat, from.lng], mid1, mid2, [to.lat, to.lng]];
}

function isoDay(offsetDays: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return localIsoDay(d);
}

function isoAt(offsetDays: number, time: string): string {
  const d = new Date(`${isoDay(offsetDays)}T${time}:00`);
  return d.toISOString();
}

function fakeHash(seed: string): string {
  let h = 0x811c9dc5;
  let out = "";
  for (let i = 0; i < 64; i++) {
    h ^= seed.charCodeAt(i % seed.length) + i * 31;
    h = Math.imul(h, 16777619) >>> 0;
    out += (h % 16).toString(16);
  }
  return out;
}

const addr = (id: string) => users.find((u) => u.id === id)!.stellarAddress;

export interface DemoData {
  users: User[];
  communities: Community[];
  trips: Trip[];
  bookings: Booking[];
  escrows: Record<string, Escrow>;
  disputes: Record<string, Dispute>;
  transactions: Transaction[];
  balances: Record<string, number>;
}

export function createSeed(): DemoData {
  const trips: Trip[] = [
    {
      id: "t_manana_martin",
      driverId: USER_IDS.conductor,
      communityId: "c_campus",
      type: "rutina",
      direction: "ida",
      date: isoDay(1),
      departureTime: "08:10",
      arrivalTime: "08:40",
      origin: places.plazaPilar,
      destination: places.campus,
      path: path(places.plazaPilar, places.campus),
      seatsTotal: 4,
      pricePerSeat: 1.5,
      status: "publicado",
    },
    {
      id: "t_manana_lucia",
      driverId: USER_IDS.conductora2,
      communityId: "c_campus",
      type: "unico",
      direction: "ida",
      date: isoDay(1),
      departureTime: "08:25",
      arrivalTime: "09:00",
      origin: places.delViso,
      destination: places.campus,
      path: path(places.delViso, places.campus),
      seatsTotal: 3,
      pricePerSeat: 2,
      status: "publicado",
    },
    {
      id: "t_manana_tomas",
      driverId: USER_IDS.conductor3,
      communityId: "c_campus",
      type: "unico",
      direction: "vuelta",
      date: isoDay(1),
      departureTime: "13:00",
      arrivalTime: "13:30",
      origin: places.campus,
      destination: places.estacionPilar,
      path: path(places.campus, places.estacionPilar),
      seatsTotal: 3,
      pricePerSeat: 1.5,
      status: "publicado",
    },
    {
      id: "t_pasado_martin",
      driverId: USER_IDS.conductor,
      communityId: "c_campus",
      type: "rutina",
      direction: "ida",
      date: isoDay(-3),
      departureTime: "08:10",
      arrivalTime: "08:40",
      origin: places.plazaPilar,
      destination: places.campus,
      path: path(places.plazaPilar, places.campus),
      seatsTotal: 4,
      pricePerSeat: 1.5,
      status: "finalizado",
    },
    {
      id: "t_pasado_lucia",
      driverId: USER_IDS.conductora2,
      communityId: "c_campus",
      type: "unico",
      direction: "vuelta",
      date: isoDay(-2),
      departureTime: "18:00",
      arrivalTime: "18:35",
      origin: places.campus,
      destination: places.derqui,
      path: path(places.campus, places.derqui),
      seatsTotal: 3,
      pricePerSeat: 2,
      status: "finalizado",
    },
  ];

  const bookings: Booking[] = [
    {
      id: "b_joaquin_pendiente",
      tripId: "t_manana_martin",
      passengerId: USER_IDS.pasajero2,
      pickup: places.estacionPilar,
      dropoff: places.campus,
      pickupTime: "08:14",
      dropoffTime: "08:40",
      tripCost: 1.5,
      serviceFee: 0.15,
      serviceFeeDiscountPct: 0,
      status: "pendiente",
      escrowId: "e_joaquin_pendiente",
      createdAt: isoAt(0, "09:30"),
    },
    {
      id: "b_pasado_liberado",
      tripId: "t_pasado_martin",
      passengerId: USER_IDS.pasajera,
      pickup: places.plazaPilar,
      dropoff: places.campus,
      pickupTime: "08:10",
      dropoffTime: "08:40",
      tripCost: 1.5,
      serviceFee: 0.15,
      serviceFeeDiscountPct: 0,
      status: "completada",
      escrowId: "e_pasado_liberado",
      createdAt: isoAt(-4, "19:20"),
    },
    {
      id: "b_pasado_disputa",
      tripId: "t_pasado_lucia",
      passengerId: USER_IDS.pasajero2,
      pickup: places.campus,
      dropoff: places.derqui,
      pickupTime: "18:00",
      dropoffTime: "18:35",
      tripCost: 2,
      serviceFee: 0.2,
      serviceFeeDiscountPct: 0,
      status: "completada",
      escrowId: "e_pasado_disputa",
      createdAt: isoAt(-3, "10:05"),
    },
  ];

  const roles = (passengerId: string, driverId: string) => ({
    approver: addr(passengerId),
    serviceProvider: addr(driverId),
    receiver: addr(driverId),
    releaseSigner: PLATFORM_ADDRESS,
    disputeResolver: PLATFORM_ADDRESS,
    platformAddress: PLATFORM_ADDRESS,
  });

  const escrows: Record<string, Escrow> = {
    e_joaquin_pendiente: {
      id: "e_joaquin_pendiente",
      contractId: fakeAddress("contract-pendiente").replace(/^G/, "C"),
      bookingId: "b_joaquin_pendiente",
      amount: 1.65,
      platformFee: 0.15,
      roles: roles(USER_IDS.pasajero2, USER_IDS.conductor),
      status: "fondeado",
      createdAt: isoAt(0, "09:30"),
      events: [
        { type: "creado", at: isoAt(0, "09:30"), txHash: fakeHash("pen-1"), actor: PLATFORM_ADDRESS },
        { type: "fondeado", at: isoAt(0, "09:31"), txHash: fakeHash("pen-2"), actor: addr(USER_IDS.pasajero2) },
      ],
    },
    e_pasado_liberado: {
      id: "e_pasado_liberado",
      contractId: fakeAddress("contract-liberado").replace(/^G/, "C"),
      bookingId: "b_pasado_liberado",
      amount: 1.65,
      platformFee: 0.15,
      roles: roles(USER_IDS.pasajera, USER_IDS.conductor),
      status: "liberado",
      createdAt: isoAt(-4, "19:20"),
      events: [
        { type: "creado", at: isoAt(-4, "19:20"), txHash: fakeHash("lib-1"), actor: PLATFORM_ADDRESS },
        { type: "fondeado", at: isoAt(-4, "19:21"), txHash: fakeHash("lib-2"), actor: addr(USER_IDS.pasajera) },
        { type: "completado", at: isoAt(-3, "08:41"), txHash: fakeHash("lib-3"), actor: addr(USER_IDS.conductor) },
        { type: "aprobado", at: isoAt(-3, "08:50"), txHash: fakeHash("lib-4"), actor: addr(USER_IDS.pasajera) },
        { type: "liberado", at: isoAt(-3, "08:51"), txHash: fakeHash("lib-5"), actor: PLATFORM_ADDRESS },
      ],
    },
    e_pasado_disputa: {
      id: "e_pasado_disputa",
      contractId: fakeAddress("contract-disputa").replace(/^G/, "C"),
      bookingId: "b_pasado_disputa",
      amount: 2.2,
      platformFee: 0.2,
      roles: roles(USER_IDS.pasajero2, USER_IDS.conductora2),
      status: "en_disputa",
      createdAt: isoAt(-3, "10:05"),
      events: [
        { type: "creado", at: isoAt(-3, "10:05"), txHash: fakeHash("dis-1"), actor: PLATFORM_ADDRESS },
        { type: "fondeado", at: isoAt(-3, "10:06"), txHash: fakeHash("dis-2"), actor: addr(USER_IDS.pasajero2) },
        { type: "completado", at: isoAt(-2, "18:36"), txHash: fakeHash("dis-3"), actor: addr(USER_IDS.conductora2) },
        { type: "disputa_abierta", at: isoAt(-2, "19:10"), txHash: fakeHash("dis-4"), actor: addr(USER_IDS.pasajero2) },
      ],
    },
  };

  const disputes: Record<string, Dispute> = {
    d_seed: {
      id: "d_seed",
      escrowId: "e_pasado_disputa",
      bookingId: "b_pasado_disputa",
      openedBy: addr(USER_IDS.pasajero2),
      reason: "ruta_distinta",
      description:
        "Me dejó a 15 cuadras del punto acordado porque cambió el recorrido sin avisar.",
      evidenceUrls: [],
      status: "en_revision",
      createdAt: isoAt(-2, "19:10"),
    },
  };

  const transactions: Transaction[] = [
    {
      id: "tx_seed_fondeo_pendiente",
      address: addr(USER_IDS.pasajero2),
      type: "escrow_fondeo",
      amount: -1.65,
      description: "Reserva con Martín G.",
      createdAt: isoAt(0, "09:31"),
      txHash: fakeHash("pen-2"),
      bookingId: "b_joaquin_pendiente",
      escrowId: "e_joaquin_pendiente",
    },
    {
      id: "tx_seed_recarga",
      address: addr(USER_IDS.pasajera),
      type: "recarga",
      amount: 20,
      description: "Recarga de saldo",
      createdAt: isoAt(-5, "21:00"),
      txHash: fakeHash("recarga-valentina"),
    },
    {
      id: "tx_seed_fondeo",
      address: addr(USER_IDS.pasajera),
      type: "escrow_fondeo",
      amount: -1.65,
      description: "Reserva con Martín G.",
      createdAt: isoAt(-4, "19:21"),
      txHash: fakeHash("lib-2"),
      bookingId: "b_pasado_liberado",
      escrowId: "e_pasado_liberado",
    },
    {
      id: "tx_seed_liberacion",
      address: addr(USER_IDS.conductor),
      type: "escrow_liberacion",
      amount: 1.5,
      description: "Viaje con Valentina R.",
      createdAt: isoAt(-3, "08:51"),
      txHash: fakeHash("lib-5"),
      bookingId: "b_pasado_liberado",
      escrowId: "e_pasado_liberado",
    },
    {
      id: "tx_seed_fondeo_disputa",
      address: addr(USER_IDS.pasajero2),
      type: "escrow_fondeo",
      amount: -2.2,
      description: "Reserva con Lucía F.",
      createdAt: isoAt(-3, "10:06"),
      txHash: fakeHash("dis-2"),
      bookingId: "b_pasado_disputa",
      escrowId: "e_pasado_disputa",
    },
  ];

  const balances: Record<string, number> = {
    [addr(USER_IDS.pasajera)]: 18.35,
    [addr(USER_IDS.pasajero2)]: 7.8,
    [addr(USER_IDS.conductor)]: 41.5,
    [addr(USER_IDS.conductora2)]: 23,
    [addr(USER_IDS.conductor3)]: 0,
    [PLATFORM_ADDRESS]: 120.15,
  };

  return {
    users,
    communities,
    trips,
    bookings,
    escrows,
    disputes,
    transactions,
    balances,
  };
}

/**
 * Seed para el modo live: perfiles, comunidad y viajes publicados (datos de la
 * app, no de la red). Sin reservas, escrows, disputas, movimientos ni saldos: en
 * live todo eso tiene que existir on-chain, y lo sembrado es inventado.
 */
export function createLiveSeed(): DemoData {
  const seed = createSeed();
  return {
    ...seed,
    bookings: [],
    escrows: {},
    disputes: {},
    transactions: [],
    balances: {},
  };
}
