import { handleRepair } from '../../src/handlers/steps';
import type { StepPayload } from '../../src/types';

export const handler = async (event: StepPayload) => handleRepair(event);
