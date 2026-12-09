/** Starting points offered by "New". */
import type { ThemeManifest } from './model';
import { PRESET_THEMES } from './presets';
import watchTablet from './templates/watch-tablet.json';

/** A small free-placement wrist panel: every part sits at its own x / y. */
function blank(): ThemeManifest {
  return {
    schema_version: 3,
    id: 'my-theme',
    name: 'My Theme',
    version: '1.0.0',
    author: '',
    description: '',
    anchor: 'top',
    animation: { transition_ms: 180, hover_ms: 110, window_open: 'scale_fade', window_open_ms: 200, swipe_transition: 'slide_fade' },
    canvas: { width: 440, height: 260, transparent: true },
    style: {
      corner_radius: 24,
      button_radius: 14,
      glass_sheen: false,
      toggle_style: 'pill',
      bg_color: '#0b1220e6',
      surface_color: '#172033d9',
      border_color: '#ffffff2e',
      button_bg: '#ffffff1a',
      button_hover_bg: '#ffffff33',
      text_color: '#f8fafc',
      muted_color: '#94a3b8',
      success_color: '#34d399',
      danger_color: '#f87171',
    },
    default_color: 'sky',
    colors: {
      sky: { label: 'Sky', accent: '#38bdf8' },
      rose: { label: 'Rose', accent: '#fb7185' },
      lime: { label: 'Lime', accent: '#a3e635' },
    },
    root: {
      type: 'col',
      w: 440,
      h: 260,
      card: 'bg',
      border: 'border',
      radius: 28,
      children: [
        { type: 'text', x: 28, y: 22, text: '{time.hhmm}', size: 64, color: 'text' },
        { type: 'text', x: 32, y: 104, text: '{time.date}', size: 15, color: 'muted' },
        { type: 'ring', x: 318, y: 28, w: 92, h: 92, thickness: 8, value_key: 'vr.hmd_battery_num', color: 'accent', label: 'HMD' },
        { type: 'button', x: 28, y: 188, w: 180, h: 46, shape: 'pill', label: 'Button', on_click: '' },
      ],
    },
    states: {},
  };
}

export const TEMPLATE_IDS = ['blank', 'watch-tablet', 'vision-glass', 'cyber-dock', 'halo-watch'] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export function makeTemplate(id: TemplateId): ThemeManifest {
  if (id === 'blank') return blank();
  if (id === 'watch-tablet') return structuredClone(watchTablet) as unknown as ThemeManifest;
  return structuredClone(PRESET_THEMES[id]);
}
