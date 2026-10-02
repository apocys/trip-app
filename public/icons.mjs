/** Original interface symbols. Brand marks are sourced separately, never redrawn here. */
const paths = {
  wallet:'<path d="M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7M20 11h-5v6h5"/><path d="M16 14h.1"/>',
  sound:'<path d="M11 4 6 8H3v8h3l5 4V4ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  pause:'<path d="M8 4v16M16 4v16"/>',
  layers:'<path d="m3 7 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  locate:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  swap:'<path d="M8 3v17m-4-4 4 4 4-4M16 21V4m-4 4 4-4 4 4"/>',
  settings:'<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2" fill="white"/><circle cx="16" cy="12" r="2" fill="white"/><circle cx="10" cy="18" r="2" fill="white"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  share:'<path d="M12 16V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  route:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M7 5h8a4 4 0 0 1 0 8H9a4 4 0 0 0 0 8h8"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bed:'<path d="M3 18V8m18 10V8M3 15h18M5 15V9h14v6M8 9V6h8v3M3 18v3m18-3v3"/>',
  fuel:'<path d="M4 21V4h9v17M4 11h9M2 21h13M15 5l4 4v9a2 2 0 0 1-4 0v-4h-2"/><path d="m17 7 3-2"/>',
  bolt:'<path d="m13 2-9 12h7l-1 8 10-13h-7Z"/>',
  coffee:'<path d="M4 8h12v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4ZM16 9h2a3 3 0 0 1 0 6h-2M7 2v3m5-3v3M2 22h18"/>',
  food:'<path d="M4 2v7c0 3 6 3 6 0V2M7 2v20M20 2c-5 3-5 9 0 10V2Zm0 10v10"/>',
  phone:'<path d="m5 3 4-1 2 6-3 2c2 4 3 5 7 7l2-3 5 2-1 4c-1 4-8 1-12-3S1 4 5 3Z"/>',
  globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  save:'<path d="M5 3h14v19l-7-5-7 5Z"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  external:'<path d="M14 3h7v7m0-7-11 11M10 3H3v18h18v-7"/>',
  leaf:'<path d="M20 3c-14-2-21 12-10 16 8 3 11-9 10-16ZM5 22l11-13"/>',
  car:'<path d="m4 8 2-5h12l2 5M3 8h18v10H3ZM5 18v3m14-3v3M6 13h1m10 0h1"/>',
  star:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',
  users:'<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 5v2"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5Z"/>',
  parking:'<path d="M7 22V3h6a6 6 0 0 1 0 12H7"/>',
  lock:'<rect x="5" y="10" width="14" height="12" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 15v3"/>',
  map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16"/>'
};
export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.pin}</svg>`;
}
export function hydrateIcons(root=document) {
  root.querySelectorAll('[data-icon]').forEach(element=>{element.innerHTML=icon(element.getAttribute('data-icon'));});
}
