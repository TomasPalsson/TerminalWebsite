/** Writes one instance matrix straight into the mesh's array: no Matrix4, no allocation */

/** Turned about y by `yaw` (facing +z at 0), scaled evenly, standing at x, y, z */
export function setYawMatrix(a: Float32Array, i: number, x: number, y: number, z: number, yaw: number, s: number) {
  const c = Math.cos(yaw) * s
  const n = Math.sin(yaw) * s
  a.set([c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, x, y, z, 1], i * 16)
}

/** Long axis (+z) along d, which need not be unit; sx and sy thicken it, sz stretches it */
export function setAlongMatrix(a: Float32Array, i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, sx: number, sz: number) {
  const len = Math.hypot(dx, dy, dz) || 1
  const [zx, zy, zz] = [dx / len, dy / len, dz / len]
  // Any 'up' will do for a round bolt, as long as it is not the axis itself
  const [ux, uy] = Math.abs(zy) > 0.99 ? [1, 0] : [0, 1]
  let xx = uy * zz
  let xy = -ux * zz
  let xz = ux * zy - uy * zx
  const xl = Math.hypot(xx, xy, xz) || 1
  xx /= xl
  xy /= xl
  xz /= xl
  const [yx, yy, yz] = [zy * xz - zz * xy, zz * xx - zx * xz, zx * xy - zy * xx]
  a.set([xx * sx, xy * sx, xz * sx, 0, yx * sx, yy * sx, yz * sx, 0, zx * sz, zy * sz, zz * sz, 0, x, y, z, 1], i * 16)
}
