import questions from './gameData.json';

// Simple seeded random number generator (Mulberry32)
export function seededRandom(seed: number) {
  return function () {
    var t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getQuestions(count: number = 5, category?: string, seed?: number) {
  const rng = seed ? seededRandom(seed) : Math.random;

  // Filter by category if provided
  let pool = questions;
  if (category) {
    pool = questions.filter((q) => q.category === category);
  }

  // Shuffle copy of questions
  const shuffled = [...pool].sort(() => 0.5 - rng());
  return shuffled.slice(0, count);
}

export const SOUND_EFFECTS = {
  click: 'squish',
};
