const icons = {
  radar: '<circle cx="12" cy="12" r="9.2"/><circle cx="12" cy="12" r="5.5"/><path d="m12 12 7.2-7.2"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  bookmark: '<path d="M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4z"/>',
  layers: '<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 11a20 20 0 0 0 18 0m-9 1v3"/>',
  sparkles: '<path d="M12 3c.9 5 3 7.1 8 8-5 .9-7.1 3-8 8-.9-5-3-7.1-8-8 5-.9 7.1-3 8-8Zm7 12v6m-3-3h6M5 3v4M3 5h4"/>',
  signal: '<path d="M4 19h2m1-4h3m1-4h3m1-4h3m1-4h1"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4 4"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5m-4.2-4a8 8 0 0 1 13.1-2L20 9m-16 6 2.1 3a8 8 0 0 0 13.1-2"/>',
  sliders: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="white"/><circle cx="15" cy="17" r="2" fill="white"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  clock: '<circle cx="12" cy="12" r="8.7"/><path d="M12 7.5V12l3.3 2"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  laptop: '<rect x="4.5" y="5" width="15" height="11" rx="1.3"/><path d="M3 19h18"/>',
  building: '<path d="M5 21V4h14v17M3 21h18M9 8h.01M15 8h.01M9 12h.01M15 12h.01M10 21v-5h4v5"/>',
  star: '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6.2-5.4-3-5.4 3 1.2-6.2L3.3 9.3l6.1-.7z"/>'
};

export const icon = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + icons[name] + '</svg>';
