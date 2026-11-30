/* Room dimensions (metres). Rooms are stacked like floors of a building,
   open at the front (+Z) and right (+X) — a dollhouse cut-away. */
export const ROOM = { w: 7, d: 5, h: 3.2, slab: 0.4 };
export const FLOOR_GAP = ROOM.h + ROOM.slab;
export const floorY = (i: number) => -i * FLOOR_GAP;

/** The opening "night desk" set is room index 5. It floats clear above the building
 *  (only seen in the first shot), so the camera can pull down into floor 01. */
export const INTRO = 5;
export const INTRO_Y = 9;
export const roomY = (i: number) => (i === INTRO ? INTRO_Y : floorY(i));

/** Opening shot, room-local: close over the developer's right shoulder. */
export const INTRO_SHOT: { pos: [number, number, number]; target: [number, number, number]; mobileTarget?: [number, number, number] } = {
  pos: [2.0, 1.6, 1.05],
  target: [0.3, 1.1, -1.95],
  mobileTarget: [0.4, 1.1, -1.7],
};

export type SceneShared = {
  /** 0…1 visibility weight per room (0 = hidden). */
  visible: number[];
  /** 0…1 focus per room (1 = the camera is in this room). */
  focus: number[];
  /** 0…1 how much the camera is in the building-wide overview. */
  overview: number;
  /** Smoothed chapter value (0 = intro … 6 = outro). */
  chapter: number;
};

/** Camera shots for each room in room-local coordinates (position, look target). */
export const ROOM_SHOTS: { pos: [number, number, number]; target: [number, number, number]; mobileTarget?: [number, number, number] }[] = [
  { pos: [2.1, 1.75, 1.6], target: [0.25, 1.0, -1.75] }, // over the shoulder: code + preview
  { pos: [2.0, 1.6, 1.4], target: [0.3, 1.0, -1.7] }, // three monitors
  { pos: [2.5, 1.8, 2.5], target: [0.05, 1.2, -1.9], mobileTarget: [-1.2, 1.35, -1.9] }, // whiteboard + workstation
  { pos: [2.2, 1.7, 1.6], target: [0.1, 1.15, -1.6] }, // SQL + wall dashboards
  { pos: [3.4, 1.8, 3.0], target: [0.35, 1.2, -1.3] }, // rack row + NOC wall
];

export type RoomLight = { position: [number, number, number]; color: string; intensity: number; distance: number };

/** Every room's lights, in room-local coordinates. They are all rendered from the first
 *  frame (dimmed until the room is ready) so the scene's light count never changes —
 *  a changing count would force every material to recompile mid-scroll. */
export const ROOM_LIGHTS: RoomLight[][] = [
  // 01 Frontend studio: warm ceiling, lounge lamp, screen glow on the developer
  [
    { position: [0.4, 2.9, -0.4], color: "#ffe4c7", intensity: 9, distance: 9 },
    { position: [-2.3, 1.9, 1.2], color: "#ffd29a", intensity: 3, distance: 4 },
    { position: [0.4, 1.15, -1.8], color: "#c4b5fd", intensity: 0.9, distance: 2.2 },
  ],
  // 02 API loft: cool ceiling, desk lamp
  [
    { position: [0.4, 2.9, 0], color: "#dbe4ff", intensity: 6, distance: 9 },
    { position: [-0.75, 1.4, -1.8], color: "#ffd9a8", intensity: 1.6, distance: 2.5 },
  ],
  // 03 AI lab: violet key + fill
  [
    { position: [-1.5, 2.8, -0.6], color: "#f5d0fe", intensity: 7, distance: 7 },
    { position: [1.5, 2.6, 0.5], color: "#c084fc", intensity: 4, distance: 7 },
  ],
  // 04 Data room: fluorescent + dashboard glow
  [
    { position: [0.4, 2.85, -0.4], color: "#e0f7ff", intensity: 7, distance: 8 },
    { position: [0.45, 1.7, -1.6], color: "#67e8f9", intensity: 2, distance: 3.5 },
  ],
  // 05 Server room: fluorescents + rack glow + NOC wall  (index 4)
  [
    { position: [-1.6, 2.8, -0.6], color: "#e8fff5", intensity: 9, distance: 8 },
    { position: [1.2, 2.8, -0.2], color: "#e8fff5", intensity: 9, distance: 8 },
    { position: [-2.0, 1.2, -0.45], color: "#34d399", intensity: 2.5, distance: 3.5 },
    { position: [1.25, 1.6, -1.6], color: "#6ee7b7", intensity: 2, distance: 3.5 },
  ],
  // Opening night desk (index 5): cool monitor glow, warm lamp, city rim light
  [
    { position: [0.35, 0.95, -1.75], color: "#a5b4fc", intensity: 1.5, distance: 2.4 },
    { position: [1.05, 1.15, -1.45], color: "#ffc58a", intensity: 1.3, distance: 2.2 },
    { position: [0.4, 2.2, -2.1], color: "#7c6cf5", intensity: 3.5, distance: 4.5 },
  ],
];
