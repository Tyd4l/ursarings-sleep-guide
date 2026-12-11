// The window's side of the engine worker, which runs gradings and team plans off the main thread.
//   interactiveGrading: the Appraise screen. A new request cancels the one in progress (latest wins).
//   backgroundGrading:  Den re-grading. Requests queue up and run one after another.
//   teamPlanning:       the Weekly Team screen (latest wins).
// If workers can't start, the work runs on the main thread instead (slower, but correct).
import type { Appraisal, AppraiseOptions } from './appraisal';
import { runJob, type PlanRequestOptions, type WorkerJob, type WorkerRequest, type WorkerResponse } from './jobs';
import type { TeamPlan, TeamReport } from './planner';
import type { TeamCandidate, WeekSettings } from './team';
import type { PokemonBuild, ProductionContext } from './types';

export type { PlanRequestOptions } from './jobs';

export class Cancelled extends Error {
  constructor() {
    super('Superseded by a newer request');
  }
}

type Pending = {
  request: WorkerRequest;
  resolve: (result: unknown) => void;
  reject: (e: Error) => void;
  onProgress?: (share: number) => void;
};

let nextId = 1;
let workersUnavailable = false;

class EngineWorker {
  private worker: Worker | null = null;
  private running: Pending | null = null;
  private queue: Pending[] = [];

  constructor(private readonly latestWins: boolean) {}

  protected send<T>(job: WorkerJob, onProgress?: (share: number) => void): Promise<T> {
    // Plain copies: reactive proxies can't cross into a worker.
    const request = { ...JSON.parse(JSON.stringify(job)), id: nextId++ } as WorkerRequest;
    if (workersUnavailable) return Promise.resolve().then(() => runJob(request, onProgress) as T);
    return new Promise<T>((resolve, reject) => {
      const job: Pending = { request, resolve: resolve as (r: unknown) => void, reject, onProgress };
      if (this.latestWins) {
        for (const old of this.queue) old.reject(new Cancelled());
        this.queue = [];
        if (this.running) {
          this.running.reject(new Cancelled());
          this.running = null;
          this.worker?.terminate();
          this.worker = null;
        }
      }
      this.queue.push(job);
      this.pump();
    });
  }

  private start(): Worker | null {
    if (this.worker) return this.worker;
    try {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<WorkerResponse>) => this.receive(e.data);
      w.onerror = (e) => {
        e.preventDefault();
        this.fallBack(new Error(e.message || 'The engine worker failed'));
      };
      this.worker = w;
      return w;
    } catch (e) {
      this.fallBack(e instanceof Error ? e : new Error(String(e)));
      return null;
    }
  }

  private pump() {
    if (this.running || !this.queue.length) return;
    const job = this.queue.shift()!;
    this.running = job;
    const w = this.start();
    if (w) w.postMessage(job.request);
  }

  private receive(response: WorkerResponse) {
    const job = this.running;
    if (!job || job.request.id !== response.id) return;
    if ('progress' in response) {
      job.onProgress?.(response.progress);
      return;
    }
    this.running = null;
    if ('error' in response) job.reject(new Error(response.error));
    else job.resolve(response.result);
    this.pump();
  }

  /** Workers don't work here: finish everything on the main thread from now on. */
  private fallBack(reason: Error) {
    console.warn('Engine worker unavailable, working on the main thread:', reason.message);
    workersUnavailable = true;
    this.worker?.terminate();
    this.worker = null;
    const jobs = [...(this.running ? [this.running] : []), ...this.queue];
    this.running = null;
    this.queue = [];
    for (const job of jobs) {
      try {
        job.resolve(runJob(job.request, job.onProgress));
      } catch (e) {
        job.reject(e instanceof Error ? e : new Error(String(e)));
      }
    }
  }
}

class GradingWorker extends EngineWorker {
  run(build: PokemonBuild, options: AppraiseOptions): Promise<Appraisal> {
    return this.send<Appraisal>({ kind: 'appraise', build, options });
  }
}

class PlanningWorker extends EngineWorker {
  plan(candidates: TeamCandidate[], week: WeekSettings, options: PlanRequestOptions, onProgress?: (share: number) => void): Promise<TeamPlan> {
    return this.send<TeamPlan>({ kind: 'plan', candidates, week, options }, onProgress);
  }
  report(team: TeamCandidate[], week: WeekSettings, context?: ProductionContext): Promise<TeamReport> {
    return this.send<TeamReport>({ kind: 'report', team, week, context });
  }
}

export const interactiveGrading = new GradingWorker(true);
export const backgroundGrading = new GradingWorker(false);
export const teamPlanning = new PlanningWorker(true);
