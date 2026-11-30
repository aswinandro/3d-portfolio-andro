// All 3D assets for the hero office scene.
// Character: "player_base" from sthak34-sudo/UIC-campus-game, made with MPFB2/MakeHuman — CC0.
// Props + textures: Poly Haven (polyhaven.com) — CC0.
// Files were compressed (Meshopt + WebP/KTX2) before being added to /public.

const P = "/models/hero/props";
const T = "/textures/hero";

export const ASSETS = {
  developer: "/models/hero/developer-m.glb",
  props: {
    desk: `${P}/metal_office_desk.glb`,
    plant: `${P}/potted_plant_04.glb`,
    deskLamp: `${P}/desk_lamp_arm_01.glb`,
    shelves: `${P}/steel_frame_shelves_01.glb`,
    fluorescent: `${P}/mounted_fluorescent_lights.glb`,
    camera: `${P}/security_camera_01.glb`,
    thermos: `${P}/modified_thermos.glb`,
    notepads: `${P}/office_notepads.glb`,
    stationery: `${P}/stationery_supplies.glb`,
    clock: `${P}/wall_clock.glb`,
    books: `${P}/book_encyclopedia_set_01.glb`,
    lounge: `${P}/mid_century_lounge_chair.glb`,
    ceilingLamp: `${P}/modern_ceiling_lamp_01.glb`,
  },
  textures: {
    parquet: `${T}/diagonal_parquet`,
    concrete: `${T}/concrete_floor_worn_001`,
    brick: `${T}/brick_wall_001`,
    tiles: `${T}/concrete_tiles_02`,
  },
} as const;

export type PropKey = keyof typeof ASSETS.props;
export type SurfaceKey = keyof typeof ASSETS.textures;
