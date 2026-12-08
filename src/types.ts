export interface ThemeColorPreset {
  label?: string;
  accent: string;
}

export interface ThemeStyleConfig {
  corner_radius?: number;
  button_radius?: number;
  glass_sheen?: boolean;
  toggle_style?: 'pill' | 'badge';
  bg_color?: string;
  surface_color?: string;
  border_color?: string;
  button_bg?: string;
  button_hover_bg?: string;
  text_color?: string;
  muted_color?: string;
  success_color?: string;
  danger_color?: string;
}

export interface ThemeCanvasConfig {
  width: number;
  height: number;
  transparent?: boolean;
}

export interface ThemeNode {
  type:
    | 'row'
    | 'col'
    | 'column'
    | 'text'
    | 'button'
    | 'bar'
    | 'spacer'
    | 'state_switch'
    | 'widget_grid'
    | 'favorites_bar'
    | 'widget_embed'
    | 'icon'
    | 'image'
    | 'ring'
    | 'list'
    | 'settings_panel'
    | 'home_board'
    | 'badge'
    | 'divider'
    | 'switch'
    | 'tabs'
    | 'slider'
    | 'dropdown';
  w?: number;
  h?: number;
  flex?: number;
  visible_if?: string;
  padding?: number;
  gap?: number;
  align?: 'start' | 'center' | 'end' | 'stretch';
  justify?: 'start' | 'center' | 'end' | 'between' | 'around';
  card?: 'bg' | 'surface' | 'none';
  radius?: number;
  chamfer?: number;
  shadow?: boolean;
  borderless?: boolean;
  shape?: 'rect' | 'pill' | 'circle';
  label?: string;
  text?: string;
  title?: string;
  badge?: string;
  size?: number;
  font?: 'sans' | 'mono';
  color?: 'text' | 'muted' | 'accent' | 'success' | 'danger';
  on_click?: string;
  active_state?: string;
  status_key?: string;
  value_key?: string;
  items_key?: string;
  empty_text?: string;
  columns?: number;
  rows?: number;
  max_items?: number;
  widget_id?: string;
  variant?: string;
  name?: string;
  src?: string;
  thickness?: number;
  tab_position?: 'top' | 'left' | 'bottom';
  layout?: 'list' | 'grid';
  tab_style?: 'pill' | 'rect' | 'underline';
  children?: ThemeNode[];
  [key: string]: unknown;
}

export interface ThemeManifest {
  schema_version: number;
  id: string;
  name: string;
  version: string;
  author?: string;
  license?: string;
  description?: string;
  homepage?: string;
  repository?: string;
  tags?: string[];
  min_wristrig_version?: string;
  preview?: string;
  update_url?: string;
  anchor?: 'top' | 'bottom' | 'center';
  animation?: {
    transition_ms?: number;
    hover_ms?: number;
    window_open?: 'none' | 'fade' | 'scale_fade' | 'slide_up';
    window_open_ms?: number;
    window_open_scale?: number;
    swipe_transition?: 'none' | 'fade' | 'slide' | 'slide_fade';
    swipe_distance_px?: number;
    swipe_rubber_band?: boolean;
  };
  icon_style?: 'none' | 'soft' | 'squircle' | 'circle';
  icon_color?: string;
  icons?: Record<string, string>;
  swipe?: {
    order?: string[];
    left?: string;
    right?: string;
    up?: string;
    down?: string;
    wrap?: boolean;
    threshold_px?: number;
  };
  canvas: ThemeCanvasConfig;
  style: ThemeStyleConfig;
  floating_frame?: Record<string, unknown>;
  default_state?: string;
  default_color?: string;
  colors?: Record<string, ThemeColorPreset>;
  root: ThemeNode;
  states: Record<string, ThemeNode>;
  modals?: Record<string, ThemeNode>;
  windows?: Record<string, Record<string, unknown>>;
}

export interface NodeAddress {
  /** 'root' | 'state:<name>' | 'modal:<name>' */
  scope: string;
  /** Child indices from scope root */
  path: number[];
}

export function sameAddress(a: NodeAddress | null, b: NodeAddress | null): boolean {
  if (!a || !b) return false;
  if (a.scope !== b.scope || a.path.length !== b.path.length) return false;
  return a.path.every((v, i) => v === b.path[i]);
}

export function getScopeRoot(manifest: ThemeManifest, scope: string): ThemeNode | null {
  if (scope === 'root') return manifest.root;
  if (scope.startsWith('state:')) {
    const key = scope.slice('state:'.length);
    return manifest.states?.[key] ?? null;
  }
  if (scope.startsWith('modal:')) {
    const key = scope.slice('modal:'.length);
    return manifest.modals?.[key] ?? null;
  }
  return null;
}

export function getNodeAt(manifest: ThemeManifest, addr: NodeAddress | null): ThemeNode | null {
  if (!addr) return null;
  let cur = getScopeRoot(manifest, addr.scope);
  for (const idx of addr.path) {
    if (!cur?.children || idx < 0 || idx >= cur.children.length) return null;
    cur = cur.children[idx];
  }
  return cur;
}

export function cloneManifest(m: ThemeManifest): ThemeManifest {
  return JSON.parse(JSON.stringify(m));
}

export function updateNodeAt(
  manifest: ThemeManifest,
  addr: NodeAddress,
  updater: (node: ThemeNode) => ThemeNode
): ThemeManifest {
  const next = cloneManifest(manifest);
  if (addr.path.length === 0) {
    if (addr.scope === 'root') {
      next.root = updater(next.root);
    } else if (addr.scope.startsWith('state:')) {
      const k = addr.scope.slice('state:'.length);
      if (next.states[k]) next.states[k] = updater(next.states[k]);
    } else if (addr.scope.startsWith('modal:') && next.modals) {
      const k = addr.scope.slice('modal:'.length);
      if (next.modals[k]) next.modals[k] = updater(next.modals[k]);
    }
    return next;
  }
  const parentAddr: NodeAddress = {
    scope: addr.scope,
    path: addr.path.slice(0, -1),
  };
  const parent = getNodeAt(next, parentAddr);
  const idx = addr.path[addr.path.length - 1];
  if (parent?.children && idx >= 0 && idx < parent.children.length) {
    parent.children[idx] = updater(parent.children[idx]);
  }
  return next;
}

export function addChildAt(
  manifest: ThemeManifest,
  parentAddr: NodeAddress,
  child: ThemeNode
): { manifest: ThemeManifest; newAddr: NodeAddress } {
  const next = cloneManifest(manifest);
  const parent = getNodeAt(next, parentAddr);
  if (!parent) return { manifest: next, newAddr: parentAddr };
  if (!parent.children) parent.children = [];
  parent.children.push(child);
  return {
    manifest: next,
    newAddr: {
      scope: parentAddr.scope,
      path: [...parentAddr.path, parent.children.length - 1],
    },
  };
}

export function deleteNodeAt(manifest: ThemeManifest, addr: NodeAddress): ThemeManifest {
  if (addr.path.length === 0) return manifest;
  const next = cloneManifest(manifest);
  const parent = getNodeAt(next, { scope: addr.scope, path: addr.path.slice(0, -1) });
  const idx = addr.path[addr.path.length - 1];
  if (parent?.children && idx >= 0 && idx < parent.children.length) {
    parent.children.splice(idx, 1);
  }
  return next;
}

export function moveNodeAt(
  manifest: ThemeManifest,
  addr: NodeAddress,
  delta: -1 | 1
): { manifest: ThemeManifest; newAddr: NodeAddress } {
  if (addr.path.length === 0) return { manifest, newAddr: addr };
  const next = cloneManifest(manifest);
  const parent = getNodeAt(next, { scope: addr.scope, path: addr.path.slice(0, -1) });
  const idx = addr.path[addr.path.length - 1];
  const target = idx + delta;
  if (!parent?.children || target < 0 || target >= parent.children.length) {
    return { manifest, newAddr: addr };
  }
  const [item] = parent.children.splice(idx, 1);
  parent.children.splice(target, 0, item);
  return {
    manifest: next,
    newAddr: {
      scope: addr.scope,
      path: [...addr.path.slice(0, -1), target],
    },
  };
}

export function createDefaultNode(type: ThemeNode['type']): ThemeNode {
  switch (type) {
    case 'row':
      return { type: 'row', gap: 10, padding: 10, card: 'surface', radius: 16, children: [] };
    case 'col':
      return { type: 'col', gap: 10, padding: 10, card: 'surface', radius: 16, children: [] };
    case 'text':
      return { type: 'text', text: 'New Text', size: 16, color: 'text' };
    case 'button':
      return { type: 'button', w: 110, h: 48, shape: 'pill', label: 'Button', on_click: '' };
    case 'bar':
      return { type: 'bar', h: 8, value_key: 'vr.hmd_battery_num' };
    case 'spacer':
      return { type: 'spacer', flex: 1 };
    case 'widget_grid':
      return { type: 'widget_grid', h: 196, columns: 3, rows: 2, title: 'Apps' };
    case 'favorites_bar':
      return { type: 'favorites_bar', h: 62, max_items: 5, shape: 'pill', gap: 10 };
    case 'widget_embed':
      return { type: 'widget_embed' };
    case 'ring':
      return { type: 'ring', w: 68, h: 68, thickness: 6, value_key: 'vr.hmd_battery_num', color: 'accent', label: 'HMD' };
    case 'icon':
      return { type: 'icon', name: 'music', size: 24, color: 'accent' };
    case 'image':
      return { type: 'image', w: 64, h: 64, src: 'icon.png' };
    case 'list':
      return { type: 'list', h: 136, title: 'Notifications', items_key: 'notifications.items' };
    case 'settings_panel':
      return { type: 'settings_panel', h: 380, tab_position: 'top', tab_style: 'pill', layout: 'list' };
    case 'home_board':
      return { type: 'home_board', h: 320, columns: 4, rows: 3, gap: 10 };
    case 'badge':
      return { type: 'badge', text: 'LIVE', color: 'accent', dot: true };
    case 'divider':
      return { type: 'divider', orientation: 'horizontal', label: 'SECTION' };
    case 'switch':
      return { type: 'switch', label: 'Toggle', value_key: 'settings.example', on_click: '' };
    case 'tabs':
      return {
        type: 'tabs',
        h: 40,
        style: 'pill',
        items: [
          { label: 'Home', state: 'home' },
          { label: 'Apps', state: 'apps' },
          { label: 'Settings', state: 'settings' },
        ],
      };
    case 'slider':
      return { type: 'slider', label: 'Volume', value_key: 'media.volume', min: 0, max: 100, on_change: '' };
    case 'dropdown':
      return { type: 'dropdown', label: 'Select', value_key: 'settings.choice', options: ['Option A', 'Option B'], on_select: '' };
    default:
      return { type: 'text', text: 'Item', size: 14 };
  }
}
