import { handlePersistPlan } from '../../src/handlers/steps';
import type { WorkflowOutcome } from '../../src/types';

export const handler = async (event: {
  eventId: string;
  planId: string;
  outcome: WorkflowOutcome;
  error?: unknown;
}) => handlePersistPlan(event);
