/**
 * Transition map: every screen and frame as a box, with a line for each button (or swipe)
 * that leads from one to another. Read-only overview; transitions are edited on the buttons.
 */
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { L } from '../locales/ja';
import { Addr, collectLinks, Link, listScreens, ScreenInfo, ThemeManifest } from '../model';
import { Thumb } from '../render/ScreenView';

interface Props {
  manifest: ThemeManifest;
  accent: string | null;
  assets: Record<string, string>;
  onOpen: (screen: string, frame: string | null) => void;
  onPick: (addr: Addr) => void;
  onClose: () => void;
}

interface Edge {
  d: string;
  swipe: boolean;
  label: string;
  lx: number;
  ly: number;
}

const boxId = (screen: string, frame: string | null) => `${screen}|${frame ?? '*'}`;

function screenTitle(s: ScreenInfo): string {
  return s.kind === 'wrist' ? L.screens.wrist : `${L.screens[s.kind]}「${s.key}」`;
}

export const FlowMap: React.FC<Props> = ({ manifest, accent, assets, onOpen, onPick, onClose }) => {
  const screens = listScreens(manifest);
  const links = useMemo(() => collectLinks(manifest), [manifest]);
  const wrap = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<Edge[]>([]);
  const titleOf = (id: string) => {
    const s = screens.find((x) => x.id === id);
    return s ? screenTitle(s) : `${id} ${L.commands.missing}`;
  };

  useLayoutEffect(() => {
    const root = wrap.current;
    if (!root) return;
    const origin = root.getBoundingClientRect();
    const rect = (id: string) => {
      const el = root.querySelector<HTMLElement>(`[data-box="${CSS.escape(id)}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left - origin.left + root.scrollLeft, y: r.top - origin.top + root.scrollTop, w: r.width, h: r.height };
    };
    // One line per (source, target) pair; several buttons with the same route share it.
    const merged = new Map<string, { from: string; to: string; labels: string[]; swipe: boolean }>();
    for (const l of links) {
      const from = boxId(l.fromScreen, l.fromFrame);
      const to = boxId(l.toScreen!, l.toFrame);
      // Closing a window leads away from it, so it is listed below but not drawn as a route into it.
      if (from === to || l.cmd.kind === 'close_window') continue;
      const k = `${from}>${to}`;
      const label = l.via === 'swipe' ? `${L.map.swipe} ${L.map.swipeDir[l.label] ?? l.label}` : l.label;
      const cur = merged.get(k);
      if (cur) {
        if (!cur.labels.includes(label)) cur.labels.push(label);
      } else merged.set(k, { from, to, labels: [label], swipe: l.via === 'swipe' });
    }
    const out: Edge[] = [];
    for (const e of merged.values()) {
      const a = rect(e.from);
      const b = rect(e.to);
      if (!a || !b) continue;
      const sameColumn = Math.abs(a.x - b.x) < 8;
      let d: string;
      let lx: number;
      let ly: number;
      if (sameColumn) {
        // Frames of one screen are stacked: route the line around the right-hand side.
        const x = a.x + a.w;
        const y1 = a.y + a.h / 2;
        const y2 = b.y + b.h / 2;
        const bulge = 34 + Math.min(60, Math.abs(y2 - y1) / 5);
        d = `M ${x} ${y1} C ${x + bulge} ${y1}, ${x + bulge} ${y2}, ${x + 6} ${y2}`;
        lx = x + bulge * 0.75;
        ly = (y1 + y2) / 2;
      } else {
        const forward = b.x > a.x;
        const x1 = forward ? a.x + a.w : a.x;
        const x2 = forward ? b.x - 6 : b.x + b.w + 6;
        const y1 = a.y + a.h / 2;
        const y2 = b.y + Math.min(b.h / 2, 60);
        const mid = (x1 + x2) / 2;
        d = `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`;
        lx = mid;
        ly = (y1 + y2) / 2;
      }
      const shown = e.labels.slice(0, 2).join(' / ') + (e.labels.length > 2 ? ` +${e.labels.length - 2}` : '');
      out.push({ d, swipe: e.swipe, label: shown, lx, ly });
    }
    setEdges(out);
  }, [links, manifest]);

  const describe = (l: Link) => (l.toFrame ? `${titleOf(l.toScreen!)} › ${l.toFrame}` : titleOf(l.toScreen!));

  return (
    <div className="map-overlay">
      <div className="map-panel">
        <header>
          <div>
            <strong>{L.map.title}</strong>
            <small>{L.map.hint}</small>
          </div>
          <button className="icon-btn" title={L.map.close} onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="map-scroll" ref={wrap}>
          <div className="map-columns">
            {screens.map((s) => (
              <div key={s.id} className="map-col">
                <button className="map-title" data-box={boxId(s.id, null)} onClick={() => onOpen(s.id, s.defaultFrame)}>
                  {screenTitle(s)}
                </button>
                {s.hasSwitch && s.frames.length > 0 ? (
                  s.frames.map((f) => (
                    <button key={f} className="map-box" data-box={boxId(s.id, f)} onClick={() => onOpen(s.id, f)}>
                      <Thumb manifest={manifest} screen={s.id} frame={f} accent={accent} assets={assets} width={170} />
                      <span>{f}</span>
                    </button>
                  ))
                ) : (
                  <button className="map-box" onClick={() => onOpen(s.id, s.defaultFrame)}>
                    <Thumb manifest={manifest} screen={s.id} frame={s.defaultFrame} accent={accent} assets={assets} width={170} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <svg className="map-edges">
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
              </marker>
            </defs>
            {edges.map((e, i) => (
              <g key={i} className={e.swipe ? 'swipe' : 'tap'}>
                <path d={e.d} markerEnd="url(#arrow)" />
                <text x={e.lx} y={e.ly - 4} textAnchor="middle">
                  {e.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
        <div className="map-list">
          <h4>{L.map.list}</h4>
          {links.length === 0 && <p className="empty">{L.map.empty}</p>}
          {links.map((l, i) => (
            <button key={i} className="map-row" disabled={!l.from} onClick={() => l.from && onPick(l.from)}>
              <span className="where">
                {titleOf(l.fromScreen)} › {l.fromFrame ?? L.map.allFrames}
              </span>
              <span className={`how ${l.via}`}>
                {l.via === 'swipe' ? `${L.map.swipe} ${L.map.swipeDir[l.label] ?? l.label}` : `「${l.label}」${L.map.tap}`}
              </span>
              <span className="arrow">→</span>
              <span className="what">
                {L.commands[l.cmd.kind]}：{describe(l)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
