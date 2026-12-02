// The election night theme: plays while a results night is on screen, with a switch in the corner.
import { useEffect, useState } from 'react';
import { musicPrefs, onMusicPrefs, setMusicPrefs, startMusic } from './music';

export function NightMusic() {
  const [p, setP] = useState(musicPrefs);
  useEffect(() => startMusic(), []);
  useEffect(() => onMusicPrefs(() => setP({ ...musicPrefs() })), []);
  return (
    <button
      type="button"
      className={`night-music ${p.on ? 'on' : ''}`}
      onClick={() => setMusicPrefs({ on: !p.on })}
      aria-pressed={p.on}
      aria-label={p.on ? 'Turn the election night music off' : 'Turn the election night music on'}
      data-sfx="tick"
    >
      <span aria-hidden="true">{p.on ? '♪' : '♪̸'}</span> {p.on ? 'Music on' : 'Music off'}
    </button>
  );
}
