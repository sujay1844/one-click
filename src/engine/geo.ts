export interface Place {
  name: string
  lat: number
  lon: number
}

const EARTH_RADIUS_KM = 6371.0088
const LIGHT_KM_PER_MS = 299.792458

const radians = (degrees: number) => (degrees * Math.PI) / 180

export const greatCircleKm = (a: Place, b: Place) => {
  const halfLat = radians(b.lat - a.lat) / 2
  const halfLon = radians(b.lon - a.lon) / 2
  const h = Math.sin(halfLat) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(halfLon) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))
}

/** One way through glass. `detour` is how much longer the cable is than the straight line. */
export const fibreMs = (km: number, refractiveIndex: number, detour: number) =>
  (km * detour * refractiveIndex) / LIGHT_KM_PER_MS

export const vacuumMs = (km: number) => km / LIGHT_KM_PER_MS
