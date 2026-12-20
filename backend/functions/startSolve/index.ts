import { handleStartSolve } from '../../src/handlers/startSolve';
import type { HttpEvent, HttpResult } from '../../src/types';

export const handler = async (event: HttpEvent): Promise<HttpResult> => handleStartSolve(event);
