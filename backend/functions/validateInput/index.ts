import { handleValidateInput } from '../../src/handlers/steps';
import type { StepPayload } from '../../src/types';

export const handler = async (event: StepPayload): Promise<{ ok: boolean; reasons?: string[] }> =>
  handleValidateInput(event);
