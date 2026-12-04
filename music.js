const track = document.querySelector('#soundtrack');
let context, entrance, proximity;
let level = 0;
let walkSession;

export function setMusicListener(position) {
  // Distances are in metres, from the seating area between sofa and TV.
  const distance = Math.hypot(position.x, position.z + 4.25);
  const next = .8 / (1 + (distance / 3.5) ** 2);
  if (Math.abs(next - level) < .0001) return;
  level = next;
  if (proximity) proximity.gain.setTargetAtTime(level, context.currentTime, .15);
}

export function setWalkMusic(walking) {
  if (walking === Boolean(walkSession)) return;
  if (walking) {
    walkSession = new AbortController();
    playWalkTrack(walkSession.signal);
  } else {
    walkSession.abort();
    walkSession = null;
    track.pause();
    if (entrance) {
      entrance.gain.cancelScheduledValues(context.currentTime);
      entrance.gain.setValueAtTime(0, context.currentTime);
    }
  }
}

async function playWalkTrack(signal) {
  try {
    if (!context) {
      context = new AudioContext();
      entrance = context.createGain();
      entrance.gain.value = 0;
      proximity = context.createGain();
      proximity.gain.value = level;
      context.createMediaElementSource(track).connect(entrance).connect(proximity).connect(context.destination);
    }
    // Fade only if the same Walk session is still active when playback starts.
    await Promise.all([context.resume(), track.play()]);
    if (signal.aborted) return;
    const now = context.currentTime;
    entrance.gain.setValueAtTime(0, now);
    entrance.gain.linearRampToValueAtTime(1, now + 2.5);
  } catch {
    // A temporarily blocked audio device can resume on the next user gesture.
    if (!signal.aborted) window.addEventListener('click', () => playWalkTrack(signal), {once:true, signal});
  }
}
