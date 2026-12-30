// Both date gardens sit on level pads, with their channels facing +Z.
// Local metres relative to the landmark, shared by the art and scatter.
export const basinX = 0.8,
  basinZ = 2,
  radius = 2.81
export const inletX = -1.28,
  channelStart = 5.65,
  channelEnd = 13.1
export const halfWidth = 0.46
// Keep the actual planting and collision passes in agreement. The bank
// includes the wall and coping as well as the clear water.
export function irrigated(center, x, z) {
  const u = x - center.x,
    v = z - center.z
  return (
    u * u + v * v < 14 ||
    (v > 4.86 - basinZ && v < 5.96 - basinZ && Math.abs(u + basinX) < 4.36) ||
    (v > 5.6 - basinZ &&
      v < channelEnd + 0.47 - basinZ &&
      Math.abs(u + basinX - inletX) < 1.14)
  )
}
