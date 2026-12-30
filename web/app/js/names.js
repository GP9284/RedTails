// Every Virgin Atlantic aircraft has a name. These are as listed on the airline's "Meet our fleet"
// page (https://www.virginatlantic.com/en-US/experience/meet-our-fleet), read in December 2026.
// Add new aircraft here as they join.
export const NAMES = {
  // Airbus A350-1000
  'G-VBOB': 'Soul Rebel',
  'G-VDOT': 'Ruby Slipper',
  'G-VELJ': 'Benny Jet',
  'G-VEVE': 'Fearless Lady',
  'G-VJAM': 'Queen of Hearts',
  'G-VLIB': 'Lady Emmeline',
  'G-VLUX': 'Red Velvet',
  'G-VNVR': 'Wendy Darling',
  'G-VPOP': 'Mamma Mia',
  'G-VPRD': 'Rain Bow',
  'G-VRNB': 'Purple Rain',
  'G-VTEA': 'Rosie Lee',
  // Airbus A330neo
  'G-VEII': 'Queen of the Skies',
  'G-VEYR': 'Jane Air',
  'G-VJAZ': 'Billie Holiday',
  'G-VLDY': 'Eliza Doolittle',
  'G-VMAN': 'Champagne Supernova',
  'G-VPIE': 'Cherry Bakewell',
  'G-VRIF': 'Joan Jet',
  'G-VSRB': 'Ruby Rebel',
  'G-VTOM': 'Space Oddity',
  // Airbus A330-300
  'G-VGEM': 'Diamond Girl',
  'G-VLUV': 'Lady Love',
  'G-VRAY': 'Miss Sunshine',
  'G-VSXY': 'Beauty Queen',
  'G-VUFO': 'Lady Stardust',
  'G-VWAG': 'Miss England',
  // Boeing 787-9
  'G-VAHH': 'Dream Girl',
  'G-VBEL': 'Lady Freedom',
  'G-VBOW': 'Amazing Grace',
  'G-VBZZ': 'Queen Bee',
  'G-VCRU': 'Olivia-Rae',
  'G-VDIA': 'Lucy in the Sky',
  'G-VFAN': 'Pin Up Girl',
  'G-VMAP': 'West End Girl',
  'G-VNEW': 'Birthday Girl',
  'G-VNYL': 'Penny Lane',
  'G-VOOH': 'Miss Chief',
  'G-VOWS': 'Maid Marian',
  'G-VSPY': 'Miss Moneypenny',
  'G-VWHO': 'Mystery Girl',
  'G-VWOO': 'Leading Lady',
  'G-VYUM': 'Ruby Murray',
  'G-VZIG': 'Dream Jeannie',
};

/** Null for an aircraft that isn't listed, such as a new or leased one. */
export const planeName = (registration) => NAMES[registration?.toUpperCase()] ?? null;
