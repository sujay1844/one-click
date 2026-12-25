import { describe, expect, it } from 'vitest'
import { CITIES, defaultServer, guessHome } from '../src/engine/cities'
import { greatCircleKm } from '../src/engine/geo'

describe('guessing home', () => {
  it('uses the time zone, then the clock offset', () => {
    expect(guessHome('Asia/Tokyo', -540).name).toBe('Tokyo')
    expect(guessHome('Asia/Kolkata', -330).name).toBe('Bangalore')
    expect(guessHome('Asia/Calcutta', -330).name).toBe('Bangalore')
    expect(guessHome('Etc/Unknown', 300).name).toBe('New York')
  })

  it('always leaves a journey worth showing', () => {
    expect(CITIES.every((city) => greatCircleKm(city, defaultServer(city)) > 2500)).toBe(true)
  })
})
