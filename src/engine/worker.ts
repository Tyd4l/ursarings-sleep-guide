// Runs appraisals off the window's main thread, so the window never freezes while grading.
// (Typed against the window's globals like the rest of the app; `post` is the worker's postMessage.)
import { appraise } from './appraisal';
import type { WorkerRequest, WorkerResponse } from './client';

const post = (response: WorkerResponse) => (self as unknown as { postMessage(r: WorkerResponse): void }).postMessage(response);

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, build, options } = event.data;
  try {
    post({ id, appraisal: appraise(build, options) });
  } catch (e) {
    post({ id, error: e instanceof Error ? e.message : String(e) });
  }
};
