// Airports to choose from in the logbook: where Virgin Atlantic flies as of December 2026, seasonal
// routes included. Dropped routes are left out, and so is Dubai, paused until winter 2027.
// https://www.virginatlantic.com/en-US/where-we-fly lists them.
// Positions are to about a kilometre, which is plenty for adding up miles.
const UK = 'United Kingdom', US = 'United States';
const LIST = [
  ['LHR', 'London Heathrow', UK, 51.471, -0.462], ['MAN', 'Manchester', UK, 53.354, -2.275],
  ['EDI', 'Edinburgh', UK, 55.95, -3.373],
  ['JFK', 'New York JFK', US, 40.64, -73.779], ['BOS', 'Boston', US, 42.364, -71.005],
  ['IAD', 'Washington', US, 38.945, -77.456], ['ATL', 'Atlanta', US, 33.637, -84.428],
  ['MCO', 'Orlando', US, 28.429, -81.309], ['MIA', 'Miami', US, 25.793, -80.291],
  ['TPA', 'Tampa', US, 27.976, -82.533], ['LAS', 'Las Vegas', US, 36.08, -115.152],
  ['LAX', 'Los Angeles', US, 33.943, -118.408], ['SFO', 'San Francisco', US, 37.619, -122.375],
  ['SEA', 'Seattle', US, 47.449, -122.309], ['YYZ', 'Toronto', 'Canada', 43.677, -79.631],
  ['CUN', 'Cancún', 'Mexico', 21.037, -86.877], ['MBJ', 'Montego Bay', 'Jamaica', 18.504, -77.913],
  ['ANU', 'Antigua', 'Antigua and Barbuda', 17.137, -61.793], ['BGI', 'Barbados', 'Barbados', 13.075, -59.493],
  ['GND', 'Grenada', 'Grenada', 12.004, -61.786], ['SVD', 'St Vincent', 'Saint Vincent and the Grenadines', 13.157, -61.15],
  ['LOS', 'Lagos', 'Nigeria', 6.577, 3.321], ['JNB', 'Johannesburg', 'South Africa', -26.139, 28.246],
  ['CPT', 'Cape Town', 'South Africa', -33.965, 18.602], ['MLE', 'Malé', 'Maldives', 4.192, 73.529],
  ['DEL', 'Delhi', 'India', 28.567, 77.103], ['BOM', 'Mumbai', 'India', 19.089, 72.868],
  ['BLR', 'Bengaluru', 'India', 13.198, 77.706], ['ICN', 'Seoul', 'South Korea', 37.469, 126.451],
  ['HKT', 'Phuket', 'Thailand', 8.113, 98.317],
];

export const AIRPORTS = LIST.map(([code, city, country, lat, lon]) => ({ code, city, country, lat, lon }))
  .sort((a, b) => a.city.localeCompare(b.city, 'en-GB'));

export const airportByCode = (code) => AIRPORTS.find((a) => a.code === code) ?? null;
