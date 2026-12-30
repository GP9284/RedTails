// Airports to choose from in the logbook: where Virgin Atlantic flies or has flown.
// Positions are to about a kilometre, which is plenty for adding up miles.
const UK = 'United Kingdom', US = 'United States';
const LIST = [
  ['LHR', 'London Heathrow', UK, 51.471, -0.462], ['LGW', 'London Gatwick', UK, 51.148, -0.19],
  ['MAN', 'Manchester', UK, 53.354, -2.275], ['EDI', 'Edinburgh', UK, 55.95, -3.373],
  ['GLA', 'Glasgow', UK, 55.872, -4.433], ['BHX', 'Birmingham', UK, 52.454, -1.748], ['BFS', 'Belfast', UK, 54.658, -6.216],
  ['JFK', 'New York JFK', US, 40.64, -73.779], ['EWR', 'Newark', US, 40.693, -74.169], ['BOS', 'Boston', US, 42.364, -71.005],
  ['IAD', 'Washington', US, 38.945, -77.456], ['ATL', 'Atlanta', US, 33.637, -84.428], ['MCO', 'Orlando', US, 28.429, -81.309],
  ['MIA', 'Miami', US, 25.793, -80.291], ['TPA', 'Tampa', US, 27.976, -82.533], ['ORD', 'Chicago', US, 41.979, -87.905],
  ['AUS', 'Austin', US, 30.195, -97.67], ['LAS', 'Las Vegas', US, 36.08, -115.152], ['LAX', 'Los Angeles', US, 33.943, -118.408],
  ['SFO', 'San Francisco', US, 37.619, -122.375], ['SEA', 'Seattle', US, 47.449, -122.309],
  ['YYZ', 'Toronto', 'Canada', 43.677, -79.631], ['YVR', 'Vancouver', 'Canada', 49.194, -123.184],
  ['CUN', 'Cancún', 'Mexico', 21.037, -86.877], ['HAV', 'Havana', 'Cuba', 22.989, -82.409],
  ['MBJ', 'Montego Bay', 'Jamaica', 18.504, -77.913], ['KIN', 'Kingston', 'Jamaica', 17.936, -76.788],
  ['NAS', 'Nassau', 'Bahamas', 25.039, -77.466], ['PUJ', 'Punta Cana', 'Dominican Republic', 18.567, -68.363],
  ['ANU', 'Antigua', 'Antigua and Barbuda', 17.137, -61.793], ['BGI', 'Barbados', 'Barbados', 13.075, -59.493],
  ['UVF', 'St Lucia', 'Saint Lucia', 13.733, -60.953], ['GND', 'Grenada', 'Grenada', 12.004, -61.786],
  ['TAB', 'Tobago', 'Trinidad and Tobago', 11.15, -60.832],
  ['TLV', 'Tel Aviv', 'Israel', 32.011, 34.887], ['DXB', 'Dubai', 'United Arab Emirates', 25.253, 55.364],
  ['RUH', 'Riyadh', 'Saudi Arabia', 24.958, 46.699], ['DEL', 'Delhi', 'India', 28.567, 77.103],
  ['BOM', 'Mumbai', 'India', 19.089, 72.868], ['BLR', 'Bengaluru', 'India', 13.198, 77.706],
  ['MLE', 'Malé', 'Maldives', 4.192, 73.529], ['MRU', 'Mauritius', 'Mauritius', -20.43, 57.684],
  ['SEZ', 'Seychelles', 'Seychelles', -4.674, 55.522], ['LOS', 'Lagos', 'Nigeria', 6.577, 3.321],
  ['ACC', 'Accra', 'Ghana', 5.605, -0.167], ['NBO', 'Nairobi', 'Kenya', -1.319, 36.928],
  ['JNB', 'Johannesburg', 'South Africa', -26.139, 28.246], ['CPT', 'Cape Town', 'South Africa', -33.965, 18.602],
  ['HKT', 'Phuket', 'Thailand', 8.113, 98.317], ['HKG', 'Hong Kong', 'Hong Kong', 22.309, 113.915],
  ['PVG', 'Shanghai', 'China', 31.143, 121.805], ['ICN', 'Seoul', 'South Korea', 37.469, 126.451],
  ['NRT', 'Tokyo Narita', 'Japan', 35.765, 140.386], ['HND', 'Tokyo Haneda', 'Japan', 35.552, 139.78],
  ['SYD', 'Sydney', 'Australia', -33.946, 151.177],
];

export const AIRPORTS = LIST.map(([code, city, country, lat, lon]) => ({ code, city, country, lat, lon }))
  .sort((a, b) => a.city.localeCompare(b.city, 'en-GB'));

export const airportByCode = (code) => AIRPORTS.find((a) => a.code === code) ?? null;
