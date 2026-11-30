// miller cylindrical projection: like mercator, but the poles don't explode.
// 1 unit = roughly 1 degree of longitude.

const DEG = Math.PI / 180;
const MAX_LAT = 84;

export function project(lon: number, lat: number): [number, number] {
  const clamped = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
  const y = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * clamped * DEG));
  return [lon, -y / DEG];
}

export function unproject(x: number, y: number): [number, number] {
  const lat = (2.5 * Math.atan(Math.exp((-y * DEG) / 1.25)) - (5 * Math.PI) / 8) / DEG;
  return [x, lat];
}
