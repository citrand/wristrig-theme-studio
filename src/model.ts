/**
 * Theme document model.
 *
 * The document is the WristRig `theme.json` manifest itself. The Studio adds one concept on top:
 * a *screen* is anything with its own canvas (the wrist panel, each floating window, each modal),
 * and a *frame* is one of that screen's states. Nodes are addressed by screen + frame + child path.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ThemeNode {
  type: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  flex?: number;
  children?: ThemeNode[];
  [key: string]: any;
}

export interface CanvasConfig {
  width: number;
  height: number;
  transparent?: boolean;
}

export interface SwipeConfig {
  order?: string[];
  left?: string;
  right?: string;
  up?: string;
  down?: string;
  wrap?: boolean;
  threshold_px?: number;
}

export interface WindowDef {
  width_meters?: number;
  distance_meters?: number;
  curvature?: number;
  canvas?: CanvasConfig;
  root: ThemeNode;
  default_state?: string;
  states?: Record<string, ThemeNode>;
  swipe?: SwipeConfig;
  [key: string]: any;
}

export interface ThemeColorPreset {
  label?: string;
  accent: string;
}

export interface ThemeManifest {
  schema_version: number;
  id: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
  canvas: CanvasConfig;
  style: Record<string, any>;
  animation?: Record<string, any>;
  swipe?: SwipeConfig;
  default_state?: string;
  default_color?: string;
  colors?: Record<string, ThemeColorPreset>;
  root: ThemeNode;
  states: Record<string, ThemeNode>;
  modals?: Record<string, ThemeNode>;
  windows?: Record<string, WindowDef>;
  [key: string]: any;
}

export const WRIST = 'wrist';

export type ScreenKind = 'wrist' | 'window' | 'modal';

export interface ScreenInfo {
  id: string;
  kind: ScreenKind;
  /** Window / modal id (empty for the wrist panel). */
  key: string;
  canvas: { width: number; height: number };
  frames: string[];
  defaultFrame: string | null;
  /** True when the root tree contains a `state_switch`, i.e. frames are actually shown. */
  hasSwitch: boolean;
}

export interface Addr {
  screen: string;
  /** `null` = the screen's shared root tree, otherwise the state (frame) name. */
  frame: string | null;
  path: number[];
}

export function splitScreen(id: string): [ScreenKind, string] {
  if (id.startsWith('window:')) return ['window', id.slice(7)];
  if (id.startsWith('modal:')) return ['modal', id.slice(6)];
  return ['wrist', ''];
}

export function addrKey(a: Addr): string {
  return `${a.frame ?? '@'}|${a.path.join('.')}`;
}

export function parseAddrKey(screen: string, key: string): Addr {
  const [frame, path] = key.split('|');
  return {
    screen,
    frame: frame === '@' ? null : frame,
    path: path ? path.split('.').map(Number) : [],
  };
}

export function sameAddr(a: Addr | null, b: Addr | null): boolean {
  if (!a || !b) return false;
  return a.screen === b.screen && addrKey(a) === addrKey(b);
}

export function parentOf(a: Addr): Addr | null {
  if (a.path.length === 0) return null;
  return { ...a, path: a.path.slice(0, -1) };
}

export function childOf(a: Addr, index: number): Addr {
  return { ...a, path: [...a.path, index] };
}

export function rootOf(m: ThemeManifest, screen: string): ThemeNode | null {
  const [kind, key] = splitScreen(screen);
  if (kind === 'wrist') return m.root;
  if (kind === 'window') return m.windows?.[key]?.root ?? null;
  return m.modals?.[key] ?? null;
}

export function statesOf(m: ThemeManifest, screen: string): Record<string, ThemeNode> | null {
  const [kind, key] = splitScreen(screen);
  if (kind === 'wrist') return m.states ?? null;
  if (kind === 'window') return m.windows?.[key]?.states ?? null;
  return null;
}

export function treeOf(m: ThemeManifest, a: Pick<Addr, 'screen' | 'frame'>): ThemeNode | null {
  if (a.frame == null) return rootOf(m, a.screen);
  return statesOf(m, a.screen)?.[a.frame] ?? null;
}

export function nodeAt(m: ThemeManifest, a: Addr | null): ThemeNode | null {
  if (!a) return null;
  let cur = treeOf(m, a);
  for (const i of a.path) {
    cur = cur?.children?.[i] ?? null;
    if (!cur) return null;
  }
  return cur;
}

export function isContainer(n: ThemeNode | null): boolean {
  return !!n && (n.type === 'row' || n.type === 'col' || n.type === 'column');
}

export function isFree(n: ThemeNode | null): boolean {
  return !!n && (n.x != null || n.y != null);
}

export type Arrange = 'free' | 'row' | 'col';

/** How a container lays out its children. An empty container counts as free. */
export function arrangeOf(n: ThemeNode): Arrange {
  const kids = n.children ?? [];
  if (kids.length === 0 || kids.every((c) => isFree(c))) return 'free';
  return n.type === 'row' ? 'row' : 'col';
}

export function hasSwitch(n: ThemeNode | null): boolean {
  if (!n) return false;
  if (n.type === 'state_switch') return true;
  return (n.children ?? []).some(hasSwitch);
}

export function getScreen(m: ThemeManifest, id: string): ScreenInfo | null {
  const [kind, key] = splitScreen(id);
  const root = rootOf(m, id);
  if (!root) return null;
  const states = statesOf(m, id) ?? {};
  const frames = Object.keys(states);
  let canvas = m.canvas;
  let def: string | undefined = m.default_state;
  if (kind === 'window') {
    const win = m.windows![key];
    canvas = win.canvas ?? { width: 760, height: 560 };
    def = win.default_state;
  }
  return {
    id,
    kind,
    key,
    canvas: { width: canvas?.width ?? 760, height: canvas?.height ?? 560 },
    frames,
    defaultFrame: def && frames.includes(def) ? def : (frames[0] ?? null),
    hasSwitch: hasSwitch(root),
  };
}

export function listScreens(m: ThemeManifest): ScreenInfo[] {
  const ids = [
    WRIST,
    ...Object.keys(m.windows ?? {}).map((k) => `window:${k}`),
    ...Object.keys(m.modals ?? {}).map((k) => `modal:${k}`),
  ];
  return ids.map((id) => getScreen(m, id)).filter((s): s is ScreenInfo => !!s);
}

/** Clone, mutate the clone in place, return it. */
export function produce(m: ThemeManifest, fn: (draft: ThemeManifest) => void): ThemeManifest {
  const draft = structuredClone(m);
  fn(draft);
  return draft;
}

export function walk(n: ThemeNode | null, fn: (n: ThemeNode, path: number[]) => void, path: number[] = []): void {
  if (!n) return;
  fn(n, path);
  (n.children ?? []).forEach((c, i) => walk(c, fn, [...path, i]));
}

/** Visit every tree in the document with its screen and frame. */
export function walkAll(
  m: ThemeManifest,
  fn: (n: ThemeNode, addr: Addr) => void
): void {
  for (const s of listScreens(m)) {
    walk(rootOf(m, s.id), (n, path) => fn(n, { screen: s.id, frame: null, path }));
    for (const f of s.frames) {
      walk(statesOf(m, s.id)![f], (n, path) => fn(n, { screen: s.id, frame: f, path }));
    }
  }
}

const COMMAND_PROPS = ['on_click', 'on_change', 'on_select', 'on_item_click'];

/** Rewrite every command string in the document (buttons, tab items, swipe gestures). */
function mapCommands(m: ThemeManifest, screenFilter: string | null, fn: (cmd: string) => string): void {
  walkAll(m, (n, addr) => {
    if (screenFilter && addr.screen !== screenFilter) return;
    for (const p of COMMAND_PROPS) {
      if (typeof n[p] === 'string') n[p] = fn(n[p]);
    }
    if (Array.isArray(n.items)) {
      for (const it of n.items) {
        if (it && typeof it.on_click === 'string') it.on_click = fn(it.on_click);
      }
    }
  });
  const swipes: Array<SwipeConfig | undefined> = [];
  if (!screenFilter || screenFilter === WRIST) swipes.push(m.swipe);
  for (const [k, w] of Object.entries(m.windows ?? {})) {
    if (!screenFilter || screenFilter === `window:${k}`) swipes.push(w.swipe);
  }
  for (const sw of swipes) {
    if (!sw) continue;
    for (const d of ['left', 'right', 'up', 'down'] as const) {
      if (typeof sw[d] === 'string') sw[d] = fn(sw[d]!);
    }
  }
}

export function uniqueName(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base;
  let i = 2;
  while (taken.includes(`${base}${i}`)) i++;
  return `${base}${i}`;
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/* ---------- frame (state) operations ---------- */

function ensureStates(m: ThemeManifest, screen: string): Record<string, ThemeNode> | null {
  const [kind, key] = splitScreen(screen);
  if (kind === 'wrist') return (m.states ??= {});
  if (kind === 'window') return (m.windows![key].states ??= {});
  return null;
}

function setDefaultFrame(m: ThemeManifest, screen: string, frame: string | undefined): void {
  const [kind, key] = splitScreen(screen);
  if (kind === 'wrist') m.default_state = frame;
  else if (kind === 'window') m.windows![key].default_state = frame;
}

export function emptyFrame(canvas: { width: number; height: number }): ThemeNode {
  return { type: 'col', w: canvas.width, h: canvas.height, children: [] };
}

/** Make sure the screen shows frames: add a `state_switch` to the root when it has none. */
export function ensureSwitch(m: ThemeManifest, screen: string): void {
  const root = rootOf(m, screen);
  const info = getScreen(m, screen);
  if (!root || !info || info.kind === 'modal' || hasSwitch(root)) return;
  root.children ??= [];
  if (arrangeOf(root) === 'free') {
    root.children.unshift({ type: 'state_switch', x: 0, y: 0, w: info.canvas.width, h: info.canvas.height });
  } else {
    root.children.push({ type: 'state_switch', flex: 1 });
  }
}

export function addFrame(m: ThemeManifest, screen: string, base: string, copyFrom?: string): string | null {
  const states = ensureStates(m, screen);
  const info = getScreen(m, screen);
  if (!states || !info) return null;
  const name = uniqueName(sanitizeId(base) || 'frame', Object.keys(states));
  const sw = findSwitchSize(rootOf(m, screen), info.canvas);
  states[name] = copyFrom && states[copyFrom] ? structuredClone(states[copyFrom]) : emptyFrame(sw);
  ensureSwitch(m, screen);
  if (!info.defaultFrame) setDefaultFrame(m, screen, name);
  return name;
}

/** Size hint for a new frame: the `state_switch` box if it is explicitly sized, else the canvas. */
function findSwitchSize(root: ThemeNode | null, canvas: { width: number; height: number }) {
  let found: ThemeNode | null = null;
  walk(root, (n) => {
    if (n.type === 'state_switch' && !found) found = n;
  });
  const sw = found as ThemeNode | null;
  return { width: sw?.w ?? canvas.width, height: sw?.h ?? canvas.height };
}

export function renameFrame(m: ThemeManifest, screen: string, from: string, toRaw: string): string {
  const states = ensureStates(m, screen);
  const to = sanitizeId(toRaw);
  if (!states || !states[from] || !to || to === from || states[to]) return from;
  // Preserve frame order while swapping the key.
  const entries = Object.entries(states).map(([k, v]) => [k === from ? to : k, v] as const);
  for (const k of Object.keys(states)) delete states[k];
  for (const [k, v] of entries) states[k] = v;

  mapCommands(m, screen, (cmd) =>
    cmd
      .split(';')
      .map((part) => (part === `set_state:${from}` ? `set_state:${to}` : part))
      .join(';')
  );
  walkAll(m, (n, addr) => {
    if (addr.screen !== screen) return;
    if (n.active_state === from) n.active_state = to;
    if (n.after_click_state === from) n.after_click_state = to;
    if (Array.isArray(n.items)) {
      for (const it of n.items) if (it?.state === from) it.state = to;
    }
  });
  const [kind, key] = splitScreen(screen);
  const host: any = kind === 'wrist' ? m : m.windows![key];
  if (host.default_state === from) host.default_state = to;
  if (host.swipe?.order) host.swipe.order = host.swipe.order.map((s: string) => (s === from ? to : s));
  for (const d of ['left', 'right', 'up', 'down']) {
    if (host.swipe?.[d] === from) host.swipe[d] = to;
  }
  if (host.state_sizes?.[from]) {
    host.state_sizes[to] = host.state_sizes[from];
    delete host.state_sizes[from];
  }
  return to;
}

export function deleteFrame(m: ThemeManifest, screen: string, name: string): void {
  const states = ensureStates(m, screen);
  if (!states || !states[name]) return;
  delete states[name];
  const [kind, key] = splitScreen(screen);
  const host: any = kind === 'wrist' ? m : m.windows![key];
  if (host.default_state === name) host.default_state = Object.keys(states)[0];
  if (host.swipe?.order) host.swipe.order = host.swipe.order.filter((s: string) => s !== name);
}

export function setDefault(m: ThemeManifest, screen: string, name: string): void {
  setDefaultFrame(m, screen, name);
}

/* ---------- screen operations ---------- */

export function addWindow(m: ThemeManifest, base: string): string {
  m.windows ??= {};
  const key = uniqueName(sanitizeId(base) || 'window', Object.keys(m.windows));
  m.windows[key] = {
    width_meters: 0.5,
    distance_meters: 0.7,
    curvature: 0.06,
    canvas: { width: 720, height: 480, transparent: true },
    root: { type: 'col', w: 720, h: 480, card: 'bg', radius: 28, shadow: true, children: [] },
    states: {},
  };
  return `window:${key}`;
}

export function addModal(m: ThemeManifest, base: string): string {
  m.modals ??= {};
  const key = uniqueName(sanitizeId(base) || 'popup', Object.keys(m.modals));
  m.modals[key] = { type: 'col', w: 300, h: 180, card: 'surface', radius: 20, shadow: true, children: [] };
  return `modal:${key}`;
}

const WINDOW_VERBS = ['open_window', 'close_window', 'toggle_window', 'window_curve', 'window_lock'];
const MODAL_VERBS = ['open_modal', 'toggle_modal'];

export function renameScreen(m: ThemeManifest, screen: string, toRaw: string): string {
  const [kind, from] = splitScreen(screen);
  const to = sanitizeId(toRaw);
  if (kind === 'wrist' || !to || to === from) return screen;
  const bag: Record<string, any> = kind === 'window' ? (m.windows ??= {}) : (m.modals ??= {});
  if (bag[to]) return screen;
  const entries = Object.entries(bag).map(([k, v]) => [k === from ? to : k, v] as const);
  for (const k of Object.keys(bag)) delete bag[k];
  for (const [k, v] of entries) bag[k] = v;
  const verbs = kind === 'window' ? WINDOW_VERBS : MODAL_VERBS;
  mapCommands(m, null, (cmd) => {
    for (const v of verbs) if (cmd === `${v}:${from}`) return `${v}:${to}`;
    return cmd;
  });
  if (kind === 'window') {
    // Window status keys (`_win.<id>.curved`, ...) are referenced from labels and status lights.
    walkAll(m, (n) => {
      for (const [k, v] of Object.entries(n)) {
        if (typeof v === 'string' && v.includes(`_win.${from}.`)) {
          n[k] = v.split(`_win.${from}.`).join(`_win.${to}.`);
        }
      }
    });
  }
  return `${kind}:${to}`;
}

export function deleteScreen(m: ThemeManifest, screen: string): void {
  const [kind, key] = splitScreen(screen);
  if (kind === 'window') delete m.windows?.[key];
  if (kind === 'modal') delete m.modals?.[key];
}

/* ---------- commands ---------- */

export interface ParsedCommand {
  kind: string;
  arg: string;
  extra: string;
}

/** Commands the Studio can present as a plain choice; anything else is kept verbatim as `raw`. */
export const COMMAND_KINDS = [
  'none',
  'set_state',
  'open_window',
  'close_window',
  'toggle_window',
  'open_modal',
  'close_modal',
  'toggle_modal',
  'toggle_widget_float',
  'widget',
  'cycle_theme',
  'window_curve',
  'window_lock',
  'raw',
] as const;

export function parseCommand(cmd: string | undefined): ParsedCommand {
  const c = (cmd ?? '').trim();
  if (!c) return { kind: 'none', arg: '', extra: '' };
  if (c === 'cycle_theme' || c === 'close_modal') return { kind: c, arg: '', extra: '' };
  if (c.includes(';')) return { kind: 'raw', arg: c, extra: '' };
  const i = c.indexOf(':');
  if (i > 0) {
    const verb = c.slice(0, i);
    const rest = c.slice(i + 1);
    if (verb === 'widget') {
      const j = rest.indexOf(':');
      return j > 0
        ? { kind: 'widget', arg: rest.slice(0, j), extra: rest.slice(j + 1) }
        : { kind: 'widget', arg: rest, extra: '' };
    }
    if ((COMMAND_KINDS as readonly string[]).includes(verb)) return { kind: verb, arg: rest, extra: '' };
  }
  return { kind: 'raw', arg: c, extra: '' };
}

export function buildCommand(p: ParsedCommand): string {
  switch (p.kind) {
    case 'none':
      return '';
    case 'cycle_theme':
    case 'close_modal':
      return p.kind;
    case 'raw':
      return p.arg;
    case 'widget':
      return `widget:${p.arg}:${p.extra}`;
    default:
      return `${p.kind}:${p.arg}`;
  }
}

export interface Link {
  from: Addr | null;
  fromScreen: string;
  fromFrame: string | null;
  label: string;
  via: 'tap' | 'swipe';
  cmd: ParsedCommand;
  toScreen: string | null;
  toFrame: string | null;
}

function resolveTarget(screen: string, cmd: ParsedCommand): { toScreen: string | null; toFrame: string | null } {
  if (cmd.kind === 'set_state') return { toScreen: screen, toFrame: cmd.arg };
  if (cmd.kind === 'open_window' || cmd.kind === 'toggle_window' || cmd.kind === 'close_window') {
    return { toScreen: `window:${cmd.arg}`, toFrame: null };
  }
  if (cmd.kind === 'open_modal' || cmd.kind === 'toggle_modal') return { toScreen: `modal:${cmd.arg}`, toFrame: null };
  return { toScreen: null, toFrame: null };
}

/** Every navigation the theme defines: which button (or swipe) leads to which screen / frame. */
export function collectLinks(m: ThemeManifest): Link[] {
  const out: Link[] = [];
  const push = (from: Addr | null, screen: string, frame: string | null, label: string, via: Link['via'], raw: string) => {
    for (const part of raw.split(';')) {
      const cmd = parseCommand(part);
      const t = resolveTarget(screen, cmd);
      if (!t.toScreen) continue;
      out.push({ from, fromScreen: screen, fromFrame: frame, label, via, cmd, ...t });
    }
  };
  walkAll(m, (n, addr) => {
    const label = String(n.label ?? n.text ?? n.type);
    if (typeof n.on_click === 'string' && n.on_click) push(addr, addr.screen, addr.frame, label, 'tap', n.on_click);
    if (Array.isArray(n.items)) {
      for (const it of n.items) {
        if (!it) continue;
        const raw = it.on_click || (it.state ? `set_state:${it.state}` : '');
        if (raw) push(addr, addr.screen, addr.frame, String(it.label ?? label), 'tap', raw);
      }
    }
  });
  const swipe = (screen: string, sw?: SwipeConfig) => {
    if (!sw) return;
    for (const d of ['left', 'right', 'up', 'down'] as const) {
      const v = sw[d];
      if (!v) continue;
      push(null, screen, null, d, 'swipe', v.includes(':') ? v : `set_state:${v}`);
    }
  };
  swipe(WRIST, m.swipe);
  for (const [k, w] of Object.entries(m.windows ?? {})) swipe(`window:${k}`, w.swipe);
  return out;
}

/* ---------- load estimate ---------- */

export interface LoadEstimate {
  level: 'light' | 'medium' | 'heavy';
  megapixels: number;
  parts: number;
  live: number;
}

/**
 * Rough cost of a theme in VR. What matters at runtime is how many pixels are re-uploaded on a
 * redraw and whether anything forces continuous redraws (live video); part count is secondary.
 */
export function estimateLoad(m: ThemeManifest): LoadEstimate {
  let parts = 0;
  let live = 0;
  walkAll(m, (n) => {
    parts++;
    if (n.type === 'surface') live++;
  });
  const megapixels = Math.max(...listScreens(m).map((s) => (s.canvas.width * s.canvas.height) / 1e6));
  let level: LoadEstimate['level'] = 'light';
  if (megapixels > 1.0 || parts > 160 || live > 0) level = 'medium';
  if (megapixels > 2.1 || parts > 320 || live > 1) level = 'heavy';
  return { level, megapixels, parts, live };
}

export const CANVAS_LIMIT = { width: 1920, height: 1200 };

/** First WristRig release whose engine understands free placement (`x` / `y` on a node). */
export const FREE_PLACEMENT_MIN_VERSION = '0.1.7';

function olderThan(a: string | undefined, b: string): boolean {
  const pa = (a ?? '0').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0);
  }
  return false;
}

/** The manifest as written to disk: a theme that uses free placement declares the engine it needs. */
export function forExport(m: ThemeManifest): ThemeManifest {
  let free = false;
  walkAll(m, (n) => {
    if (isFree(n)) free = true;
  });
  if (!free || !olderThan(m.min_wristrig_version, FREE_PLACEMENT_MIN_VERSION)) return m;
  return { ...m, min_wristrig_version: FREE_PLACEMENT_MIN_VERSION };
}
