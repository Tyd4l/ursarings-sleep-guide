// Speed-ups for Neroli's Lab's simulator that change no result. Their code is never edited
// (vendor/ is copied again by every sync): these only remember values it would recompute.
// tests/speedups.test.ts checks each still matches what their code computes.
import { Metronome } from 'sleepapi-common';

/**
 * Metronome's skills: their getter filters every skill in the game against a block list on each
 * trigger, about three quarters of a Togekiss's simulation time. The list is fixed game data, so it's
 * worked out once (frozen: their code only reads it). If the getter goes away, nothing is done.
 */
export function rememberMetronomeSkills() {
  const getter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Metronome), 'metronomeSkills')?.get;
  if (!getter || Object.prototype.hasOwnProperty.call(Metronome, 'metronomeSkills') || !Object.isExtensible(Metronome)) return;
  Object.defineProperty(Metronome, 'metronomeSkills', { value: Object.freeze(getter.call(Metronome)), configurable: true });
}

rememberMetronomeSkills();
