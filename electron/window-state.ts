// Remembers the window's size, position and maximized state between runs.
import { app, screen, type BrowserWindow, type Rectangle } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface WindowState {
  bounds?: Rectangle;
  maximized?: boolean;
}

const file = () => join(app.getPath('userData'), 'window-state.json');

export function loadWindowState(defaults: { width: number; height: number }): { bounds: Partial<Rectangle>; maximized?: boolean } {
  try {
    const state = JSON.parse(readFileSync(file(), 'utf8')) as WindowState;
    const b = state.bounds;
    // Only reuse the position if it's still on a connected screen.
    if (b && screen.getAllDisplays().some((d) => rectsOverlap(d.workArea, b))) return { bounds: b, maximized: state.maximized };
    return { maximized: state.maximized, bounds: { width: b?.width ?? defaults.width, height: b?.height ?? defaults.height } };
  } catch {
    return { bounds: defaults };
  }
}

export function trackWindowState(win: BrowserWindow) {
  const save = () => {
    try {
      writeFileSync(file(), JSON.stringify({ bounds: win.getNormalBounds(), maximized: win.isMaximized() }));
    } catch {
      /* not worth failing over */
    }
  };
  win.on('close', save);
}

const rectsOverlap = (a: Rectangle, b: Rectangle) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
