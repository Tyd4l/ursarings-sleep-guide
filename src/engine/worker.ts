// Runs gradings and team plans off the window's main thread, so the window never freezes.
// (Typed against the window's globals like the rest of the app; `post` is the worker's postMessage.)
import { runJob, type WorkerRequest, type WorkerResponse } from './jobs';

const post = (response: WorkerResponse) => (self as unknown as { postMessage(r: WorkerResponse): void }).postMessage(response);

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  const { id } = request;
  let lastSent = -1;
  try {
    const result = runJob(request, (share) => {
      // A few progress messages are plenty.
      if (share - lastSent >= 0.02 || share === 1) {
        lastSent = share;
        post({ id, progress: share });
      }
    });
    post({ id, result });
  } catch (e) {
    post({ id, error: e instanceof Error ? e.message : String(e) });
  }
};
