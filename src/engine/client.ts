// The window's side of the grading worker.
//   interactive: the Appraise screen. A new request cancels the one in progress (latest wins).
//   background:  Den re-grading. Requests queue up and run one after another.
// If workers can't start, appraisals run on the main thread instead (slower, but correct).
import { appraise, type Appraisal } from './appraisal';
import type { RatingOptions } from './rating';
import type { PokemonBuild } from './types';

export interface WorkerRequest {
  id: number;
  build: PokemonBuild;
  options: RatingOptions;
}
export type WorkerResponse = { id: number; appraisal: Appraisal } | { id: number; error: string };

export class Cancelled extends Error {
  constructor() {
    super('Superseded by a newer appraisal');
  }
}

type Pending = { request: WorkerRequest; resolve: (a: Appraisal) => void; reject: (e: Error) => void };

let nextId = 1;
let workersUnavailable = false;

class GradingWorker {
  private worker: Worker | null = null;
  private running: Pending | null = null;
  private queue: Pending[] = [];

  constructor(private readonly latestWins: boolean) {}

  run(build: PokemonBuild, options: RatingOptions): Promise<Appraisal> {
    // Plain copies: reactive proxies can't cross into a worker.
    const request: WorkerRequest = { id: nextId++, build: JSON.parse(JSON.stringify(build)), options: JSON.parse(JSON.stringify(options)) };
    if (workersUnavailable) return Promise.resolve().then(() => appraise(request.build, request.options));
    return new Promise((resolve, reject) => {
      const job = { request, resolve, reject };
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
      w.onmessage = (e: MessageEvent<WorkerResponse>) => this.finish(e.data);
      w.onerror = (e) => {
        e.preventDefault();
        this.fallBack(new Error(e.message || 'The grading worker failed'));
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

  private finish(response: WorkerResponse) {
    const job = this.running;
    if (!job || job.request.id !== response.id) return;
    this.running = null;
    if ('error' in response) job.reject(new Error(response.error));
    else job.resolve(response.appraisal);
    this.pump();
  }

  /** Workers don't work here: finish everything on the main thread from now on. */
  private fallBack(reason: Error) {
    console.warn('Grading worker unavailable, grading on the main thread:', reason.message);
    workersUnavailable = true;
    this.worker?.terminate();
    this.worker = null;
    const jobs = [...(this.running ? [this.running] : []), ...this.queue];
    this.running = null;
    this.queue = [];
    for (const job of jobs) {
      try {
        job.resolve(appraise(job.request.build, job.request.options));
      } catch (e) {
        job.reject(e instanceof Error ? e : new Error(String(e)));
      }
    }
  }
}

export const interactiveGrading = new GradingWorker(true);
export const backgroundGrading = new GradingWorker(false);
