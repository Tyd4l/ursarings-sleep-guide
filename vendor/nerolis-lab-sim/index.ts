// Our entry point (not part of Neroli's Lab) into their single-Pokémon production simulator.
// src/ holds their backend files unmodified, as copied by scripts/sync-nerolis-lab.mjs.
export { setupAndRunProductionSimulation } from '@src/services/simulation-service/simulation-service.js';
export { calculateHelpSpeedBeforeEnergy } from '@src/services/calculator/help/help-calculator.js';
export type { ProductionStats } from '@src/domain/computed/production.js';
