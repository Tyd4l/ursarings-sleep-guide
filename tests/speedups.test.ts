// src/engine/speedups.ts remembers values Neroli's Lab's simulator would recompute. Each must still
// match what their code computes, or a sync changed it and the speed-up must follow (or go).
import { Metronome } from 'sleepapi-common';
import { describe, expect, it } from 'vitest';
import '@/engine/speedups';

describe('speed-ups', () => {
  it("remember Metronome's skills exactly as their code lists them", () => {
    const getter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Metronome), 'metronomeSkills')?.get;
    expect(getter, 'their getter is gone: remove rememberMetronomeSkills').toBeDefined();
    const theirs = getter!.call(Metronome) as { name: string }[];
    expect(Metronome.metronomeSkills.map((s) => s.name)).toEqual(theirs.map((s) => s.name));
    expect(Object.isFrozen(Metronome.metronomeSkills)).toBe(true);
  });
});
