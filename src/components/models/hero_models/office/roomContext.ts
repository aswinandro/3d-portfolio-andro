import { createContext, useContext, type MutableRefObject } from "react";
import type { SceneShared } from "./layout";

/** Lets anything inside a room read that room's live focus/visibility. */
export type RoomCtx = { index: number; shared: MutableRefObject<SceneShared> };

export const RoomContext = createContext<RoomCtx | null>(null);
export const useRoom = () => useContext(RoomContext);
