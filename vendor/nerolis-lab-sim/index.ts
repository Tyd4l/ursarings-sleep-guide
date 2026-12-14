// Our entry point (not part of Neroli's Lab) into their simulators.
// src/ holds their backend files unmodified, as copied by scripts/sync-nerolis-lab.mjs.

// A team of up to five over many days, with cooking (weekly planner), or a team of one without
// (grading). Neroli's Lab runs it the same way in
// backend/src/services/api-service/production/production-service.ts (calculateTeam).
export { TeamSimulator } from '@src/services/simulation-service/team-simulator/team-simulator.js';
export { CookingState } from '@src/services/simulation-service/team-simulator/cooking-state/cooking-state.js';
export {
  defaultUserRecipes,
  type UserRecipeFlat,
  type UserRecipes,
} from '@src/services/simulation-service/team-simulator/cooking-state/cooking-utils.js';
export { createPreGeneratedRandom, type PreGeneratedRandom } from '@src/utils/random-utils/pre-generated-random.js';
// The help interval before energy, as the game shows it.
export { calculateHelpSpeedBeforeEnergy } from '@src/services/calculator/help/help-calculator.js';
