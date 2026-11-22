/**
 * Shared geo math for the static gate maps: the same linear-box projection used to generate
 * each PNG (scripts/gen-gate-maps.mjs) is used here to place the live "you are here" dot on it,
 * so the two can never drift apart. Fine at ~150m scale — no need for proper Mercator distortion
 * correction at this size.
 */
export interface GeoBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

/** Great-circle distance in meters — accurate enough at city scale, no need for an ellipsoid model. */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Pixel position of (lat, lon) inside an image that was cropped to exactly `bounds`, or `null` if outside it. */
export function projectToPixel(
  lat: number,
  lon: number,
  bounds: GeoBounds,
  width: number,
  height: number,
): { x: number; y: number } | null {
  if (lat > bounds.north || lat < bounds.south || lon < bounds.west || lon > bounds.east) return null;
  const x = ((lon - bounds.west) / (bounds.east - bounds.west)) * width;
  const y = ((bounds.north - lat) / (bounds.north - bounds.south)) * height; // lat decreases downward
  return { x, y };
}
