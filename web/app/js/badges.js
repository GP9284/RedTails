// Badges, worked out from the planes ticked and the flights in the logbook.
import { FLEET, NOSE_ART } from './names.js';
import { totals } from './journal.js';

/** Each badge says how far you've got towards it. */
export function badges({ flown, spotted, journal }) {
  const count = (regs, wanted) => wanted.filter((reg) => regs.has(reg)).length;
  const mine = new Set(flown);
  const seen = new Set([...flown, ...spotted]);
  const fleet = Object.values(FLEET).flatMap((planes) => Object.keys(planes));
  const badge = (name, detail, have, need) => ({ name, detail, have: Math.min(have, need), need, earned: have >= need });
  const art = Object.keys(NOSE_ART);
  return [
    badge('First flight', 'Fly on your first plane', count(mine, fleet), 1),
    badge('Ten tails', 'Fly on ten different planes', count(mine, fleet), 10),
    badge('Spotter', 'Spot ten planes', count(new Set(spotted), fleet), 10),
    badge('World traveller', 'Log flights using ten airports', totals(journal).airports, 10),
    ...Object.entries(FLEET).map(([type, planes]) =>
      badge(`Every ${type.replace(/^(Airbus|Boeing) /, '')}`, `Fly on all the ${type} planes`,
        count(mine, Object.keys(planes)), Object.keys(planes).length)),
    badge('Nose art collector', 'Fly on or spot every listed nose art', count(seen, art), art.length),
    badge('The whole fleet', 'Fly on every plane', count(mine, fleet), fleet.length),
  ];
}
