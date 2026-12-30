export const TOWER_X = 0
export const TOWER_Y = 4.8
export const TOWER_Z = -15.2
export const TOWER_SCALE = [1.4, 1.25, 1.4]
export const DOOR_Z = 8.12
export const STAIR_START_Z = DOOR_Z - 2.1
export const STAIR_TOP_Z = -4
export const VIEW_START = [3.8, TOWER_Y + 1.7, TOWER_Z - 3.3]
export const VIEW_YAW = .08
export const VIEW_PITCH = .24

export function stairOffset(z) {
  const progress = Math.max(0, Math.min(1, (STAIR_START_Z - z) / (STAIR_START_Z - (STAIR_TOP_Z + .12))))
  return 1.25 * Math.sin(Math.PI * progress) ** 2
}
