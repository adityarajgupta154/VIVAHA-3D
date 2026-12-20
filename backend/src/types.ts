import type { MovedGuest, SolveRequest } from '@vivaha/shared';

export interface StepPayload {
  eventId: string;
  planId: string;
  mode: 'full' | 'incremental';
  seed: number;
  attempt: number;
}

export interface HttpEvent {
  httpMethod?: string;
  requestContext?: { http?: { method?: string; path?: string } };
  rawPath?: string;
  path?: string;
  pathParameters?: Record<string, string | undefined>;
  body?: string | null;
  isBase64Encoded?: boolean;
}

export interface HttpResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

export type WorkflowOutcome = 'SUCCEEDED' | 'INFEASIBLE' | 'FAILED';

export interface RepairMetaSummary {
  movedGuests: MovedGuest[];
  movedByTier: Record<'P0' | 'P1' | 'P2' | 'P3' | 'P4', number>;
  movedP0: number;
  stabilityScore: number;
  upgradeSuggestions: Array<{ guestId: string; fromTableId: string; toTableId: string; reason: string }>;
  repairedWithFullResolve: boolean;
}

export interface StoredPlanReq {
  mode: SolveRequest['mode'];
  seed: number;
  baselinePlanId?: string;
  delta?: SolveRequest['delta'];
  lockedGuestIds?: string[];
  maxMoves?: number;
  weights?: SolveRequest['weights'];
}
