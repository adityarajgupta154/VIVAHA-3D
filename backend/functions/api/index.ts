import { handleApi } from '../../src/handlers/api';
import type { HttpEvent, HttpResult } from '../../src/types';

export const handler = async (event: HttpEvent): Promise<HttpResult> => handleApi(event);
