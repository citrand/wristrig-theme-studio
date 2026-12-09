/**
 * DOM approximation of how WristRig lays out and draws a theme screen.
 * Layout rules mirror the engine: Flexbox for auto-arranged children, and absolute placement
 * (relative to the direct parent) for any node that carries `x` / `y`.
 */
import React from 'react';
import {
  AppWindow,
  Bell,
  Camera,
  Clock,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Keyboard,
  Mic,
  Monitor,
  Music,
  Settings,
  Terminal,
  type LucideIcon,
} from 'lucide-react';
import { DEFAULT_HEIGHT, FREE_DEFAULT_WIDTH } from '../catalog';
import { L } from '../locales/ja';
import {
  Addr,
  addrKey,
  arrangeOf,
  getScreen,
  isContainer,
  isFree,
  rootOf,
  statesOf,
  ThemeManifest,
  ThemeNode,
  WRIST,
} from '../model';

export interface Palette {
  bg: string;
  surface: string;
  border: string;
  buttonBg: string;
  text: string;
  muted: string;
  accent: string;
  success: string;
  danger: string;
  radius: number;
  buttonRadius: number;
}

export function cssColor(hex: string | undefined, fallback: string): string {
  if (!hex || !hex.startsWith('#')) return fallback;
  const raw = hex.slice(1);
  if (raw.length === 6) return `#${raw}`;
  if (raw.length === 8) {
    const [r, g, b, a] = [0, 2, 4, 6].map((i) => parseInt(raw.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
  }
  return fallback;
}

export function buildPalette(m: ThemeManifest, accentKey: string | null): Palette {
  const st = m.style ?? {};
  const colors = m.colors ?? {};
  const accent = colors[accentKey ?? '']?.accent ?? colors[m.default_color ?? '']?.accent ?? Object.values(colors)[0]?.accent;
  return {
    bg: cssColor(st.bg_color, 'rgba(9,14,24,0.86)'),
    surface: cssColor(st.surface_color, 'rgba(15,23,42,0.83)'),
    border: cssColor(st.border_color, 'rgba(255,255,255,0.2)'),
    buttonBg: cssColor(st.button_bg, 'rgba(15,23,42,0.72)'),
    text: cssColor(st.text_color, '#ecfeff'),
    muted: cssColor(st.muted_color, '#94a3b8'),
    accent: cssColor(accent, '#22d3ee'),
    success: cssColor(st.success_color, '#34d399'),
    danger: cssColor(st.danger_color, '#f87171'),
    radius: st.corner_radius ?? 16,
    buttonRadius: st.button_radius ?? 12,
  };
}

export function resolveColor(token: string | undefined, p: Palette, fallback: string): string {
  switch (token) {
    case undefined:
    case '':
      return fallback;
    case 'bg':
      return p.bg;
    case 'surface':
      return p.surface;
    case 'accent':
      return p.accent;
    case 'border':
      return p.border;
    case 'text':
      return p.text;
    case 'muted':
      return p.muted;
    case 'success':
      return p.success;
    case 'danger':
      return p.danger;
    case 'none':
    case 'transparent':
      return 'transparent';
    default:
      return cssColor(token, p.text);
  }
}

const ICONS: Record<string, LucideIcon> = {
  keyboard: Keyboard,
  keys: Keyboard,
  monitor: Monitor,
  desktop: Monitor,
  window: Monitor,
  screen: Monitor,
  image: ImageIcon,
  gallery: ImageIcon,
  photo: ImageIcon,
  picture: ImageIcon,
  music: Music,
  audio: Music,
  media: Music,
  mic: Mic,
  microphone: Mic,
  camera: Camera,
  bell: Bell,
  notification: Bell,
  notifications: Bell,
  settings: Settings,
  gear: Settings,
  globe: Globe,
  browser: Globe,
  web: Globe,
  gamepad: Gamepad2,
  game: Gamepad2,
  clock: Clock,
  timer: Clock,
  terminal: Terminal,
  console: Terminal,
};

export function iconFor(name: string | undefined): LucideIcon {
  return ICONS[(name ?? '').toLowerCase()] ?? AppWindow;
}

function sampleText(raw: string | undefined, now: Date): string {
  if (!raw) return '';
  const t = now.toTimeString();
  const samples: Record<string, string> = {
    'time.hhmm': t.slice(0, 5),
    'time.seconds': `:${t.slice(6, 8)}`,
    'time.date': now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
    'vr.elapsed': '01:24',
    'vr.hmd_battery': '84%',
    'vr.left_battery': '92%',
    'vr.right_battery': '78%',
  };
  return raw.replace(/\{([^{}]+)\}/g, (_, key: string) => {
    if (samples[key] != null) return samples[key];
    if (key.endsWith('.curve_label')) return 'Curve';
    return '…';
  });
}

function samplePercent(key: string | undefined): number {
  if (key?.includes('left')) return 92;
  if (key?.includes('right')) return 78;
  if (key?.includes('volume')) return 65;
  return 84;
}

const SAMPLE_APPS = ['Keyboard', 'Desktop', 'Media', 'OBS', 'Browser', 'Camera', 'Notes', 'Timer'];

interface Ctx {
  m: ThemeManifest;
  screen: string;
  frame: string | null;
  p: Palette;
  assets: Record<string, string>;
  interactive: boolean;
  now: Date;
}

/** Placement of a node inside its parent, following the engine's sizing defaults. */
function boxStyle(n: ThemeNode): React.CSSProperties {
  const container = isContainer(n) || n.type === 'state_switch' || n.type === 'widget_embed';
  const selfSized = n.type === 'text' || n.type === 'badge';
  let h: number | undefined = n.h ?? DEFAULT_HEIGHT[n.type];
  let w: number | undefined = n.w;
  if (n.type === 'icon') {
    w ??= n.size ?? 24;
    h = n.h ?? n.size ?? 24;
  } else if (n.type === 'image') {
    w ??= 64;
  } else if (n.type === 'ring') {
    w ??= 96;
  } else if (n.type === 'text') {
    h = n.h ?? Math.ceil((n.size ?? 14) * 1.25);
  } else if (n.type === 'divider') {
    if (n.orientation === 'vertical') {
      w ??= 10;
      h = n.h;
    } else {
      h = n.h ?? (n.label ? 20 : 8);
    }
  }
  if (isFree(n)) {
    return {
      position: 'absolute',
      left: n.x ?? 0,
      top: n.y ?? 0,
      width: w ?? (container || selfSized ? 'max-content' : FREE_DEFAULT_WIDTH),
      height: h,
    };
  }
  return {
    position: 'relative',
    width: w,
    height: h,
    flex: n.flex != null ? `${n.flex} 1 0px` : undefined,
    // No `min-width/height: 0` here: like the engine, a stretching part never gets smaller than its content.
    flexShrink: n.flex != null ? undefined : 1,
  };
}

function renderNode(n: ThemeNode, addr: Addr, c: Ctx): React.ReactNode {
  const { p } = c;
  const key = addrKey(addr);
  const base: React.CSSProperties = { boxSizing: 'border-box', ...boxStyle(n) };
  const attrs: Record<string, string> = c.interactive ? { 'data-addr': key } : {};
  if (c.interactive && typeof n.on_click === 'string' && n.on_click) attrs['data-cmd'] = n.on_click;
  const el = (style: React.CSSProperties, children?: React.ReactNode, extra: Record<string, string> = {}) => (
    <div key={key} {...attrs} {...extra} style={{ ...base, ...style }}>
      {children}
    </div>
  );
  const panel: React.CSSProperties = {
    background: p.surface,
    border: `1px solid ${p.border}`,
    borderRadius: Math.min(p.radius, 22),
    padding: 12,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    overflow: 'hidden',
    color: p.text,
    fontSize: 12,
  };
  const tile: React.CSSProperties = {
    background: p.buttonBg,
    border: `1px solid ${p.border}`,
    borderRadius: 12,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: p.text,
    fontSize: 12,
    fontWeight: 600,
    minHeight: 0,
    overflow: 'hidden',
  };

  switch (n.type) {
    case 'row':
    case 'col':
    case 'column': {
      const arrange = arrangeOf(n);
      const hasCard = n.card != null;
      const style: React.CSSProperties = {
        display: 'flex',
        flexDirection: n.type === 'row' ? 'row' : 'column',
        gap: n.gap || undefined,
        padding: n.padding || undefined,
        alignItems:
          n.align === 'start' ? 'flex-start' : n.align === 'center' ? 'center' : n.align === 'end' ? 'flex-end' : 'stretch',
        justifyContent:
          n.justify === 'center'
            ? 'center'
            : n.justify === 'end'
              ? 'flex-end'
              : n.justify === 'between' || n.justify === 'space_between'
                ? 'space-between'
                : n.justify === 'around' || n.justify === 'space_around'
                  ? 'space-around'
                  : 'flex-start',
      };
      if (hasCard) {
        style.background = resolveColor(n.card, p, 'transparent');
        style.border = `1.2px solid ${resolveColor(n.border, p, p.border)}`;
        style.borderRadius = n.radius ?? p.radius;
        if (n.shadow) style.boxShadow = '0 10px 28px rgba(0,0,0,0.38)';
      }
      return el(
        style,
        (n.children ?? []).map((ch, i) => renderNode(ch, { ...addr, path: [...addr.path, i] }, c)),
        c.interactive ? { 'data-container': arrange } : {}
      );
    }
    case 'state_switch': {
      const sub = c.frame ? statesOf(c.m, c.screen)?.[c.frame] : null;
      return el(
        { display: 'flex', flexDirection: 'column' },
        sub ? (
          renderNode(sub, { screen: c.screen, frame: c.frame, path: [] }, c)
        ) : c.interactive ? (
          <div className="ph-switch">{L.stage.emptySwitch}</div>
        ) : null
      );
    }
    case 'spacer':
      return (
        <div
          key={key}
          {...attrs}
          className={c.interactive ? 'ph-spacer' : undefined}
          style={{ flex: `${n.flex ?? 1} 1 0px`, minWidth: 8, minHeight: 8, position: 'relative' }}
        />
      );
    case 'text': {
      const size = n.size ?? 14;
      return el(
        {
          fontSize: size,
          lineHeight: 1.25,
          fontFamily: n.font === 'mono' ? 'Consolas, "Cascadia Mono", monospace' : '"Segoe UI", "Yu Gothic UI", sans-serif',
          color: resolveColor(n.color, p, p.text),
          textAlign: n.align === 'center' ? 'center' : 'left',
          whiteSpace: 'nowrap',
        },
        sampleText(n.text, c.now)
      );
    }
    case 'button': {
      const active = n.active_state != null && n.active_state === c.frame;
      const radius = n.shape === 'pill' || n.shape === 'circle' ? 999 : p.buttonRadius;
      return el(
        {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: active ? p.accent : p.buttonBg,
          border: n.borderless ? 'none' : `1px solid ${active ? p.accent : p.border}`,
          borderRadius: radius,
          color: active ? '#0b1120' : p.text,
          fontWeight: 600,
          fontSize: n.font_size ?? 14,
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          userSelect: 'none',
        },
        <>
          <span>{sampleText(n.label, c.now)}</span>
          {n.sublabel && <span style={{ fontSize: 10.5, opacity: 0.7, fontWeight: 400 }}>{sampleText(n.sublabel, c.now)}</span>}
        </>
      );
    }
    case 'bar':
      return el(
        { background: 'rgba(255,255,255,0.14)', borderRadius: 999, overflow: 'hidden' },
        <div style={{ width: `${samplePercent(n.value_key)}%`, height: '100%', background: resolveColor(n.color, p, p.accent) }} />
      );
    case 'ring': {
      const bw = (base.width as number) ?? 96;
      const bh = (base.height as number) ?? 96;
      const sz = Math.min(bw, bh);
      const stroke = n.thickness ?? 8;
      const r = Math.max(1, (sz - stroke) / 2 - 1);
      const circ = 2 * Math.PI * r;
      return el(
        { display: 'flex', alignItems: 'center', justifyContent: 'center' },
        <>
          <svg width={sz} height={sz} style={{ transform: 'rotate(-90deg)', flex: 'none' }}>
            <circle cx={sz / 2} cy={sz / 2} r={r} fill="none" stroke={resolveColor(n.track_color, p, 'rgba(255,255,255,0.16)')} strokeWidth={stroke} />
            <circle
              cx={sz / 2}
              cy={sz / 2}
              r={r}
              fill="none"
              stroke={resolveColor(n.color, p, p.accent)}
              strokeWidth={stroke}
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - samplePercent(n.value_key) / 100)}
              strokeLinecap="round"
            />
          </svg>
          {n.label && (
            <span style={{ position: 'absolute', fontSize: Math.max(9, sz * 0.2), fontFamily: 'Consolas, monospace', color: p.text }}>
              {sampleText(n.label, c.now)}
            </span>
          )}
        </>
      );
    }
    case 'icon': {
      const Icon = iconFor(n.name);
      return el(
        { display: 'flex', alignItems: 'center', justifyContent: 'center', color: resolveColor(n.color, p, p.accent) },
        <Icon size={n.size ?? 24} strokeWidth={1.8} />
      );
    }
    case 'image': {
      const url = c.assets[n.src ?? ''];
      return url
        ? el({}, <img src={url} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'fill', opacity: n.opacity ?? 1, display: 'block' }} />)
        : el(
            { border: `1px dashed ${p.border}`, borderRadius: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, color: p.muted, fontSize: 10.5, overflow: 'hidden' },
            <>
              <ImageIcon size={18} />
              <span>{n.src || L.props.noImage}</span>
            </>
          );
    }
    case 'badge': {
      const col = resolveColor(n.color, p, p.accent);
      return el(
        { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 10px', borderRadius: 999, border: `1px solid ${col}`, color: p.text, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' },
        <>
          {n.dot && <span style={{ width: 7, height: 7, borderRadius: '50%', background: col, boxShadow: `0 0 6px ${col}` }} />}
          <span>{sampleText(n.text, c.now)}</span>
        </>
      );
    }
    case 'divider': {
      const col = resolveColor(n.color, p, p.border);
      const vert = n.orientation === 'vertical';
      return el(
        { display: 'flex', flexDirection: vert ? 'column' : 'row', alignItems: 'center', gap: 8 },
        <>
          <div style={{ flex: 1, background: col, width: vert ? 1 : undefined, height: vert ? undefined : 1 }} />
          {!vert && n.label && (
            <>
              <span style={{ fontSize: 11, color: p.muted, whiteSpace: 'nowrap' }}>{n.label}</span>
              <div style={{ flex: 1, height: 1, background: col }} />
            </>
          )}
        </>
      );
    }
    case 'switch':
      return el(
        { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '0 8px', color: p.text, fontSize: 14, whiteSpace: 'nowrap' },
        <>
          <span>{n.label}</span>
          <span style={{ width: 44, height: 24, borderRadius: 999, background: p.accent, position: 'relative', flex: 'none' }}>
            <span style={{ width: 18, height: 18, borderRadius: '50%', background: '#fff', position: 'absolute', right: 3, top: 3 }} />
          </span>
        </>
      );
    case 'tabs': {
      const items: Array<{ label?: string; state?: string; on_click?: string }> = Array.isArray(n.items) ? n.items : [];
      const underline = n.style === 'underline';
      return el(
        {
          display: 'flex',
          gap: 6,
          padding: underline ? 0 : 4,
          borderRadius: 999,
          background: underline ? 'transparent' : p.surface,
          border: underline ? 'none' : `1px solid ${p.border}`,
        },
        items.map((it, i) => {
          const act = it.state != null && it.state === c.frame;
          const cmd = it.on_click || (it.state ? `set_state:${it.state}` : '');
          return (
            <div
              key={i}
              {...(c.interactive && cmd ? { 'data-cmd': cmd } : {})}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: underline ? 0 : 999,
                borderBottom: underline ? `2px solid ${act ? p.accent : 'transparent'}` : undefined,
                background: act && !underline ? p.accent : 'transparent',
                color: act ? (underline ? p.accent : '#0b1120') : p.muted,
                fontSize: 12.5,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
              }}
            >
              {it.label}
            </div>
          );
        })
      );
    }
    case 'slider': {
      const pct = samplePercent(n.value_key);
      return el(
        { display: 'flex', alignItems: 'center', gap: 10, padding: '0 6px', color: p.text, fontSize: 13, whiteSpace: 'nowrap' },
        <>
          {n.label && <span>{n.label}</span>}
          <span style={{ flex: 1, height: 6, borderRadius: 999, background: 'rgba(148,163,184,0.3)', position: 'relative' }}>
            <span style={{ position: 'absolute', inset: 0, width: `${pct}%`, borderRadius: 999, background: resolveColor(n.color, p, p.accent) }} />
          </span>
          <span style={{ fontSize: 12, color: p.muted, fontFamily: 'Consolas, monospace' }}>{pct}</span>
        </>
      );
    }
    case 'dropdown':
      return el(
        { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px', borderRadius: 10, background: p.surface, border: `1px solid ${p.border}`, color: p.text, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden' },
        <>
          <span>{n.label}</span>
          <span style={{ color: p.muted }}>{Array.isArray(n.options) && n.options[0] ? `${n.options[0]} ▾` : '▾'}</span>
        </>
      );
    case 'list':
      return el(
        panel,
        <>
          {n.title && <div style={{ fontWeight: 700, color: p.accent }}>{n.title}</div>}
          {['Discord — Ready for VRChat!', 'SteamVR — Controller battery 78%'].map((t) => (
            <div key={t} style={{ ...tile, justifyContent: 'flex-start', padding: '0 10px', height: n.row_height ?? 30, flex: 'none', fontWeight: 400, fontSize: n.font_size ?? 12 }}>
              {t}
            </div>
          ))}
        </>
      );
    case 'widget_grid':
    case 'home_board': {
      const cols = n.columns ?? (n.type === 'home_board' ? 4 : 3);
      const rows = n.rows ?? (n.type === 'home_board' ? 3 : 2);
      const count = n.type === 'home_board' ? Math.min(4, cols * rows) : Math.min(SAMPLE_APPS.length, cols * rows);
      return el(
        panel,
        <>
          {n.type === 'widget_grid' && n.title && <div style={{ fontWeight: 700, color: p.accent }}>{n.title}</div>}
          <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)`, gap: n.gap ?? 8 }}>
            {SAMPLE_APPS.slice(0, count).map((a) => (
              <div key={a} style={{ ...tile, fontSize: n.font_size ?? 12 }}>
                {a}
              </div>
            ))}
          </div>
        </>
      );
    }
    case 'favorites_bar': {
      const count = Math.min(n.max_items ?? 5, SAMPLE_APPS.length);
      const round = n.shape === 'circle' || n.shape === 'pill';
      return el(
        { ...panel, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', gap: n.gap ?? 10, padding: 8, borderRadius: round ? 999 : panel.borderRadius },
        SAMPLE_APPS.slice(0, count).map((a) => (
          <div key={a} style={{ ...tile, flex: n.shape === 'circle' ? 'none' : 1, aspectRatio: n.shape === 'circle' ? '1' : undefined, borderRadius: round ? 999 : 12 }}>
            {n.shape === 'circle' ? a.slice(0, 2) : a}
          </div>
        ))
      );
    }
    case 'widget_embed':
      return el(
        { ...panel, flexDirection: 'row', alignItems: 'center', minHeight: 56 },
        <>
          <Music size={20} color={p.accent} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 13 }}>{L.apps[n.widget_id ?? ''] ?? n.widget_id ?? L.parts.widget_embed}</div>
            <div style={{ fontSize: 11, color: p.muted }}>{L.parts.widget_embed}</div>
          </div>
        </>
      );
    case 'settings_panel':
    case 'widget_toggle_list': {
      const left = n.tab_position === 'left';
      const bottom = n.tab_position === 'bottom';
      const tabRadius = n.tab_style === 'rect' ? 8 : n.tab_style === 'underline' ? 0 : 999;
      const tabs = (
        <div style={{ display: 'flex', flexDirection: left ? 'column' : 'row', gap: 6, width: left ? 116 : undefined, flex: 'none' }}>
          {['GENERAL', 'APPS', 'KEYBOARD', 'DESKTOP'].map((t, i) => (
            <div key={t} style={{ ...tile, border: 'none', padding: '7px 10px', borderRadius: tabRadius, fontSize: 11, background: n.tab_style === 'underline' ? 'transparent' : i === 0 ? p.accent : p.buttonBg, color: i === 0 ? (n.tab_style === 'underline' ? p.accent : '#0b1120') : p.text }}>
              {t}
            </div>
          ))}
        </div>
      );
      const rows = (
        <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: n.layout === 'grid' ? '1fr 1fr' : '1fr', gap: 6, alignContent: 'start', overflow: 'hidden' }}>
          {[['Language', 'AUTO'], ['Theme', c.m.id], ['Hand', 'LEFT'], ['Opacity', '100%'], ['Popup Alerts', 'ON'], ['Alert Position', 'BOTTOM']].map(([k, v]) => (
            <div key={k} style={{ ...tile, justifyContent: 'space-between', padding: '0 10px', height: n.row_height ?? 34, fontWeight: 400 }}>
              <span>{k}</span>
              <span style={{ color: p.accent, fontFamily: 'Consolas, monospace', fontSize: 11.5 }}>{v}</span>
            </div>
          ))}
        </div>
      );
      return el({ ...panel, flexDirection: left ? 'row' : 'column', gap: 10 }, n.type === 'widget_toggle_list' ? rows : bottom ? <>{rows}{tabs}</> : <>{tabs}{rows}</>);
    }
    case 'surface':
      return el({ ...tile, background: '#000', color: p.muted }, L.parts.surface);
    default:
      return el({ ...tile, color: p.muted }, n.type);
  }
}

interface Props {
  manifest: ThemeManifest;
  screen: string;
  frame: string | null;
  accent: string | null;
  assets: Record<string, string>;
  interactive?: boolean;
  now?: Date;
}

/** One screen drawn at its native canvas size (1 CSS px = 1 canvas px). */
export const ScreenView: React.FC<Props> = ({ manifest, screen, frame, accent, assets, interactive = false, now }) => {
  const info = getScreen(manifest, screen);
  const root = rootOf(manifest, screen);
  if (!info || !root) return null;
  const c: Ctx = { m: manifest, screen, frame, p: buildPalette(manifest, accent), assets, interactive, now: now ?? new Date() };
  const font: React.CSSProperties = { fontFamily: '"Segoe UI", "Yu Gothic UI", sans-serif' };

  if (info.kind === 'modal') {
    // A modal is centred over the wrist panel, sized to its own content.
    const wrist = getScreen(manifest, WRIST)!;
    const back: Ctx = { ...c, screen: WRIST, frame: wrist.defaultFrame, interactive: false };
    return (
      <div style={{ ...font, position: 'relative', width: wrist.canvas.width, height: wrist.canvas.height }}>
        <div style={{ position: 'absolute', inset: 0, opacity: 0.35, pointerEvents: 'none' }}>
          <div style={{ width: wrist.canvas.width, display: 'flex', flexDirection: 'column' }}>
            {renderNode(manifest.root, { screen: WRIST, frame: null, path: [] }, back)}
          </div>
        </div>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'relative', display: 'flex' }}>{renderNode(root, { screen, frame: null, path: [] }, c)}</div>
        </div>
      </div>
    );
  }
  return (
    <div style={{ ...font, position: 'relative', width: info.canvas.width, minHeight: info.canvas.height, display: 'flex', flexDirection: 'column' }}>
      {renderNode(root, { screen, frame: null, path: [] }, c)}
    </div>
  );
};

/** Scaled-down, non-interactive screen used for frame thumbnails and the transition map. */
export const Thumb: React.FC<Omit<Props, 'interactive'> & { width: number }> = ({ width, ...rest }) => {
  const info = getScreen(rest.manifest, rest.screen);
  if (!info) return null;
  const size = info.kind === 'modal' ? getScreen(rest.manifest, WRIST)!.canvas : info.canvas;
  const scale = width / size.width;
  return (
    <div className="thumb" style={{ width, height: Math.round(size.height * scale) }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: size.width, height: size.height, pointerEvents: 'none' }}>
        <ScreenView {...rest} />
      </div>
    </div>
  );
};
