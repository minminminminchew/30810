import { createEntry } from './entry.js';
import { setWalkMusic, setMusicListener } from './music.js';

const buttons = Array.from(document.querySelectorAll('[data-mode]'));
const atmosphere = document.querySelector('#atmosphere');
const timeButtons = Array.from(atmosphere.querySelectorAll('[data-atmosphere]'));
const timeKey = '30810.walk.atmosphere';
let timeOfDay = 'day';
try {
  const saved = localStorage.getItem(timeKey);
  if (timeButtons.some(button => button.dataset.atmosphere === saved)) timeOfDay = saved;
} catch {}
function showTime() {
  for (const button of timeButtons)
    button.setAttribute('aria-pressed', String(button.dataset.atmosphere === timeOfDay));
}
showTime();
const furniture = document.querySelector('#furniture');
const host = document.querySelector('#viewer');
const message = document.querySelector('#message');
const pad = document.querySelector('#move-pad');
const isTouch = matchMedia('(any-pointer: coarse)');
let viewer;
let entered = false;
const entry = createEntry(() => {
  entered = true;
  viewer.enableInput();
  host.querySelector('canvas')?.focus({preventScroll:true});
});
let requested = 'global';
let visibleMode = null;
let timer;
let explained = false;
let retryNeeded = false;
let initializeTask;

function tell(text, duration = 0) {
  clearTimeout(timer);
  message.textContent = text;
  message.hidden = !text;
  if (duration) timer = setTimeout(() => { message.hidden = true; }, duration);
}

function showMode(mode) {
  atmosphere.hidden = mode !== 'walk' || visibleMode !== 'walk';
  buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
}

function ready(mode) {
  if (mode !== requested) return;
  visibleMode = mode;
  setWalkMusic(entered && mode === 'walk');
  if (!entered) entry.ready();
  furniture.disabled = false;
  retryNeeded = false;
  showMode(mode);
  if (mode === 'walk' && !explained) {
    explained = true;
    const hint = isTouch.matches
      ? 'Use the joystick to move. Drag to look around. Tap doors or roller blinds to operate them.'
      : 'Use WASD to move. Drag to look around. Click doors or roller blinds to operate them.';
    tell(hint, 5200);
  } else {
    tell('');
  }
}

function unavailable(error, mode) {
  if (mode && mode !== requested) return;
  console.error('Apartment initialization failed:', error);
  setWalkMusic(false);
  if (!entered) {
    entry.failed(/creating WebGL context/i.test(error?.message) ? 'WebGL 2 unavailable · Retry' : undefined);
    return;
  }
  retryNeeded = true;
  showMode(visibleMode || 'global');
  tell(mode === 'walk' ? 'Walk mode couldn’t load. Select Walk to try again.' : 'The 3D view is unavailable. Select a view to try again.');
}

function initialize() {
  if (initializeTask) return initializeTask;
  initializeTask = (async () => {
    try {
      const { mountViewer } = await import('./viewer.js');
      viewer = mountViewer(host, {
        fullUrl: './assets/apartment-full.glb',
        movePad: pad,
        onListenerPosition: setMusicListener,
        onReady: ready,
        onLoading: entry.loading,
        onError: unavailable
      });
      viewer.setAtmosphere?.(timeOfDay);
      await viewer.prepareEntry();
    } catch (error) {
      unavailable(error, requested);
    }
  })().finally(() => { initializeTask = undefined; });
  return initializeTask;
}

furniture.addEventListener('click', () => {
  const furnished = viewer.toggleFurniture();
  furniture.textContent = furnished ? 'Hide furniture' : 'Show furniture';
});
window.addEventListener('keydown', event => {
  if (event.key.toLowerCase() !== 'f' || event.repeat || event.metaKey || event.ctrlKey || event.altKey ||
      event.target?.closest?.('input, textarea, select, [contenteditable="true"]') || furniture.disabled || !entered) return;
  event.preventDefault();
  furniture.click();
});

for (const button of timeButtons) {
  button.addEventListener('click', () => {
    timeOfDay = button.dataset.atmosphere;
    viewer?.setAtmosphere?.(timeOfDay);
    showTime();
    try { localStorage.setItem(timeKey, timeOfDay); } catch {}
  });
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    const next = button.dataset.mode;
    if (visibleMode === next && requested === next && !retryNeeded) return;
    requested = next;
    showMode(next);
    tell('');
    timer = setTimeout(() => tell(next === 'walk' ? 'Loading walk mode…' : 'Loading overview…'), 600);
    viewer.setMode(next);
  });
}
initialize();
