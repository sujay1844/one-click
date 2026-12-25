import { greatCircleKm, type Place } from './geo'

export interface City extends Place {
  zone: string
}

const city = (name: string, lat: number, lon: number, zone: string): City => ({ name, lat, lon, zone })

export const CITIES: City[] = [
  city('Amsterdam', 52.37, 4.9, 'Europe/Amsterdam'),
  city('Auckland', -36.85, 174.76, 'Pacific/Auckland'),
  city('Bangalore', 12.97, 77.59, 'Asia/Kolkata'),
  city('Berlin', 52.52, 13.4, 'Europe/Berlin'),
  city('Cairo', 30.04, 31.24, 'Africa/Cairo'),
  city('Cape Town', -33.92, 18.42, 'Africa/Johannesburg'),
  city('Chicago', 41.88, -87.63, 'America/Chicago'),
  city('Denver', 39.74, -104.99, 'America/Denver'),
  city('Dubai', 25.2, 55.27, 'Asia/Dubai'),
  city('Istanbul', 41.01, 28.98, 'Europe/Istanbul'),
  city('Jakarta', -6.21, 106.85, 'Asia/Jakarta'),
  city('Lagos', 6.52, 3.38, 'Africa/Lagos'),
  city('London', 51.51, -0.13, 'Europe/London'),
  city('Los Angeles', 34.05, -118.24, 'America/Los_Angeles'),
  city('Madrid', 40.42, -3.7, 'Europe/Madrid'),
  city('Mexico City', 19.43, -99.13, 'America/Mexico_City'),
  city('Mumbai', 19.08, 72.88, 'Asia/Kolkata'),
  city('Nairobi', -1.29, 36.82, 'Africa/Nairobi'),
  city('New York', 40.71, -74.01, 'America/New_York'),
  city('Paris', 48.86, 2.35, 'Europe/Paris'),
  city('San Francisco', 37.77, -122.42, 'America/Los_Angeles'),
  city('São Paulo', -23.55, -46.63, 'America/Sao_Paulo'),
  city('Seoul', 37.57, 126.98, 'Asia/Seoul'),
  city('Singapore', 1.35, 103.82, 'Asia/Singapore'),
  city('Stockholm', 59.33, 18.07, 'Europe/Stockholm'),
  city('Sydney', -33.87, 151.21, 'Australia/Sydney'),
  city('Tokyo', 35.68, 139.69, 'Asia/Tokyo'),
  city('Toronto', 43.65, -79.38, 'America/Toronto'),
]

export const DATA_CENTERS: Place[] = [
  { name: 'Mumbai', lat: 19.08, lon: 72.88 },
  { name: 'Hyderabad', lat: 17.39, lon: 78.49 },
  { name: 'Singapore', lat: 1.35, lon: 103.82 },
  { name: 'Virginia', lat: 39.04, lon: -77.49 },
  { name: 'Oregon', lat: 45.84, lon: -119.7 },
  { name: 'São Paulo', lat: -23.55, lon: -46.63 },
  { name: 'Dublin', lat: 53.35, lon: -6.26 },
  { name: 'Frankfurt', lat: 50.11, lon: 8.68 },
  { name: 'Cape Town', lat: -33.92, lon: 18.42 },
  { name: 'Tokyo', lat: 35.68, lon: 139.69 },
  { name: 'Sydney', lat: -33.87, lon: 151.21 },
]

/** A guess from the clock alone: the city that shares the time zone, else the one nearest its longitude. */
export const guessHome = (zone: string, minutesBehindUtc: number): City => {
  // Chrome still calls India's zone by its old name.
  const exact = CITIES.find((candidate) => candidate.zone === zone.replace('Calcutta', 'Kolkata'))
  if (exact) return exact
  const longitude = -minutesBehindUtc / 4
  return CITIES.toSorted((a, b) => Math.abs(a.lon - longitude) - Math.abs(b.lon - longitude))[0]
}

/** The shop runs in Mumbai, unless that is so near that there is no journey to show. */
export const defaultServer = (home: Place): Place => {
  const [mumbai, , singapore] = DATA_CENTERS
  return greatCircleKm(home, mumbai) > 2500 ? mumbai : singapore
}
