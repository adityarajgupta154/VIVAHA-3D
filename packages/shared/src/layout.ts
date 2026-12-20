import { rad } from './math';
import type { Category, HallConfig, TableDef, Vec3 } from './types';
import { draughtAt, warmthAt } from './warmth';

export interface TableOrigin {
  x: number;
  z: number;
}

const formatTableId = (num: number): string => `T${String(num).padStart(2, '0')}`;

export function buildTables(config: HallConfig): TableDef[] {
  const { rows, columnsLeft, columnsRight, zones, accessible, wheelchairSeats, seatsPerTable } =
    config.tables;
  const accessibleSet = new Set(accessible);
  const rowSpan = columnsLeft.length + columnsRight.length;
  const halfRows = Math.ceil(rows.length / 2);
  const result: TableDef[] = [];

  for (let r = 0; r < rows.length; r++) {
    const z = rows[r];
    const isFront = r < halfRows;

    const pushTable = (num: number, x: number, zone: Category, wcSeats: number[]): void => {
      const id = formatTableId(num);
      const isAccessible = accessibleSet.has(id);
      result.push({
        id,
        x,
        z,
        capacity: seatsPerTable,
        zone,
        accessible: isAccessible,
        wheelchairSeats: isAccessible ? [...wcSeats] : [],
        warmth: warmthAt({ x, z }, config),
        draught: draughtAt({ x, z }, config),
      });
    };

    for (let c = 0; c < columnsLeft.length; c++) {
      const num = rowSpan * r + c + 1;
      pushTable(num, columnsLeft[c], isFront ? zones.leftFront : zones.leftBack, wheelchairSeats.left);
    }

    for (let c = 0; c < columnsRight.length; c++) {
      const num = rowSpan * r + columnsLeft.length + c + 1;
      pushTable(num, columnsRight[c], isFront ? zones.rightFront : zones.rightBack, wheelchairSeats.right);
    }
  }

  return result;
}

const seatAngle = (seatIndex: number, seatsPerTable: number): number =>
  rad((360 / seatsPerTable) * seatIndex);

export function seatPos(table: TableOrigin, seatIndex: number, config: HallConfig): Vec3 {
  const phi = seatAngle(seatIndex, config.tables.seatsPerTable);
  return {
    x: table.x + config.eye.chairRadius * Math.sin(phi),
    y: 0,
    z: table.z + config.eye.chairRadius * Math.cos(phi),
  };
}

export function seatFacingYaw(seatIndex: number, seatsPerTable: number): number {
  return -seatAngle(seatIndex, seatsPerTable);
}

export function eyePos(
  table: TableOrigin,
  seatIndex: number,
  config: HallConfig,
  wheelchair = false,
): Vec3 {
  const phi = seatAngle(seatIndex, config.tables.seatsPerTable);
  const y = wheelchair ? config.eye.wheelchairEyeHeight : config.eye.eyeHeight;
  return {
    x: table.x + config.eye.eyeRadius * Math.sin(phi),
    y,
    z: table.z + config.eye.eyeRadius * Math.cos(phi),
  };
}
