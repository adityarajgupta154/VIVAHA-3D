import type { StepPayload } from './types';

export interface WorkflowStarter {
  startExecution(input: StepPayload): Promise<{ executionArn: string }>;
}

/** Local/test starter recording ID-only Step Functions payloads. */
export class MockWorkflowStarter implements WorkflowStarter {
  readonly started: Array<{ input: StepPayload; executionArn: string }> = [];
  private seq = 1;

  async startExecution(input: StepPayload): Promise<{ executionArn: string }> {
    const executionArn = `arn:aws:states:local:000000000000:execution:SeatingWorkflow:${input.planId}-${this.seq++}`;
    this.started.push({ input, executionArn });
    return { executionArn };
  }
}

/** Real AWS Step Functions StartExecution starter (uses Node 20 runtime @aws-sdk/client-sfn). */
export class SfnWorkflowStarter implements WorkflowStarter {
  private readonly stateMachineArn: string;

  constructor(stateMachineArn: string) {
    this.stateMachineArn = stateMachineArn;
  }

  async startExecution(input: StepPayload): Promise<{ executionArn: string }> {
    const modName = '@aws-sdk/client-sfn';
    const mod = (await import(/* @vite-ignore */ modName)) as {
      SFNClient: new (cfg: Record<string, unknown>) => {
        send(cmd: unknown): Promise<{ executionArn?: string }>;
      };
      StartExecutionCommand: new (input: Record<string, unknown>) => unknown;
    };
    const client = new mod.SFNClient({});
    const res = await client.send(
      new mod.StartExecutionCommand({
        stateMachineArn: this.stateMachineArn,
        name: `${input.planId}-${Date.now()}`,
        input: JSON.stringify(input),
      }),
    );
    return { executionArn: res.executionArn ?? '' };
  }
}

export function getDefaultWorkflowStarter(): WorkflowStarter {
  const arn = process.env.STATE_MACHINE_ARN;
  if (arn && process.env.AWS_SAM_LOCAL !== 'true') {
    return new SfnWorkflowStarter(arn);
  }
  return new MockWorkflowStarter();
}
