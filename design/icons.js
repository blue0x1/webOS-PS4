// Line icons used by the mockups (24x24 grid).
const ICON = {
  wifi: '<path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M5 12.6a10 10 0 0 1 14 0"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><circle cx="12" cy="20" r=".9" fill="currentColor"/>',
  bt: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
  vol: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  play: '<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".9" fill="currentColor"/>',
  dots: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  pad: '<path d="M6 11h4M8 9v4"/><circle cx="15.5" cy="12" r=".8" fill="currentColor"/><circle cx="18" cy="10" r=".8" fill="currentColor"/><path d="M17.3 5H6.7a4 4 0 0 0-3.9 3.2l-1.6 7.6a2.6 2.6 0 0 0 4.6 2.1L8 15h8l2.2 2.9a2.6 2.6 0 0 0 4.6-2.1l-1.6-7.6A4 4 0 0 0 17.3 5z"/>',
  down: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 1 0 6 17"/><path d="M6 17h11.5"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  next: '<path d="m5 4 10 8-10 8z" fill="currentColor" stroke="none"/><path d="M19 5v14"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
};
document.querySelectorAll('[data-i]').forEach(el => {
  el.outerHTML = `<svg class="ic ${el.className}" style="${el.getAttribute('style') || ''}" viewBox="0 0 24 24">${ICON[el.dataset.i]}</svg>`;
});
// Tiles: <div class="tile" data-app="jellyfin">
const COLOR = { '2048': '#e8875a', browser: '#b06a36', camera: '#4f7fe8', crunchyroll: '#f36f1c', gallery: '#8b72c9',
  jellyfin: '#7b4fd8', kodi: '#1a9fd1', moonfin: '#1c8fd6', moonlight: '#4b5a8a', retroarch: '#3a3a46',
  settings: '#3552c9', store: '#4677ee', twitch: '#8c46ff', video: '#4f7fe8', videocall: '#f07a14', youtube: '#e8231d' };
document.querySelectorAll('[data-app]').forEach(el => {
  el.style.setProperty('--c', COLOR[el.dataset.app]);
  if (!el.querySelector('img')) el.insertAdjacentHTML('afterbegin', `<img src="icons/${el.dataset.app}.png">`);
});
