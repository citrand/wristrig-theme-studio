/** Part catalog: what can be placed on a screen, its default size, and its editable fields. */
import {
  AppWindow,
  Battery,
  ChevronDown,
  CircleDashed,
  Dock,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  List,
  Minus,
  MousePointerClick,
  MoveHorizontal,
  PanelTop,
  Settings,
  SlidersHorizontal,
  Square,
  Star,
  Tag,
  ToggleLeft,
  Type,
  Video,
  type LucideIcon,
} from 'lucide-react';
import type { ThemeNode } from './model';

export type Field =
  | { kind: 'text'; key: string; inserts?: boolean }
  | { kind: 'number'; key: string; min: number; max: number; step?: number; def?: number; optional?: boolean }
  | { kind: 'select'; key: string; options: string[]; def: string; labels?: string }
  | { kind: 'toggle'; key: string }
  | { kind: 'color'; key: string; def: string; none?: boolean }
  | { kind: 'data'; key: string; data: 'percent' | 'list' | 'flag' }
  | { kind: 'action'; key: string }
  | { kind: 'frame'; key: string }
  | { kind: 'app'; key: string }
  | { kind: 'icon'; key: string }
  | { kind: 'image'; key: string }
  | { kind: 'tabs'; key: string }
  | { kind: 'strings'; key: string };

export type Category = 'basic' | 'display' | 'control' | 'app' | 'layout';

export interface PartDef {
  type: string;
  category: Category | null;
  icon: LucideIcon;
  /** Default size when dropped into a free-placement container. */
  size: [number, number];
  make: () => ThemeNode;
  content: Field[];
  look: Field[];
  action: Field[];
  advanced: Field[];
}

const def = (
  type: string,
  category: Category | null,
  icon: LucideIcon,
  size: [number, number],
  make: () => ThemeNode,
  groups: Partial<Pick<PartDef, 'content' | 'look' | 'action' | 'advanced'>> = {}
): PartDef => ({ type, category, icon, size, make, content: [], look: [], action: [], advanced: [], ...groups });

const COLOR = (key = 'color', d = 'accent'): Field => ({ kind: 'color', key, def: d });

export const CONTAINER_LOOK: Field[] = [
  { kind: 'color', key: 'card', def: 'none', none: true },
  { kind: 'color', key: 'border', def: 'border', none: true },
  { kind: 'number', key: 'radius', min: 0, max: 200, optional: true },
  { kind: 'toggle', key: 'shadow' },
];

export const FLOW_FIELDS: Field[] = [
  { kind: 'number', key: 'gap', min: 0, max: 80, def: 0 },
  { kind: 'number', key: 'padding', min: 0, max: 80, def: 0 },
  { kind: 'select', key: 'align', options: ['stretch', 'start', 'center', 'end'], def: 'stretch' },
  { kind: 'select', key: 'justify', options: ['start', 'center', 'end', 'between', 'around'], def: 'start' },
];

export const PARTS: PartDef[] = [
  def('col', 'basic', Square, [240, 150], () => ({ type: 'col', card: 'surface', radius: 16, children: [] }), {
    look: CONTAINER_LOOK,
  }),
  def('text', 'basic', Type, [160, 26], () => ({ type: 'text', text: 'テキスト', size: 18, color: 'text' }), {
    content: [{ kind: 'text', key: 'text', inserts: true }],
    look: [
      { kind: 'number', key: 'size', min: 8, max: 160, def: 14 },
      COLOR('color', 'text'),
      { kind: 'select', key: 'font', options: ['ui', 'mono'], def: 'ui' },
      { kind: 'select', key: 'align', options: ['left', 'center'], def: 'left', labels: 'text.align' },
    ],
  }),
  def('button', 'basic', MousePointerClick, [130, 48], () => ({ type: 'button', shape: 'pill', label: 'ボタン', on_click: '' }), {
    content: [
      { kind: 'text', key: 'label', inserts: true },
      { kind: 'text', key: 'sublabel' },
    ],
    look: [
      { kind: 'select', key: 'shape', options: ['rect', 'pill', 'circle'], def: 'rect' },
      { kind: 'number', key: 'font_size', min: 8, max: 60, optional: true },
      { kind: 'toggle', key: 'borderless' },
    ],
    action: [
      { kind: 'action', key: 'on_click' },
      { kind: 'frame', key: 'active_state' },
    ],
    advanced: [
      { kind: 'text', key: 'badge' },
      { kind: 'data', key: 'status_key', data: 'flag' },
    ],
  }),
  def('image', 'basic', ImageIcon, [120, 120], () => ({ type: 'image', src: '', opacity: 1 }), {
    content: [{ kind: 'image', key: 'src' }],
    look: [{ kind: 'number', key: 'opacity', min: 0, max: 1, step: 0.05, def: 1 }],
  }),
  def('icon', 'basic', Star, [36, 36], () => ({ type: 'icon', name: 'music', size: 28, color: 'accent' }), {
    content: [{ kind: 'icon', key: 'name' }],
    look: [{ kind: 'number', key: 'size', min: 8, max: 160, def: 24 }, COLOR()],
  }),
  def('badge', 'display', Tag, [84, 26], () => ({ type: 'badge', text: 'LIVE', color: 'accent', dot: true }), {
    content: [{ kind: 'text', key: 'text', inserts: true }],
    look: [COLOR(), { kind: 'toggle', key: 'dot' }],
  }),
  def('divider', 'display', Minus, [200, 8], () => ({ type: 'divider', orientation: 'horizontal' }), {
    content: [{ kind: 'text', key: 'label' }],
    look: [
      { kind: 'select', key: 'orientation', options: ['horizontal', 'vertical'], def: 'horizontal' },
      COLOR('color', 'border'),
    ],
  }),
  def('bar', 'display', Battery, [180, 10], () => ({ type: 'bar', value_key: 'vr.hmd_battery_num', color: 'accent' }), {
    content: [{ kind: 'data', key: 'value_key', data: 'percent' }],
    look: [COLOR()],
  }),
  def(
    'ring',
    'display',
    CircleDashed,
    [76, 76],
    () => ({ type: 'ring', thickness: 6, value_key: 'vr.hmd_battery_num', color: 'accent', label: 'HMD' }),
    {
      content: [
        { kind: 'data', key: 'value_key', data: 'percent' },
        { kind: 'text', key: 'label', inserts: true },
      ],
      look: [
        { kind: 'number', key: 'thickness', min: 1, max: 40, def: 8 },
        COLOR(),
        { kind: 'color', key: 'track_color', def: 'border', none: true },
      ],
    }
  ),
  def('list', 'display', List, [320, 150], () => ({ type: 'list', title: '通知', items_key: 'notifications.items' }), {
    content: [
      { kind: 'text', key: 'title' },
      { kind: 'data', key: 'items_key', data: 'list' },
      { kind: 'text', key: 'empty_text' },
    ],
    look: [
      { kind: 'number', key: 'row_height', min: 16, max: 120, optional: true },
      { kind: 'number', key: 'font_size', min: 8, max: 40, optional: true },
    ],
    action: [{ kind: 'action', key: 'on_item_click' }],
  }),
  def('switch', 'control', ToggleLeft, [220, 38], () => ({ type: 'switch', label: 'スイッチ', value_key: '', on_click: '' }), {
    content: [
      { kind: 'text', key: 'label' },
      { kind: 'data', key: 'value_key', data: 'flag' },
    ],
    action: [{ kind: 'action', key: 'on_click' }],
  }),
  def(
    'slider',
    'control',
    SlidersHorizontal,
    [240, 38],
    () => ({ type: 'slider', label: '音量', value_key: 'media.volume', min: 0, max: 100, on_change: '' }),
    {
      content: [
        { kind: 'text', key: 'label' },
        { kind: 'data', key: 'value_key', data: 'percent' },
        { kind: 'number', key: 'min', min: -1000, max: 1000, def: 0 },
        { kind: 'number', key: 'max', min: -1000, max: 1000, def: 100 },
      ],
      look: [COLOR()],
      action: [{ kind: 'action', key: 'on_change' }],
    }
  ),
  def(
    'dropdown',
    'control',
    ChevronDown,
    [220, 38],
    () => ({ type: 'dropdown', label: '選択', value_key: '', options: ['A', 'B'], on_select: '' }),
    {
      content: [
        { kind: 'text', key: 'label' },
        { kind: 'strings', key: 'options' },
        { kind: 'data', key: 'value_key', data: 'flag' },
      ],
      action: [{ kind: 'action', key: 'on_select' }],
    }
  ),
  def('tabs', 'control', PanelTop, [320, 40], () => ({ type: 'tabs', style: 'pill', items: [] }), {
    content: [{ kind: 'tabs', key: 'items' }],
    look: [{ kind: 'select', key: 'style', options: ['pill', 'underline'], def: 'pill' }],
  }),
  def('widget_grid', 'app', LayoutGrid, [440, 220], () => ({ type: 'widget_grid', columns: 4, rows: 2, title: 'Apps' }), {
    content: [
      { kind: 'text', key: 'title' },
      { kind: 'text', key: 'empty_text' },
    ],
    look: [
      { kind: 'number', key: 'columns', min: 1, max: 8, def: 3 },
      { kind: 'number', key: 'rows', min: 1, max: 8, optional: true },
      { kind: 'number', key: 'gap', min: 0, max: 40, optional: true },
      { kind: 'number', key: 'card_height', min: 20, max: 240, optional: true },
      { kind: 'number', key: 'font_size', min: 8, max: 40, optional: true },
    ],
  }),
  def('favorites_bar', 'app', Dock, [380, 62], () => ({ type: 'favorites_bar', max_items: 5, shape: 'pill', gap: 10 }), {
    content: [{ kind: 'text', key: 'empty_text' }],
    look: [
      { kind: 'number', key: 'max_items', min: 1, max: 12, def: 5 },
      { kind: 'select', key: 'shape', options: ['rect', 'pill', 'circle'], def: 'rect' },
      { kind: 'number', key: 'gap', min: 0, max: 40, def: 10 },
    ],
  }),
  def('home_board', 'app', LayoutDashboard, [520, 330], () => ({ type: 'home_board', columns: 4, rows: 3, gap: 10 }), {
    look: [
      { kind: 'number', key: 'columns', min: 1, max: 8, def: 4 },
      { kind: 'number', key: 'rows', min: 1, max: 8, def: 3 },
      { kind: 'number', key: 'gap', min: 0, max: 40, def: 0 },
      { kind: 'toggle', key: 'show_edit_button' },
    ],
  }),
  def('widget_embed', 'app', AppWindow, [320, 90], () => ({ type: 'widget_embed', widget_id: 'media' }), {
    content: [
      { kind: 'app', key: 'widget_id' },
      { kind: 'text', key: 'empty_text' },
    ],
    advanced: [{ kind: 'text', key: 'variant' }],
  }),
  def(
    'settings_panel',
    'app',
    Settings,
    [560, 400],
    () => ({ type: 'settings_panel', tab_position: 'top', tab_style: 'pill', layout: 'list' }),
    {
      look: [
        { kind: 'select', key: 'tab_position', options: ['top', 'left', 'bottom'], def: 'top' },
        { kind: 'select', key: 'layout', options: ['list', 'grid'], def: 'list' },
        { kind: 'select', key: 'tab_style', options: ['pill', 'rect', 'underline'], def: 'pill' },
        { kind: 'number', key: 'row_height', min: 20, max: 120, optional: true },
      ],
    }
  ),
  def('spacer', 'layout', MoveHorizontal, [40, 20], () => ({ type: 'spacer', flex: 1 })),
  // Not offered in the palette, but editable when a theme already contains them.
  def('state_switch', null, Layers, [300, 200], () => ({ type: 'state_switch' })),
  def('surface', null, Video, [480, 270], () => ({ type: 'surface', shm_name: '' })),
  def('widget_toggle_list', null, List, [320, 200], () => ({ type: 'widget_toggle_list' }), {
    content: [
      { kind: 'text', key: 'title' },
      { kind: 'text', key: 'empty_text' },
    ],
  }),
];

const BY_TYPE = new Map(PARTS.map((p) => [p.type, p]));
BY_TYPE.set('row', BY_TYPE.get('col')!);
BY_TYPE.set('column', BY_TYPE.get('col')!);

export function partDef(type: string): PartDef {
  return BY_TYPE.get(type) ?? BY_TYPE.get('text')!;
}

export const CATEGORIES: Category[] = ['basic', 'display', 'control', 'app', 'layout'];

export const COLOR_TOKENS = ['text', 'muted', 'accent', 'success', 'danger', 'bg', 'surface', 'border'];

export const ICON_NAMES = [
  'keyboard',
  'monitor',
  'image',
  'music',
  'mic',
  'camera',
  'bell',
  'settings',
  'globe',
  'gamepad',
  'clock',
  'terminal',
  'app',
];

export const KNOWN_APPS = ['keyboard', 'desktop', 'media', 'obs'];

export const DATA_KEYS: Record<'percent' | 'list' | 'flag', string[]> = {
  percent: ['vr.hmd_battery_num', 'vr.left_battery_num', 'vr.right_battery_num'],
  list: ['notifications.items'],
  flag: [],
};

export const TEXT_INSERTS = [
  '{time.hhmm}',
  '{time.seconds}',
  '{time.date}',
  '{vr.elapsed}',
  '{vr.hmd_battery}',
  '{vr.left_battery}',
  '{vr.right_battery}',
];

/** Engine default heights for auto-arranged parts that declare no `h` (mirrors `node_to_taffy_style`). */
export const DEFAULT_HEIGHT: Record<string, number> = {
  bar: 8,
  button: 56,
  favorites_bar: 64,
  home_board: 320,
  list: 130,
  widget_grid: 130,
  widget_toggle_list: 130,
  settings_panel: 130,
  surface: 130,
  badge: 26,
  switch: 38,
  tabs: 40,
  slider: 38,
  dropdown: 38,
  image: 64,
  ring: 96,
};

/** Width the engine gives a free-placed leaf part that declares no `w`. */
export const FREE_DEFAULT_WIDTH = 160;
