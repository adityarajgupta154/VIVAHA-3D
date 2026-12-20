import { handleComputeSeatScores } from '../../src/handlers/steps';
import type { StepPayload } from '../../src/types';

export const handler = async (event: StepPayload): Promise<{ configHash: string; warmTables: number }> =>
  handleComputeSeatScores(event);
