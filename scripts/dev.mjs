// `npm run dev`: the Vite dev server (hot reload) inside the real desktop window.
import { spawn } from 'node:child_process';
import electronPath from 'electron';
import { createServer } from 'vite';

const server = await createServer();
await server.listen();
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('Vite dev server did not start');

const electron = spawn(electronPath, ['.'], { stdio: 'inherit', env: { ...process.env, VITE_DEV_SERVER_URL: url } });
electron.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
