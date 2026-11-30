/* Room dimensions (metres). Rooms are stacked like floors of a building,
   open at the front (+Z) and right (+X) — a dollhouse cut-away. */
export const ROOM = { w: 7, d: 5, h: 3.2, slab: 0.4 };
export const FLOOR_GAP = ROOM.h + ROOM.slab;
export const floorY = (i: number) => -i * FLOOR_GAP;

export type SceneShared = {
  /** 0…1 visibility weight per room (0 = hidden). */
  visible: number[];
  /** 0…1 focus per room (1 = the camera is in this room). */
  focus: number[];
};

/** Camera shots for each room in room-local coordinates (position, look target). */
export const ROOM_SHOTS: { pos: [number, number, number]; target: [number, number, number]; mobileTarget?: [number, number, number] }[] = [
  { pos: [2.1, 1.75, 1.6], target: [0.25, 1.0, -1.75] }, // over the shoulder: code + preview
  { pos: [2.0, 1.6, 1.4], target: [0.3, 1.0, -1.7] }, // three monitors
  { pos: [2.5, 1.8, 2.5], target: [0.05, 1.2, -1.9], mobileTarget: [-1.2, 1.35, -1.9] }, // whiteboard + workstation
  { pos: [2.2, 1.7, 1.6], target: [0.1, 1.15, -1.6] }, // SQL + wall dashboards
  { pos: [3.4, 1.8, 3.0], target: [0.35, 1.2, -1.3] }, // rack row + NOC wall
];
