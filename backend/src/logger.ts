export type JsonLogger = (entry: Record<string, unknown>) => void;

export function defaultLog(entry: Record<string, unknown>): void {
  console.log(JSON.stringify(entry));
}

export function logStage(
  log: JsonLogger,
  planId: string,
  stage: string,
  message: string,
  extra?: Record<string, unknown>,
): void {
  log({
    ts: new Date().toISOString(),
    level: 'INFO',
    planId,
    stage,
    message,
    ...(extra ?? {}),
  });
}

export function logStageError(
  log: JsonLogger,
  planId: string,
  stage: string,
  message: string,
  extra?: Record<string, unknown>,
): void {
  log({
    ts: new Date().toISOString(),
    level: 'ERROR',
    planId,
    stage,
    message,
    ...(extra ?? {}),
  });
}
