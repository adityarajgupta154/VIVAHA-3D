import { seatPos, type Category, type HallConfig, type TableDef } from '@vivaha/shared';
import * as THREE from 'three';

export interface ProjectedTopTable {
  id: string;
  zone: Category;
  accessible: boolean;
  x: number;
  y: number;
}

export interface ProjectedTopSeat {
  seatId: string;
  tableId: string;
  seatIndex: number;
  x: number;
  y: number;
}

export interface TopViewProjection {
  zoom: number;
  width: number;
  height: number;
  mandap: { x: number; y: number };
  tables: ProjectedTopTable[];
  seats: ProjectedTopSeat[];
}

const SEAT_DOT_MIN_ZOOM = 1.8;

function projectPoint(
  v: THREE.Vector3,
  cam: THREE.Camera,
  width: number,
  height: number,
): { x: number; y: number } {
  v.project(cam);
  return {
    x: (v.x * 0.5 + 0.5) * width,
    y: (-v.y * 0.5 + 0.5) * height,
  };
}

/** Project hall stage pill, 40 tables, and (at zoom >= 1.8) 400 seat dots into CSS pixel coordinates. */
export function projectTopView(
  cam: THREE.Camera,
  width: number,
  height: number,
  zoom: number,
  tables: TableDef[],
  config: HallConfig,
): TopViewProjection {
  cam.updateMatrixWorld();
  const tmp = new THREE.Vector3();

  // Stage label sits over the front-centre of the stage per reference panel 4
  const stageCenterZ = config.stage.frontZ - config.stage.depth * 0.35;
  tmp.set(0, config.stage.height, stageCenterZ);
  const mandap = projectPoint(tmp, cam, width, height);

  const projectedTables: ProjectedTopTable[] = tables.map((t) => {
    tmp.set(t.x, 0.77, t.z);
    const p = projectPoint(tmp, cam, width, height);
    return {
      id: t.id,
      zone: t.zone,
      accessible: t.accessible,
      x: p.x,
      y: p.y,
    };
  });

  const projectedSeats: ProjectedTopSeat[] = [];
  if (zoom >= SEAT_DOT_MIN_ZOOM) {
    const seatsPerTable = config.tables.seatsPerTable;
    for (const t of tables) {
      for (let s = 0; s < seatsPerTable; s++) {
        const sp = seatPos(t, s, config);
        tmp.set(sp.x, 0.45, sp.z);
        const p = projectPoint(tmp, cam, width, height);
        projectedSeats.push({
          seatId: `${t.id}-S${String(s).padStart(2, '0')}`,
          tableId: t.id,
          seatIndex: s,
          x: p.x,
          y: p.y,
        });
      }
    }
  }

  return {
    zoom,
    width,
    height,
    mandap,
    tables: projectedTables,
    seats: projectedSeats,
  };
}
