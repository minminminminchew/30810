import { START_POSE, clearsFurniture, moveWithinPlan } from './navigation.js';

const EYE_HEIGHT = 1.57;
const WALK_SPEED = 1.65;
const TURN_SPEED = 1.6;
const MAX_PITCH = Math.PI * 0.435;
const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createWalkController({camera, canvas, movePad, onChange, doorWalls, furnitureDoorWalls}) {
  const keys = new Set();
  let active = false;
  let furnished = true;
  const lastClear = camera.position.clone().set(START_POSE.x, EYE_HEIGHT, START_POSE.z);
  function setFurnished(next) {
    if (clearsFurniture(camera.position.x, camera.position.z, furnitureDoorWalls())) lastClear.copy(camera.position);
    else if (next) camera.position.copy(lastClear);
    furnished = next;
  }
  let yaw = START_POSE.yaw;
  let pitch = START_POSE.pitch;
  let lastTime = null;
  let lookPointer = null;
  let lookX = 0;
  let lookY = 0;
  let padPointer = null;
  let stickX = 0;
  let stickForward = 0;
  let gestureEvents;

  camera.position.set(START_POSE.x, EYE_HEIGHT, START_POSE.z);
  camera.rotation.order = 'YXZ';
  function updateRotation() {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  updateRotation();

  function hasInput() {
    return keys.size > 0 || stickX !== 0 || stickForward !== 0;
  }

  function requestFrame() {
    if (!active || !hasInput()) return;
    if (lastTime === null) lastTime = performance.now();
    onChange();
  }

  function advance(now) {
    if (!active || !hasInput()) {
      lastTime = null;
      return false;
    }
    const dt = lastTime === null ? 0 : Math.min(0.1, Math.max(0,(now - lastTime) / 1000));
    lastTime = now;
    const left = Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'));
    let changed = false;
    if (left && dt) {
      yaw += TURN_SPEED * dt * left;
      updateRotation();
      changed = true;
    }
    const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown')) + stickForward;
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + stickX;
    if ((right || forward) && dt) {
      const distance = dt * WALK_SPEED / Math.max(1, Math.hypot(right, forward));
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const dx = distance * (right * cos - forward * sin);
      const dz = distance * (-right * sin - forward * cos);
      const {x, z} = moveWithinPlan(camera.position.x, camera.position.z, dx, dz, doorWalls(), furnished);
      if (x !== camera.position.x || z !== camera.position.z) {
        camera.position.set(x, EYE_HEIGHT, z);
        if (!furnished && clearsFurniture(x,z,furnitureDoorWalls())) lastClear.copy(camera.position);
        changed = true;
      }
    }
    return changed || dt === 0;
  }

  function stopFrameIfIdle() {
    if (!hasInput()) {
      lastTime = null;
    }
  }
  function onKeyDown(event) {
    if (!KEYS.has(event.code) || event.ctrlKey || event.altKey || event.metaKey ||
        event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    keys.add(event.code);
    requestFrame();
  }
  function onKeyUp(event) {
    if (!keys.has(event.code)) return;
    if (advance(performance.now())) onChange();
    keys.delete(event.code);
    event.preventDefault();
    stopFrameIfIdle();
  }

  function startLook(event) {
    if (lookPointer !== null || event.button !== 0) return;
    if (event.cancelable) event.preventDefault();
    lookPointer = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
    canvas.focus({preventScroll: true});
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  }
  function look(event) {
    if (event.pointerId !== lookPointer) return;
    const dx = event.clientX - lookX;
    const dy = event.clientY - lookY;
    lookX = event.clientX;
    lookY = event.clientY;
    if (!dx && !dy) return;
    const sensitivity = event.pointerType === 'touch' ? 0.0055 : 0.004;
    yaw -= dx * sensitivity;
    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch - dy * sensitivity));
    updateRotation();
    onChange();
  }
  function endLook(event) {
    if (event.pointerId !== lookPointer) return;
    const id = lookPointer;
    lookPointer = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.style.cursor = 'grab';
  }

  function resetStick() {
    stickX = 0;
    stickForward = 0;
    movePad.style.setProperty('--nub-x', '0px');
    movePad.style.setProperty('--nub-y', '0px');
    stopFrameIfIdle();
  }
  function moveStick(event) {
    if (event.pointerId !== padPointer) return;
    const rect = movePad.getBoundingClientRect();
    const radius = Math.max(1, Math.min(rect.width, rect.height) * 0.31);
    const dx = event.clientX - rect.left - rect.width / 2;
    const dy = event.clientY - rect.top - rect.height / 2;
    const length = Math.hypot(dx, dy);
    const amount = Math.min(1, length / radius);
    const response = Math.max(0, (amount - 0.12) / 0.88);
    const ux = dx / (length || 1), uy = dy / (length || 1);
    movePad.style.setProperty('--nub-x', (ux * amount * radius) + 'px');
    movePad.style.setProperty('--nub-y', (uy * amount * radius) + 'px');
    stickX = ux * response;
    stickForward = -uy * response;
    if (hasInput()) requestFrame();
    else stopFrameIfIdle();
  }
  function startStick(event) {
    if (padPointer !== null || event.button !== 0) return;
    if (event.cancelable) event.preventDefault();
    padPointer = event.pointerId;
    movePad.setPointerCapture(padPointer);
    moveStick(event);
  }
  function endStick(event) {
    if (event.pointerId !== padPointer) return;
    const id = padPointer;
    padPointer = null;
    if (movePad.hasPointerCapture(id)) movePad.releasePointerCapture(id);
    resetStick();
  }
  function clearInput() {
    keys.clear();
    if (lookPointer !== null) endLook({pointerId: lookPointer});
    if (padPointer !== null) endStick({pointerId: padPointer});
    resetStick();
  }
  function onVisibility() {
    if (document.hidden) clearInput();
  }
  function activate() {
    if (active) return;
    active = true;
    movePad.hidden = false;
    gestureEvents = new AbortController();
    const options = {signal: gestureEvents.signal};
    for (const [element, down, move, up] of [
      [canvas, startLook, look, endLook],
      [movePad, startStick, moveStick, endStick]
    ]) {
      element.addEventListener('pointerdown', down, options);
      element.addEventListener('pointermove', move, options);
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        element.addEventListener(name, up, options);
      }
    }
    window.addEventListener('keydown', onKeyDown, options);
    window.addEventListener('keyup', onKeyUp, options);
    window.addEventListener('blur', clearInput, options);
    document.addEventListener('visibilitychange', onVisibility, options);
    canvas.style.cursor = 'grab';
    onChange();
  }
  function deactivate() {
    if (!active) return;
    active = false;
    clearInput();
    gestureEvents.abort();
    movePad.hidden = true;
  }

  movePad.hidden = true;
  return {activate, deactivate, advance, setFurnished, dispose: deactivate};
}
