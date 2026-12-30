// Small helpers for building the screen.

/** Makes an element. Text is always added as text, so nothing from outside can become part of the page. */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

// A little airliner seen from above, nose up: white, with red engines, wingtips and tail.
// Our own drawing in the airline's colours. It deliberately carries no logo. style.css colours the parts.
export const LIVERY = [
  ['red', 'M21.5 35.5 12 42.5v3l10-2.7zM26.5 35.5l9.5 7v3l-10-2.7z'], // tailplane
  ['wing', 'M21.5 17 2.5 29.5v3.8L21.5 27.5zM26.5 17l19 12.5v3.8l-19-5.8z'],
  ['red', 'M2.5 29.5 9 25.2v6l-6.5 2.1zM45.5 29.5 39 25.2v6l6.5 2.1z'], // wingtips
  ['red', 'M11.5 20.5a2.5 2.5 0 0 1 5 0V27h-5zM31.5 20.5a2.5 2.5 0 0 1 5 0V27h-5z'], // engines
  ['body', 'M24 2.5c2.2 0 3.3 3 3.3 6.5v27c0 4-1.5 8.5-3.3 9.5-1.8-1-3.3-5.5-3.3-9.5V9c0-3.5 1.1-6.5 3.3-6.5z'],
  ['red', 'M24 30.5 25.6 36v8.5h-3.2V36z'], // fin
  ['glass', 'M21.9 8.6c.5-2.4 3.7-2.4 4.2 0-1.2-.7-3-.7-4.2 0z'], // cockpit
];

export function planeIcon(rotation) {
  const make = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);
  const svg = make('svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'livery');
  const turned = make('g');
  turned.setAttribute('transform', `rotate(${Math.round(rotation)} 24 24)`);
  for (const [part, d] of LIVERY) {
    const path = make('path');
    path.setAttribute('class', part);
    path.setAttribute('d', d);
    turned.append(path);
  }
  svg.append(turned);
  return svg;
}
