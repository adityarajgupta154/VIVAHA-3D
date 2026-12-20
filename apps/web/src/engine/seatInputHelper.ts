import type { HallConfig, TableDef } from '@vivaha/shared';
import type { CameraRig } from '../camera/CameraRig';
import type { AngleExplorerName, KeyLookInput } from '../camera/lookController';
import { parseSeatId } from '../camera/math';
import { seatGazeDefaults } from '../camera/presets';

export function resolveSeatInfo(
  seatId: string | null,
  tables: TableDef[],
  config: HallConfig,
  wheelchair = false,
): { table: TableDef; seatIndex: number; eye: { x: number; y: number; z: number }; yaw0: number; pitch0: number } | null {
  const parsed = seatId ? parseSeatId(seatId) : null;
  if (!parsed) return null;
  const table = tables.find((t) => t.id === parsed.tableId);
  if (!table) return null;
  const defaults = seatGazeDefaults(table, parsed.seatIndex, config, wheelchair);
  return { table, seatIndex: parsed.seatIndex, ...defaults };
}

export function stepSeatKeysFromSet(
  rig: CameraRig,
  pressed: Set<string>,
  dpadDir: KeyLookInput | null,
  dtSec: number,
): void {
  const look = rig.getLookController();
  if (!look || dtSec <= 0) return;

  const input: KeyLookInput = {
    left: pressed.has('ArrowLeft') || pressed.has('KeyA') || Boolean(dpadDir?.left),
    right: pressed.has('ArrowRight') || pressed.has('KeyD') || Boolean(dpadDir?.right),
    up: pressed.has('ArrowUp') || pressed.has('KeyW') || Boolean(dpadDir?.up),
    down: pressed.has('ArrowDown') || pressed.has('KeyS') || Boolean(dpadDir?.down),
  };
  const shift = pressed.has('ShiftLeft') || pressed.has('ShiftRight');
  look.stepKeys(input, dtSec, shift);
}

export function handleSeatKeyShortcut(
  key: string,
  code: string,
  rig: CameraRig,
  tables: TableDef[],
  config: HallConfig,
  onToggleCone?: () => void,
): boolean {
  const look = rig.getLookController();
  const seatInfo = resolveSeatInfo(rig.getSelectedSeatId(), tables, config);
  const lower = key.toLowerCase();

  if (lower === 'r' && look && seatInfo) {
    look.recentre(seatInfo.yaw0, seatInfo.pitch0);
    return true;
  }
  if (lower === 't' && look && seatInfo) {
    look.toggleTableGaze(seatInfo.eye, seatInfo.table, config.mandapFocal);
    return true;
  }
  if (key === ',' || lower === 'q') {
    rig.dispatch({ type: 'PREV_SEAT' });
    return true;
  }
  if (key === '.' || lower === 'e') {
    rig.dispatch({ type: 'NEXT_SEAT' });
    return true;
  }
  if (key === '[') {
    rig.dispatch({ type: 'PREV_TABLE' });
    return true;
  }
  if (key === ']') {
    rig.dispatch({ type: 'NEXT_TABLE' });
    return true;
  }
  if (lower === 'v') {
    onToggleCone?.();
    return true;
  }
  if ((key === '+' || key === '=' || code === 'Equal') && look) {
    look.applyZoom(-1);
    return true;
  }
  if ((key === '-' || code === 'Minus') && look) {
    look.applyZoom(1);
    return true;
  }
  return false;
}

export function triggerSeatAnglePreset(
  preset: AngleExplorerName,
  rig: CameraRig,
  tables: TableDef[],
  config: HallConfig,
  reducedMotion: boolean,
): void {
  const look = rig.getLookController();
  const info = resolveSeatInfo(rig.getSelectedSeatId(), tables, config);
  if (!look || !info) return;
  look.triggerAnglePreset(preset, info.eye, info.table, config.mandapFocal, reducedMotion);
}
