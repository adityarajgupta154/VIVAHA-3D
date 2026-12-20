import type {
  Assignment,
  Guest,
  HallConfig,
  MovedGuest,
  Plan,
  SolveRequest,
  Tier,
  Violation,
  Weights,
} from '@vivaha/shared';
import type { UpgradeSuggestion } from '@vivaha/solver/browser';

export interface RepairSummary {
  movedGuests: MovedGuest[];
  movedByTier: Record<Tier, number>;
  movedP0: number;
  stabilityScore: number;
  upgradeSuggestions: UpgradeSuggestion[];
  repairedWithFullResolve?: boolean;
}

export interface EventDetails {
  eventId: string;
  name: string;
  hallConfig: HallConfig;
  weights: Weights;
  closedTables: string[];
  guests: Guest[];
}

export interface UpsertGuestsResponse {
  upserted: number;
  rejected: Array<{ row?: number; id?: string; reason: string }>;
}

export interface StartSolveResponse {
  planId: string;
  executionArn: string;
}

export interface PlanStatusResponse {
  planId: string;
  eventId: string;
  status: Plan['status'];
  stage?: string;
  progress?: number;
  stats?: Plan['stats'];
  score?: Plan['score'];
  scarcity?: Plan['scarcity'];
  infeasibleReasons?: string[];
  repairSummary?: RepairSummary;
  error?: string;
}

export interface OverrideRequest {
  guestId: string;
  tableId: string;
  seatIndex: number;
}

export interface OverrideResponse {
  plan: Plan;
  violations: Violation[];
}

export interface PublicSeatResponse {
  guestName: string;
  tableId: string;
  seatIndex: number;
  wheelchair: boolean;
  assignments?: Assignment[];
}

export interface VivahaApiClient {
  createEvent(input: { name: string; demo?: boolean; closedTables?: string[] }): Promise<{ eventId: string }>;
  getEvent(eventId: string): Promise<EventDetails>;
  upsertGuests(eventId: string, guests: Guest[]): Promise<UpsertGuestsResponse>;
  patchGuest(eventId: string, guestId: string, patch: Partial<Guest>): Promise<Guest>;
  startSolve(eventId: string, req: SolveRequest): Promise<StartSolveResponse>;
  getPlanStatus(eventId: string, planId: string): Promise<PlanStatusResponse>;
  getPlanAssignments(eventId: string, planId: string): Promise<Plan>;
  overrideAssignment(eventId: string, planId: string, req: OverrideRequest): Promise<OverrideResponse>;
  getPublicSeat(token: string): Promise<PublicSeatResponse>;
  setClosedTables?(eventId: string, closedTables: string[]): void;
}
