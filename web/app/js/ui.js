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

export const PLANE_PATH =
  'M12 1.5c.9 0 1.6.9 1.6 2.2v5.4l8.4 5v2.2l-8.4-2.6v5l2.4 1.8v1.8L12 21.2l-4 1.1v-1.8l2.4-1.8v-5L2 16.3v-2.2l8.4-5V3.7c0-1.3.7-2.2 1.6-2.2z';

export function planeIcon(rotation) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PLANE_PATH);
  path.setAttribute('transform', `rotate(${Math.round(rotation)} 12 12)`);
  svg.append(path);
  return svg;
}
