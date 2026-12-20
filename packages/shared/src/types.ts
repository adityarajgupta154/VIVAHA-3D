export type Category = 'family' | 'relatives' | 'friends' | 'vip';
export type Rsvp = 'confirmed' | 'pending' | 'cancelled';
export type Tier = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';

export interface Guest {
  id: string;                    // 'G0001'
  name: string;
  age: number;
  category: Category;
  groupId: string | null;        // party or family id, e.g. 'F012'
  rsvp: Rsvp;
  rsvpAt?: string;               // ISO time, used only for display
  wheelchair: boolean;
  medical: boolean;              // forces tier P0
  pregnant: boolean;
  wantsWarm: boolean;
  vip: boolean;
  hostFamily: boolean;
  cannotSitWith: string[];       // guest ids, hard (H3)
  mustSitWith: string[];         // guest ids, hard (H4)
  pinned?: { tableId: string; seatIndex?: number };   // H6
  shareToken?: string;
}

export interface TableDef {
  id: string;                    // 'T05'
  x: number; z: number;          // metres, section 5.1
  capacity: number;              // 10
  zone: Category;
  accessible: boolean;
  wheelchairSeats: number[];     // seat indices usable by wheelchair users
  warmth: number;                // 0..1, computed by shared/warmth.ts
  draught: number;               // 0..1
  closed?: boolean;              // H7
}

export interface SeatRef { tableId: string; index: number }          // index 0..9
export interface Assignment { guestId: string; tableId: string; seatIndex: number; manual?: boolean }

export interface NewParty { groupId: string; guests: Omit<Guest, 'id' | 'rsvp'>[] }
export interface Delta {
  addParties: NewParty[];
  removeGuestIds: string[];
  resize: { groupId: string; newSize: number }[];
}

export interface Weights {
  warmth: { P0: number; P1: number; P2: number; P3: number };
  draught: { P0: number; P1: number };
  view: { P0: number; P1: number; vip: number; other: number };
  cohesion: { split: number; far: number };
  zone: number;
  apart: number;
  stability: { perMove: number; p0Multiplier: number; p1Multiplier: number; fullResolve: number };
  annealing: { t0: number; t1: number; iterations: number; timeLimitMs: number; restarts: number };
  seat?: { backTurnedPenalty: number; aisleBonus: number; adjacentBonus: number };
}

export interface SolveRequest {
  mode: 'full' | 'incremental';
  seed?: number;                 // default 1
  baselinePlanId?: string;       // required for incremental
  delta?: Delta;
  lockedGuestIds?: string[];
  maxMoves?: number;             // default 10
  weights?: Partial<Weights>;
}

export interface Violation { code: 'H1' | 'H2' | 'H3' | 'H4' | 'H5' | 'H6' | 'H7'; guestIds: string[]; tableId?: string; message: string }
export interface Explanation { guestId: string; tier: Tier; reasons: string[] }
export interface MovedGuest { guestId: string; from: SeatRef; to: SeatRef; tier: Tier; reason: string }

export interface ScarcityReport {
  warmSeats: number;             // seats at tables with warmth >= 0.6
  warmDemand: number;            // guests with need > 0
  byTier: Record<'P0' | 'P1' | 'P2' | 'P3', { guests: number; warm: number }>;
}

export interface Plan {
  planId: string;
  eventId: string;
  status: 'RUNNING' | 'SUCCEEDED' | 'INFEASIBLE' | 'FAILED';
  mode: 'full' | 'incremental';
  seed: number;
  createdAt: string;
  stage?: string; progress?: number;                 // while RUNNING
  assignments: Assignment[];
  violations: Violation[];                           // empty when SUCCEEDED
  score: { total: number; breakdown: Record<string, number> };
  scarcity: ScarcityReport;
  explanations: Explanation[];
  movedGuests?: MovedGuest[];
  stats: { guests: number; tables: number; seatsPerTable: number; assigned: number; emptySeats: number };
  timeLimited?: boolean;
  infeasibleReasons?: string[];                      // when INFEASIBLE
}

export interface Pose { position: [number, number, number]; target: [number, number, number]; fov: number; ortho?: boolean }

export interface Vec3 { x: number; y: number; z: number }

export interface DoorDef {
  id: string;
  x: number;
  z: number;
  width: number;
  strength: number;
  radius: number;
}

export interface HeaterDef {
  x: number;
  z: number;
  power: number;
  radius: number;
}

export interface OccluderDef {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface ChairDimensions {
  seatHeight: number;
  seatWidth: number;
  seatDepth: number;
  backTop: number;
  backWidth: number;
  sashY: number;
}

export interface AppearanceConfig {
  exposure: number;
  hemiIntensity: number;
  envIntensity: number;
  fogColor: string;
  fogDensity: number;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  vignetteDarkness: number;
  vignetteOffset: number;
  coveEmissive: number;
  sconceEmissive: number;
  fairyEmissive: number;
  lanternEmissive: number;
  floorEnvMapIntensity: number;
  reflectorMix: number;
  carpetElevation: number;
  carpetRoughness: number;
  chair: ChairDimensions;
}

export interface HallConfig {
  hall: { width: number; depth: number; height: number };
  stage: { width: number; depth: number; height: number; frontZ: number; steps: number };
  carpet: { width: number; fromZ: number; toZ: number };
  mandapFocal: Vec3;
  eye: { chairRadius: number; eyeRadius: number; eyeHeight: number; wheelchairEyeHeight: number };
  tables: {
    diameter: number;
    seatsPerTable: number;
    rows: number[];
    columnsLeft: number[];
    columnsRight: number[];
    zones: { leftFront: Category; rightFront: Category; leftBack: Category; rightBack: Category };
    accessible: string[];
    wheelchairSeats: { left: number[]; right: number[] };
  };
  doors: DoorDef[];
  heaters: HeaterDef[];
  warmth: { base: number; warmThreshold: number; coldThreshold: number };
  occluders: OccluderDef[];
  appearance?: AppearanceConfig;
}
