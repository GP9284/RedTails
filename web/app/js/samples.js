// Made-up flights, shown until a relay is set up. The page labels them as samples.
const airports = {
  LHR: { code: 'LHR', city: 'London', lat: 51.4706, lon: -0.46194 },
  MAN: { code: 'MAN', city: 'Manchester', lat: 53.3537, lon: -2.27495 },
  JFK: { code: 'JFK', city: 'New York', lat: 40.6398, lon: -73.7789 },
  LAX: { code: 'LAX', city: 'Los Angeles', lat: 33.9425, lon: -118.408 },
  LAS: { code: 'LAS', city: 'Las Vegas', lat: 36.0801, lon: -115.152 },
  BOS: { code: 'BOS', city: 'Boston', lat: 42.3643, lon: -71.0052 },
  MCO: { code: 'MCO', city: 'Orlando', lat: 28.4294, lon: -81.309 },
  BOM: { code: 'BOM', city: 'Mumbai', lat: 19.0887, lon: 72.8679 },
};

const plane = (hex, flight, r, t, lat, lon, alt_baro, gs, track, baro_rate = 0, seen_pos = 1) => ({
  hex, flight, r, t, lat, lon, alt_baro, gs, track, baro_rate, seen_pos,
});

const flights = [
  ['LHR', 'JFK', plane('demo01', 'VIR3', 'G-DEMA', 'A35K', 52.4, -38.0, 36000, 455, 262)],
  ['LAX', 'LHR', plane('demo02', 'VIR24M', 'G-DEMB', 'B789', 38.86, -102.37, 37000, 499, 63)],
  ['LAS', 'LHR', plane('demo03', 'VIR156T', 'G-DEMC', 'B789', 43.04, -101.22, 37000, 497, 56)],
  ['MCO', 'MAN', plane('demo04', 'VIR74', 'G-DEMD', 'A339', 49.9, -45.0, 39000, 540, 61, 0, 1500)],
  ['LHR', 'BOS', plane('demo05', 'VIR11', 'G-DEME', 'A339', 44.6, -64.9, 14000, 340, 242, -1600)],
  ['LHR', 'BOM', plane('demo06', 'VIR354', 'G-DEMF', 'A333', 50.2, 10.5, 33000, 505, 108, 900)],
  ['JFK', 'LHR', plane('demo07', 'VIR4', 'G-DEMG', 'A35K', 51.4712, -0.4885, 'ground', 8, 90)],
];

export const sampleAircraft = async () => flights.map(([, , aircraft]) => aircraft);

export const sampleRoute = async (callsign) => {
  const found = flights.find(([, , aircraft]) => aircraft.flight === callsign);
  return found ? { origin: airports[found[0]], destination: airports[found[1]] } : null;
};
