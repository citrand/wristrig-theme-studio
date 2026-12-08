import React, { useEffect, useState } from 'react';
import { NodeAddress, sameAddress, ThemeManifest, ThemeNode } from '../types';

interface Props {
  manifest: ThemeManifest;
  activeState: string;
  activeColor: string;
  selected: NodeAddress | null;
  zoom: number;
  onSelect: (addr: NodeAddress) => void;
  onSwitchState: (st: string) => void;
}

function rgbaCss(hex?: string, fallback = 'rgba(30,41,59,0.88)'): string {
  if (!hex || !hex.startsWith('#')) return fallback;
  const raw = hex.slice(1);
  if (raw.length === 6) return `#${raw}`;
  if (raw.length === 8) {
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    const a = parseInt(raw.slice(6, 8), 16) / 255;
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }
  return fallback;
}

function mapAlign(v?: string): React.CSSProperties['alignItems'] {
  switch (v) {
    case 'start': return 'flex-start';
    case 'center': return 'center';
    case 'end': return 'flex-end';
    default: return 'stretch';
  }
}

function mapJustify(v?: string): React.CSSProperties['justifyContent'] {
  switch (v) {
    case 'center': return 'center';
    case 'end': return 'flex-end';
    case 'between': return 'space-between';
    case 'around': return 'space-around';
    default: return 'flex-start';
  }
}

export const CanvasPreview: React.FC<Props> = ({
  manifest,
  activeState,
  activeColor,
  selected,
  zoom,
  onSelect,
  onSwitchState,
}) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const st = manifest.style || {};
  const accentHex =
    manifest.colors?.[activeColor]?.accent ||
    Object.values(manifest.colors || {})[0]?.accent ||
    '#38bdf8ff';

  const palette = {
    bg: rgbaCss(st.bg_color, 'rgba(30,41,59,0.92)'),
    surface: rgbaCss(st.surface_color, 'rgba(49,59,80,0.88)'),
    border: rgbaCss(st.border_color, 'rgba(255,255,255,0.28)'),
    buttonBg: rgbaCss(st.button_bg, 'rgba(255,255,255,0.16)'),
    text: rgbaCss(st.text_color, '#ffffff'),
    muted: rgbaCss(st.muted_color, 'rgba(220,228,240,0.82)'),
    accent: rgbaCss(accentHex, '#38bdf8'),
    success: rgbaCss(st.success_color, '#34d399'),
    danger: rgbaCss(st.danger_color, '#f87171'),
    defaultRadius: st.corner_radius ?? 20,
    buttonRadius: st.button_radius ?? 14,
  };

  const hhmm = now.toTimeString().slice(0, 5);
  const seconds = `:${now.toTimeString().slice(6, 8)}`;
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const renderTemplate = (raw?: string): string => {
    if (!raw) return '';
    return raw
      .replace(/\{time\.hhmm\}/g, hhmm)
      .replace(/\{time\.seconds\}/g, seconds)
      .replace(/\{time\.date\}/g, dateStr)
      .replace(/\{vr\.elapsed\}/g, '01:24')
      .replace(/\{vr\.hmd_battery\}/g, '84%')
      .replace(/\{vr\.left_battery\}/g, '92%')
      .replace(/\{vr\.right_battery\}/g, '78%');
  };

  const resolveColor = (name?: string): string => {
    switch (name) {
      case 'muted': return palette.muted;
      case 'accent': return palette.accent;
      case 'success': return palette.success;
      case 'danger': return palette.danger;
      default: return palette.text;
    }
  };

  const renderNode = (node: ThemeNode, addr: NodeAddress): React.ReactNode => {
    const isSelected = sameAddress(selected, addr);
    const key = `${addr.scope}:${addr.path.join('.')}`;

    const handleClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      onSelect(addr);
      if (node.on_click?.startsWith('set_state:')) {
        onSwitchState(node.on_click.slice('set_state:'.length));
      }
    };

    const selStyle: React.CSSProperties = isSelected
      ? { outline: '2px solid #38bdf8', outlineOffset: 2 }
      : {};

    if (node.type === 'state_switch') {
      const stateNode = manifest.states?.[activeState];
      if (!stateNode) {
        return (
          <div
            key={key}
            onClick={handleClick}
            style={{
              padding: 12,
              borderRadius: 12,
              border: '1px dashed rgba(255,255,255,0.25)',
              color: palette.muted,
              fontSize: 12,
              ...selStyle,
            }}
          >
            state_switch ({activeState}: empty)
          </div>
        );
      }
      return (
        <React.Fragment key={key}>
          {renderNode(stateNode, { scope: `state:${activeState}`, path: [] })}
        </React.Fragment>
      );
    }

    if (node.type === 'row' || node.type === 'col' || node.type === 'column') {
      const isRow = node.type === 'row';
      const cardBg =
        node.card === 'bg'
          ? palette.bg
          : node.card === 'surface'
            ? palette.surface
            : undefined;
      const border = cardBg ? `1px solid ${palette.border}` : undefined;
      const chamferClip =
        cardBg && node.chamfer && node.chamfer > 0
          ? `polygon(${node.chamfer}px 0, calc(100% - ${node.chamfer}px) 0, 100% ${node.chamfer}px, 100% calc(100% - ${node.chamfer}px), calc(100% - ${node.chamfer}px) 100%, ${node.chamfer}px 100%, 0 calc(100% - ${node.chamfer}px), 0 ${node.chamfer}px)`
          : undefined;
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            display: 'flex',
            flexDirection: isRow ? 'row' : 'column',
            width: node.w ? `${node.w}px` : undefined,
            height: node.h ? `${node.h}px` : undefined,
            flex: node.flex ?? undefined,
            padding: node.padding ? `${node.padding}px` : undefined,
            gap: node.gap ? `${node.gap}px` : undefined,
            alignItems: mapAlign(node.align),
            justifyContent: mapJustify(node.justify),
            background: cardBg,
            border,
            borderRadius: cardBg && !chamferClip ? `${node.radius ?? palette.defaultRadius}px` : undefined,
            clipPath: chamferClip,
            boxSizing: 'border-box',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {(node.children || []).map((child, idx) =>
            renderNode(child, { scope: addr.scope, path: [...addr.path, idx] })
          )}
        </div>
      );
    }

    if (node.type === 'text') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            flex: node.flex ?? undefined,
            fontSize: `${node.size ?? 15}px`,
            fontFamily: node.font === 'mono' ? 'Consolas, monospace' : 'Segoe UI, sans-serif',
            color: resolveColor(node.color),
            textAlign: node.align === 'center' ? 'center' : node.align === 'end' ? 'right' : 'left',
            lineHeight: 1.15,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {renderTemplate(node.text || '')}
        </div>
      );
    }

    if (node.type === 'button') {
      const isActive = node.active_state === activeState;
      const radius =
        node.shape === 'circle'
          ? '999px'
          : node.shape === 'pill'
            ? '999px'
            : `${node.radius ?? palette.buttonRadius}px`;
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: node.w ? `${node.w}px` : undefined,
            height: node.h ? `${node.h}px` : '44px',
            flex: node.flex ?? undefined,
            background: isActive ? palette.accent : palette.buttonBg,
            border: node.borderless ? 'none' : `1px solid ${isActive ? palette.accent : palette.border}`,
            borderRadius: radius,
            color: isActive ? '#0b1120' : palette.text,
            fontWeight: 600,
            fontSize: 13,
            boxSizing: 'border-box',
            cursor: 'pointer',
            userSelect: 'none',
            ...selStyle,
          }}
        >
          {node.badge && (
            <span style={{ fontSize: 10, opacity: 0.75, fontFamily: 'Consolas, monospace' }}>
              {node.badge}
            </span>
          )}
          <span>{renderTemplate(node.label || 'Button')}</span>
        </div>
      );
    }

    if (node.type === 'bar') {
      const pct = node.value_key?.includes('left')
        ? 92
        : node.value_key?.includes('right')
          ? 78
          : 84;
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            height: `${node.h ?? 8}px`,
            width: '100%',
            background: 'rgba(255,255,255,0.14)',
            borderRadius: 999,
            overflow: 'hidden',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          <div style={{ width: `${pct}%`, height: '100%', background: palette.accent, borderRadius: 999 }} />
        </div>
      );
    }

    if (node.type === 'spacer') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            flex: node.flex ?? undefined,
            width: node.w ? `${node.w}px` : undefined,
            height: node.h ? `${node.h}px` : undefined,
            ...selStyle,
          }}
        />
      );
    }

    if (node.type === 'widget_grid') {
      const sampleWidgets = ['Keyboard', 'Desktop', 'Browser', 'Media'];
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            height: `${node.h ?? 130}px`,
            padding: 12,
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            borderRadius: `${palette.defaultRadius}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            boxSizing: 'border-box',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, color: palette.accent }}>
            {node.title || 'Widgets'} ({sampleWidgets.length})
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${node.columns ?? 3}, 1fr)`,
              gap: 8,
              flex: 1,
            }}
          >
            {sampleWidgets.slice(0, node.columns ?? 3).map((w) => (
              <div
                key={w}
                style={{
                  background: palette.buttonBg,
                  border: `1px solid ${palette.border}`,
                  borderRadius: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: palette.text,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {w}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (node.type === 'list') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            height: `${node.h ?? 136}px`,
            padding: 12,
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            borderRadius: `${palette.defaultRadius}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            boxSizing: 'border-box',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, color: palette.accent }}>
            {node.title || 'Notifications'} (2)
          </div>
          <div
            style={{
              background: palette.buttonBg,
              borderRadius: 10,
              padding: '6px 10px',
              fontSize: 12,
              color: palette.text,
            }}
          >
            <strong>Discord</strong> — Ready for VRChat!
          </div>
          <div
            style={{
              background: palette.buttonBg,
              borderRadius: 10,
              padding: '6px 10px',
              fontSize: 12,
              color: palette.muted,
            }}
          >
            <strong>SteamVR</strong> — Controller battery 78%
          </div>
        </div>
      );
    }

    if (node.type === 'favorites_bar') {
      const favs = ['Keyboard', 'Desktop', 'Browser', 'Media', 'TrueFrame'].slice(0, node.max_items ?? 5);
      const isCircle = node.shape === 'circle';
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            width: node.w ? `${node.w}px` : '100%',
            height: `${node.h ?? 62}px`,
            padding: 8,
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            borderRadius: `${Math.min(palette.defaultRadius, (node.h ?? 62) * 0.5)}px`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: `${node.gap ?? 10}px`,
            boxSizing: 'border-box',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {favs.map((f) => (
            <div
              key={f}
              style={{
                width: isCircle ? `${(node.h ?? 62) - 16}px` : undefined,
                flex: isCircle ? undefined : 1,
                height: '100%',
                borderRadius: isCircle || node.shape === 'pill' ? 999 : palette.buttonRadius,
                background: palette.buttonBg,
                border: `1px solid ${palette.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: palette.text,
                fontSize: isCircle ? 10 : 12,
                fontWeight: 600,
              }}
            >
              {isCircle ? f.slice(0, 2) : f}
            </div>
          ))}
        </div>
      );
    }

    if (node.type === 'widget_embed') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            height: `${node.h ?? 62}px`,
            padding: '8px 12px',
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            borderRadius: 18,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            boxSizing: 'border-box',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          <span style={{ color: palette.accent, fontSize: 18 }}>♪</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: palette.text }}>Now Playing ({node.widget_id || 'Media'})</div>
            <div style={{ fontSize: 11, color: palette.muted }}>Inline Home Widget Embed</div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {['⏮', 'Play', '⏭'].map((b) => (
              <div
                key={b}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: palette.buttonBg,
                  border: `1px solid ${palette.border}`,
                  fontSize: 11,
                  color: palette.text,
                }}
              >
                {b}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (node.type === 'ring') {
      const sz = Math.min(node.w ?? 68, node.h ?? 68);
      const stroke = node.thickness ?? 6;
      const r = (sz - stroke) / 2 - 2;
      const circ = 2 * Math.PI * r;
      const pct = node.value_key?.includes('left') ? 92 : node.value_key?.includes('right') ? 78 : 84;
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            width: `${node.w ?? 68}px`,
            height: `${node.h ?? 68}px`,
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          <svg width={sz} height={sz} style={{ transform: 'rotate(-90deg)' }}>
            <circle cx={sz / 2} cy={sz / 2} r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={stroke} />
            <circle
              cx={sz / 2}
              cy={sz / 2}
              r={r}
              fill="none"
              stroke={resolveColor(node.color || 'accent')}
              strokeWidth={stroke}
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - pct / 100)}
              strokeLinecap="round"
            />
          </svg>
          {node.label && (
            <span style={{ position: 'absolute', fontSize: 11, fontFamily: 'Consolas, monospace', color: palette.text }}>
              {renderTemplate(node.label)}
            </span>
          )}
        </div>
      );
    }

    if (node.type === 'icon') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            width: `${node.w ?? node.size ?? 24}px`,
            height: `${node.h ?? node.size ?? 24}px`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: resolveColor(node.color || 'accent'),
            fontSize: `${node.size ?? 20}px`,
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          ★
        </div>
      );
    }

    if (node.type === 'image') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            width: `${node.w ?? 64}px`,
            height: `${node.h ?? 64}px`,
            borderRadius: 10,
            border: `1px dashed ${palette.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 11,
            color: palette.muted,
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {node.src || 'image.png'}
        </div>
      );
    }

    if (node.type === 'settings_panel') {
      const rows = [
        ['Language', 'AUTO (JA)'],
        ['Theme', manifest.id],
        ['Hand', 'LEFT'],
        ['Opacity', '100%'],
        ['Popup Alerts', 'ON'],
        ['Alert Position', 'BOTTOM'],
      ];
      const tabPos = node.tab_position || 'top';
      const isLeft = tabPos === 'left';
      const isBottom = tabPos === 'bottom';
      const isGrid = node.layout === 'grid';
      const tabsEl = (
        <div
          style={{
            display: 'flex',
            flexDirection: isLeft ? 'column' : 'row',
            width: isLeft ? 116 : undefined,
            gap: 6,
          }}
        >
          {['GENERAL', 'APPS', 'KEYBOARD', 'DESKTOP'].map((tab, i) => (
            <div
              key={tab}
              style={{
                padding: '6px 10px',
                borderRadius: node.tab_style === 'rect' ? 8 : node.tab_style === 'underline' ? 4 : 999,
                fontSize: 11,
                fontWeight: 700,
                background:
                  node.tab_style === 'underline'
                    ? 'transparent'
                    : i === 0
                      ? palette.accent
                      : palette.buttonBg,
                borderBottom: node.tab_style === 'underline' && i === 0 ? `2px solid ${palette.accent}` : undefined,
                color: i === 0 && node.tab_style !== 'underline' ? '#0b1120' : i === 0 ? palette.accent : palette.text,
              }}
            >
              {tab}
            </div>
          ))}
        </div>
      );
      const listEl = (
        <div
          style={{
            flex: 1,
            display: 'grid',
            gridTemplateColumns: isGrid ? '1fr 1fr' : '1fr',
            gap: 6,
            alignContent: 'start',
          }}
        >
          {rows.map(([k, v]) => (
            <div
              key={k}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 10,
                background: palette.buttonBg,
                fontSize: 12.5,
                color: palette.text,
              }}
            >
              <span>{k}</span>
              <span style={{ color: palette.accent, fontFamily: 'Consolas, monospace', fontSize: 11.5 }}>{v}</span>
            </div>
          ))}
        </div>
      );
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            height: `${node.h ?? 380}px`,
            padding: 14,
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            borderRadius: `${palette.defaultRadius}px`,
            display: 'flex',
            flexDirection: isLeft ? 'row' : 'column',
            gap: 10,
            boxSizing: 'border-box',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {isBottom ? (
            <>
              {listEl}
              {tabsEl}
            </>
          ) : (
            <>
              {tabsEl}
              {listEl}
            </>
          )}
        </div>
      );
    }

    if (node.type === 'badge') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 10px',
            borderRadius: 999,
            background: `${palette.accent}28`,
            border: `1px solid ${palette.accent}aa`,
            color: palette.text,
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {Boolean(node.dot) && (
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: palette.accent }} />
          )}
          <span>{renderTemplate(String(node.text || 'BADGE'))}</span>
        </div>
      );
    }

    if (node.type === 'divider') {
      const isVert = node.orientation === 'vertical';
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: isVert ? 10 : '100%',
            height: isVert ? `${node.h ?? 40}px` : `${node.h ?? 16}px`,
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          <div style={{ flex: 1, height: isVert ? '100%' : 1, width: isVert ? 1 : '100%', background: palette.border }} />
          {!isVert && node.label && (
            <>
              <span style={{ fontSize: 11, color: palette.muted }}>{node.label}</span>
              <div style={{ flex: 1, height: 1, background: palette.border }} />
            </>
          )}
        </div>
      );
    }

    if (node.type === 'switch') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: `${node.h ?? 38}px`,
            padding: '0 8px',
            color: palette.text,
            fontSize: 14,
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          <span>{node.label || 'Toggle'}</span>
          <div style={{ width: 46, height: 24, borderRadius: 999, background: palette.accent, position: 'relative' }}>
            <div style={{ width: 18, height: 18, borderRadius: '50%', background: '#fff', position: 'absolute', right: 3, top: 3 }} />
          </div>
        </div>
      );
    }

    if (node.type === 'tabs') {
      const items = (Array.isArray(node.items) ? node.items : [{ label: 'Tab 1' }, { label: 'Tab 2' }]) as Array<{ label?: string; state?: string }>;
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            display: 'flex',
            gap: 6,
            padding: 4,
            height: `${node.h ?? 40}px`,
            borderRadius: 999,
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            boxSizing: 'border-box',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {items.map((it, i) => {
            const act = it.state === activeState || (i === 0 && !items.some((x) => x.state === activeState));
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 999,
                  background: act ? palette.accent : 'transparent',
                  color: act ? '#0b1120' : palette.muted,
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                {it.label || `Tab ${i + 1}`}
              </div>
            );
          })}
        </div>
      );
    }

    if (node.type === 'slider') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            height: `${node.h ?? 38}px`,
            padding: '0 6px',
            color: palette.text,
            fontSize: 13,
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {node.label && <span>{node.label}</span>}
          <div style={{ flex: 1, height: 6, borderRadius: 999, background: 'rgba(148,163,184,0.3)', position: 'relative' }}>
            <div style={{ width: '65%', height: '100%', borderRadius: 999, background: palette.accent }} />
          </div>
          <span style={{ fontSize: 12, color: palette.muted, fontFamily: 'Consolas, monospace' }}>65</span>
        </div>
      );
    }

    if (node.type === 'dropdown') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: `${node.h ?? 38}px`,
            padding: '0 12px',
            borderRadius: 10,
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            color: palette.text,
            fontSize: 13.5,
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          <span>{node.label || 'Select...'}</span>
          <span style={{ color: palette.muted }}>▾</span>
        </div>
      );
    }

    if (node.type === 'home_board') {
      return (
        <div
          key={key}
          onClick={handleClick}
          style={{
            height: `${node.h ?? 320}px`,
            padding: 12,
            borderRadius: `${palette.defaultRadius}px`,
            background: palette.surface,
            border: `1px solid ${palette.border}`,
            display: 'grid',
            gridTemplateColumns: `repeat(${node.columns ?? 4}, 1fr)`,
            gap: node.gap ?? 10,
            boxSizing: 'border-box',
            cursor: 'pointer',
            ...selStyle,
          }}
        >
          {['Media', 'OBS', 'Desktop', 'Keyboard'].map((name) => (
            <div
              key={name}
              style={{
                borderRadius: 14,
                background: palette.buttonBg,
                border: `1px solid ${palette.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: palette.text,
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {name}
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  return (
    <div
      className="canvas-stage"
      style={{
        transform: `scale(${zoom})`,
        transformOrigin: 'top center',
        width: `${manifest.canvas.width}px`,
        minHeight: `${manifest.canvas.height}px`,
      }}
    >
      {renderNode(manifest.root, { scope: 'root', path: [] })}
    </div>
  );
};
