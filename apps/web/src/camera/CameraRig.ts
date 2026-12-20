import { buildTables, type HallConfig, type Pose, type TableDef } from '@vivaha/shared';
import { createFlight, sampleFlightInto, type CameraFlight, type SampledCameraFrame } from './flight';
import { LookController } from './lookController';
import { clamp, copyTuple3, dist3, forward, parseSeatId, rad, wrapPi, type Tuple3 } from './math';
import { getViewPose, poseUpVector, seatGazeDefaults, VIEW_LIMITS, type CameraViewName } from './presets';

export type RigState = 'SIDE' | 'MANDAP' | 'TOP' | 'TABLE' | 'SEAT' | 'FLIGHT';

export type CameraRigEvent =
  | { type: 'SELECT_VIEW'; view: 'side' | 'mandap' | 'top' | 'table' }
  | { type: 'OPEN_TABLE'; tableId: string }
  | { type: 'OPEN_SEAT'; seatId: string; wheelchair?: boolean }
  | { type: 'NEXT_SEAT' }
  | { type: 'PREV_SEAT' }
  | { type: 'NEXT_TABLE' }
  | { type: 'PREV_TABLE' }
  | { type: 'BACK' }
  | { type: 'LOAD_SHARE_LINK'; seatId: string; wheelchair?: boolean };

interface ReturnEntry {
  state: Exclude<RigState, 'FLIGHT'>;
  pose: Pose;
  tableId: string | null;
  seatId: string | null;
}

const SHARE_FADE_DURATION = 0.4;

const clonePose = (p: Pose): Pose => ({ position: [p.position[0], p.position[1], p.position[2]], target: [p.target[0], p.target[1], p.target[2]], fov: p.fov, ortho: p.ortho });

export class CameraRig {
  private readonly config: HallConfig;
  private readonly tables: TableDef[];
  private readonly returnStack: ReturnEntry[] = [];

  private state: RigState = 'SIDE';
  private activePose: Pose;
  private velPos: Tuple3 = [0, 0, 0];
  private readonly scratchFrame: SampledCameraFrame = {
    position: [0, 0, 0],
    target: [0, 0, 0],
    fov: 50,
    ortho: undefined,
    up: [0, 1, 0],
  };

  private selectedTableId: string | null = null;
  private selectedSeatId: string | null = null;
  private selectedWheelchair = false;

  private flight: CameraFlight | null = null;
  private flightElapsed = 0;
  private flightDestination: Exclude<RigState, 'FLIGHT'> = 'SIDE';
  private pendingSeatOffset: { yawOffset: number; pitch: number; fov: number } | null = null;

  private look: LookController | null = null;
  private shareFadeElapsed = 1;
  private reducedMotion = false;

  constructor(config: HallConfig, initialView: 'side' | 'mandap' | 'top' = 'side') {
    this.config = config;
    this.tables = buildTables(config);
    this.activePose = getViewPose({ view: initialView }, config, this.tables);
    this.state = initialView.toUpperCase() as 'SIDE' | 'MANDAP' | 'TOP';
  }

  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
  }

  dispatch(event: CameraRigEvent): void {
    switch (event.type) {
      case 'SELECT_VIEW': {
        if (event.view === 'table') {
          this.dispatch({ type: 'OPEN_TABLE', tableId: this.selectedTableId ?? this.tables[0].id });
          return;
        }
        const destState = event.view.toUpperCase() as 'SIDE' | 'MANDAP' | 'TOP';
        const target = getViewPose({ view: event.view }, this.config, this.tables);
        this.startFlight(destState, target, 'view', { durationOverride: 1.2 });
        return;
      }

      case 'OPEN_TABLE': {
        this.pushReturnEntry();
        this.selectedTableId = event.tableId;
        const target = getViewPose({ view: 'table', tableId: event.tableId }, this.config, this.tables);
        this.startFlight('TABLE', target, 'view', { durationOverride: 1.2 });
        return;
      }

      case 'OPEN_SEAT': {
        this.pushReturnEntry();
        const parsed = parseSeatId(event.seatId);
        if (!parsed) return;
        this.selectedTableId = parsed.tableId;
        this.selectedSeatId = event.seatId;
        this.selectedWheelchair = event.wheelchair ?? false;
        const table = this.tables.find((t) => t.id === parsed.tableId) ?? this.tables[0];
        const target = getViewPose(
          { view: 'seat', seatId: event.seatId, wheelchair: this.selectedWheelchair },
          this.config,
          this.tables,
        );
        this.pendingSeatOffset = null;
        this.startFlight('SEAT', target, 'seat', { seatTable: table, seatIndex: parsed.seatIndex });
        return;
      }

      case 'NEXT_SEAT':
      case 'PREV_SEAT': {
        const current = this.selectedSeatId ? parseSeatId(this.selectedSeatId) : null;
        if (!current) return;
        const cap = this.config.tables.seatsPerTable;
        const step = event.type === 'NEXT_SEAT' ? 1 : -1;
        const nextIdx = (current.seatIndex + step + cap) % cap;
        const nextSeatId = `${current.tableId}-S${String(nextIdx).padStart(2, '0')}`;
        const table = this.tables.find((t) => t.id === current.tableId) ?? this.tables[0];

        // Keep relative yaw offset if user already turned at this table (PRD 6.7)
        if (this.look?.hasTurnedFromDefault()) {
          const prevDefaults = seatGazeDefaults(table, current.seatIndex, this.config, this.selectedWheelchair);
          const nextDefaults = seatGazeDefaults(table, nextIdx, this.config, this.selectedWheelchair);
          this.pendingSeatOffset = {
            yawOffset: wrapPi(this.look.getYaw() - prevDefaults.yaw0),
            pitch: this.look.getPitch(),
            fov: this.look.getFov(),
          };
          const dir = forward(wrapPi(nextDefaults.yaw0 + this.pendingSeatOffset.yawOffset), this.pendingSeatOffset.pitch);
          const dist = Math.max(1, dist3(nextDefaults.eye, this.config.mandapFocal));
          this.selectedSeatId = nextSeatId;
          this.startFlight(
            'SEAT',
            {
              position: [nextDefaults.eye.x, nextDefaults.eye.y, nextDefaults.eye.z],
              target: [nextDefaults.eye.x + dir.x * dist, nextDefaults.eye.y + dir.y * dist, nextDefaults.eye.z + dir.z * dist],
              fov: this.pendingSeatOffset.fov,
            },
            'seat',
            {
              durationOverride: 0.6,
              eyeCircleArc: {
                centerX: table.x,
                centerZ: table.z,
                radius: this.config.eye.eyeRadius,
                eyeY: nextDefaults.eye.y,
                phi0: rad((360 / cap) * current.seatIndex),
                phi1: rad((360 / cap) * nextIdx),
              },
            },
          );
          return;
        }

        this.selectedSeatId = nextSeatId;
        this.pendingSeatOffset = null;
        const target = getViewPose({ view: 'seat', seatId: nextSeatId }, this.config, this.tables);
        this.startFlight('SEAT', target, 'seat', {
          durationOverride: 0.6,
          eyeCircleArc: {
            centerX: table.x,
            centerZ: table.z,
            radius: this.config.eye.eyeRadius,
            eyeY: target.position[1],
            phi0: rad((360 / cap) * current.seatIndex),
            phi1: rad((360 / cap) * nextIdx),
          },
        });
        return;
      }

      case 'NEXT_TABLE':
      case 'PREV_TABLE': {
        const current = this.selectedSeatId ? parseSeatId(this.selectedSeatId) : null;
        const tIdx = Math.max(
          0,
          this.tables.findIndex((t) => t.id === (current?.tableId ?? this.selectedTableId)),
        );
        const nextT = this.tables[(tIdx + (event.type === 'NEXT_TABLE' ? 1 : -1) + this.tables.length) % this.tables.length];
        const seatIndex = current?.seatIndex ?? 0;
        const nextSeatId = `${nextT.id}-S${String(seatIndex).padStart(2, '0')}`;
        this.selectedTableId = nextT.id;
        this.selectedSeatId = nextSeatId;
        this.pendingSeatOffset = null;
        const target = getViewPose({ view: 'seat', seatId: nextSeatId }, this.config, this.tables);
        this.startFlight('SEAT', target, 'seat', {
          seatTable: nextT,
          seatIndex,
          durationOverride: 1.2,
        });
        return;
      }

      case 'BACK': {
        const prev = this.returnStack.pop();
        if (!prev) {
          this.dispatch({ type: 'SELECT_VIEW', view: 'side' });
          return;
        }
        this.selectedTableId = prev.tableId;
        this.selectedSeatId = prev.seatId;
        this.startFlight(prev.state, prev.pose, 'view', { durationOverride: 1.2 });
        return;
      }

      case 'LOAD_SHARE_LINK': {
        const parsed = parseSeatId(event.seatId);
        if (!parsed) return;
        this.flight = null;
        this.velPos[0] = 0;
        this.velPos[1] = 0;
        this.velPos[2] = 0;
        this.selectedTableId = parsed.tableId;
        this.selectedSeatId = event.seatId;
        this.selectedWheelchair = event.wheelchair ?? false;
        this.activePose = getViewPose(
          { view: 'seat', seatId: event.seatId, wheelchair: this.selectedWheelchair },
          this.config,
          this.tables,
        );
        this.enterSeatLookController();
        this.state = 'SEAT';
        this.shareFadeElapsed = 0;
      }
    }
  }

  /** Rule 5: pointer input snaps a SEAT flight to completion; ignored on other flights. */
  onPointerInput(): void {
    if (this.state === 'FLIGHT' && this.flight && this.flightDestination === 'SEAT') {
      this.finishFlight();
    }
  }

  update(dtSec: number): void {
    if (this.shareFadeElapsed < 1) {
      this.shareFadeElapsed = clamp(this.shareFadeElapsed + dtSec / SHARE_FADE_DURATION, 0, 1);
    }

    if (this.state === 'FLIGHT' && this.flight) {
      const prevX = this.activePose.position[0];
      const prevY = this.activePose.position[1];
      const prevZ = this.activePose.position[2];
      const step = Math.max(0, dtSec);
      this.flightElapsed += step;
      const progress = this.flight.duration > 0 ? clamp(this.flightElapsed / this.flight.duration, 0, 1) : 1;
      sampleFlightInto(this.flight, progress, this.scratchFrame);
      copyTuple3(this.scratchFrame.position, this.activePose.position);
      copyTuple3(this.scratchFrame.target, this.activePose.target);
      this.activePose.fov = this.scratchFrame.fov;
      this.activePose.ortho = this.scratchFrame.ortho;
      if (step > 1e-5) {
        this.velPos[0] = (this.activePose.position[0] - prevX) / step;
        this.velPos[1] = (this.activePose.position[1] - prevY) / step;
        this.velPos[2] = (this.activePose.position[2] - prevZ) / step;
      }
      if (progress >= 1) {
        this.finishFlight();
      }
      return;
    }

    if (this.state === 'SEAT' && this.look && this.selectedSeatId) {
      const parsed = parseSeatId(this.selectedSeatId)!;
      const table = this.tables.find((t) => t.id === parsed.tableId) ?? this.tables[0];
      const defaults = seatGazeDefaults(table, parsed.seatIndex, this.config, this.selectedWheelchair);
      this.look.update(dtSec);
      const dir = forward(this.look.getYaw(), this.look.getPitch());
      const dist = Math.max(1, dist3(defaults.eye, this.config.mandapFocal));
      this.activePose.position[0] = defaults.eye.x;
      this.activePose.position[1] = defaults.eye.y;
      this.activePose.position[2] = defaults.eye.z;
      this.activePose.target[0] = defaults.eye.x + dir.x * dist;
      this.activePose.target[1] = defaults.eye.y + dir.y * dist;
      this.activePose.target[2] = defaults.eye.z + dir.z * dist;
      this.activePose.fov = this.look.getFov();
      this.activePose.ortho = undefined;
    }
  }

  private pushReturnEntry(): void {
    if (this.state === 'SEAT') return;
    if (this.state === 'FLIGHT') {
      if (this.flightDestination === 'SEAT') return;
      this.returnStack.push({ state: this.flightDestination, pose: clonePose(this.flight?.target ?? this.activePose), tableId: this.selectedTableId, seatId: null });
      return;
    }
    this.returnStack.push({ state: this.state, pose: clonePose(this.activePose), tableId: this.selectedTableId, seatId: null });
  }

  private startFlight(
    dest: Exclude<RigState, 'FLIGHT'>,
    target: Pose,
    kind: 'seat' | 'view',
    extra: {
      seatTable?: Pick<TableDef, 'x' | 'z'>;
      seatIndex?: number;
      durationOverride?: number;
      eyeCircleArc?: Parameters<typeof createFlight>[2]['eyeCircleArc'];
    } = {},
  ): void {
    // Rule 4: interrupting an active flight starts from its current interpolated pose and velocity direction
    const startVel: Tuple3 | undefined =
      this.state === 'FLIGHT' ? [this.velPos[0], this.velPos[1], this.velPos[2]] : undefined;
    this.look = null;
    this.flight = createFlight(this.activePose, target, {
      kind,
      config: this.config,
      tables: this.tables,
      seatTable: extra.seatTable,
      seatIndex: extra.seatIndex,
      durationOverride: extra.durationOverride,
      eyeCircleArc: extra.eyeCircleArc,
      reducedMotion: this.reducedMotion,
      startVel,
    });
    this.flightElapsed = 0;
    this.flightDestination = dest;
    this.state = 'FLIGHT';
  }

  private finishFlight(): void {
    if (!this.flight) return;
    sampleFlightInto(this.flight, 1, this.scratchFrame);
    copyTuple3(this.scratchFrame.position, this.activePose.position);
    copyTuple3(this.scratchFrame.target, this.activePose.target);
    this.activePose.fov = this.scratchFrame.fov;
    this.activePose.ortho = this.scratchFrame.ortho;
    this.velPos[0] = 0;
    this.velPos[1] = 0;
    this.velPos[2] = 0;
    this.state = this.flightDestination;
    this.flight = null;
    if (this.state === 'SEAT') {
      this.enterSeatLookController();
    }
  }

  private enterSeatLookController(): void {
    if (!this.selectedSeatId) return;
    const parsed = parseSeatId(this.selectedSeatId);
    if (!parsed) return;
    const table = this.tables.find((t) => t.id === parsed.tableId) ?? this.tables[0];
    const defaults = seatGazeDefaults(table, parsed.seatIndex, this.config, this.selectedWheelchair);
    if (this.pendingSeatOffset) {
      this.look = new LookController(
        wrapPi(defaults.yaw0 + this.pendingSeatOffset.yawOffset),
        this.pendingSeatOffset.pitch,
        this.pendingSeatOffset.fov,
      );
      this.pendingSeatOffset = null;
    } else {
      this.look = new LookController(defaults.yaw0, defaults.pitch0, VIEW_LIMITS.seat.fov);
    }
  }

  getState(): RigState { return this.state; }
  getVelocity(): Tuple3 { return [this.velPos[0], this.velPos[1], this.velPos[2]]; }

  /** Zero-allocation frame reader for the hot render loop. */
  getCurrentFrameInto(out: SampledCameraFrame = this.scratchFrame): SampledCameraFrame {
    if (this.state === 'FLIGHT' && this.flight) {
      const progress = this.flight.duration > 0 ? clamp(this.flightElapsed / this.flight.duration, 0, 1) : 1;
      return sampleFlightInto(this.flight, progress, out);
    }
    copyTuple3(this.activePose.position, out.position);
    copyTuple3(this.activePose.target, out.target);
    out.fov = this.activePose.fov;
    out.ortho = this.activePose.ortho;
    const up = poseUpVector(this.activePose);
    out.up[0] = up[0];
    out.up[1] = up[1];
    out.up[2] = up[2];
    return out;
  }

  getCurrentFrame(): SampledCameraFrame {
    return this.getCurrentFrameInto({ position: [0, 0, 0], target: [0, 0, 0], fov: this.activePose.fov, ortho: this.activePose.ortho, up: [0, 1, 0] });
  }

  getLookController(): LookController | null { return this.look; }
  getSelectedTableId(): string | null { return this.selectedTableId; }
  getSelectedSeatId(): string | null { return this.selectedSeatId; }
  getReturnStackSize(): number { return this.returnStack.length; }
  getShareFade(): number { return this.shareFadeElapsed; }
  getActiveViewName(): CameraViewName {
    const target = this.state === 'FLIGHT' ? this.flightDestination : this.state;
    return target.toLowerCase() as CameraViewName;
  }
}
