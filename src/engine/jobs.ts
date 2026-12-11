// The work the engine worker does, shared by the worker and by the window's main-thread fallback.
// (Kept apart from client.ts so the worker never imports the code that starts workers.)
import { appraise, type AppraiseOptions } from './appraisal';
import { planTeam, reportTeam } from './planner';
import type { TeamCandidate, WeekSettings } from './team';
import type { PokemonBuild, ProductionContext } from './types';

export interface PlanRequestOptions {
  context?: ProductionContext;
  locked?: string[];
  excluded?: string[];
}

export type WorkerJob =
  | { kind: 'appraise'; build: PokemonBuild; options: AppraiseOptions }
  | { kind: 'plan'; candidates: TeamCandidate[]; week: WeekSettings; options: PlanRequestOptions }
  | { kind: 'report'; team: TeamCandidate[]; week: WeekSettings; context?: ProductionContext };
export type WorkerRequest = WorkerJob & { id: number };
export type WorkerResponse =
  | { id: number; result: unknown }
  | { id: number; error: string }
  | { id: number; progress: number };

/** Runs a job right here (the worker does the same on its side). */
export function runJob(job: WorkerJob, onProgress?: (share: number) => void): unknown {
  if (job.kind === 'appraise') return appraise(job.build, job.options);
  if (job.kind === 'plan') return planTeam(job.candidates, job.week, { ...job.options, onProgress });
  return reportTeam(job.team, job.week, { context: job.context });
}
