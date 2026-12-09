/**
 * The stage: one screen drawn at canvas scale with direct manipulation on top.
 * Free-placed parts are dragged and resized freely (with alignment guides); auto-arranged parts
 * are dragged to change their order. In play mode clicks run the parts' commands instead.
 */
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { L } from '../locales/ja';
import {
  Addr,
  addrKey,
  arrangeOf,
  Arrange,
  childOf,
  getScreen,
  isContainer,
  isFree,
  nodeAt,
  parentOf,
  parseAddrKey,
  sameAddr,
  ThemeManifest,
  ThemeNode,
  WRIST,
} from '../model';
import { duplicateNode, insertNode, makePart, patchNode, Rect, removeNode, reorderNode } from '../ops';
import { partDef } from '../catalog';
import { ScreenView } from '../render/ScreenView';

export interface StageHandle {
  /** Drop a palette part at a viewport position. Returns false when the pointer is off the stage. */
  dropPart(type: string, clientX: number, clientY: number): boolean;
  hoverPart(clientX: number, clientY: number): void;
  clearHover(): void;
  /** Add a part to the selected container (or the screen) without dragging. */
  addPart(type: string): void;
  /** Rectangle of a node in canvas pixels, relative to the stage. */
  measure(addr: Addr): Rect | null;
}

interface Props {
  manifest: ThemeManifest;
  screen: string;
  frame: string | null;
  selection: Addr | null;
  zoom: number;
  play: boolean;
  /** New parts go into the part of the screen shared by every frame instead of the active frame. */
  dropShared: boolean;
  accent: string | null;
  assets: Record<string, string>;
  onSelect: (addr: Addr | null) => void;
  onChange: (next: ThemeManifest, coalesce?: string) => void;
  onCommand: (cmd: string) => void;
  onToast: (msg: string) => void;
}

interface DropTarget {
  container: Addr;
  arrange: Arrange;
  index: number;
  pos: { x: number; y: number };
  /** Highlight in stage coordinates: the container outline (free) or the insertion line (auto). */
  mark: Rect;
  line: boolean;
}

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof HANDLES)[number];
const SNAP_PX = 6;
let dragSeq = 0;

function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

export const Stage = forwardRef<StageHandle, Props>(function Stage(
  { manifest, screen, frame, selection, zoom, play, dropShared, accent, assets, onSelect, onChange, onCommand, onToast },
  ref
) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<Rect | null>(null);
  const [hover, setHover] = useState<Rect | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const [drop, setDrop] = useState<DropTarget | null>(null);
  const [now, setNow] = useState(() => new Date());
  const clipboard = useRef<ThemeNode | null>(null);
  const dragging = useRef(false);
  const live = useRef({ manifest, selection, zoom, frame, screen, dropShared });
  live.current = { manifest, selection, zoom, frame, screen, dropShared };

  const info = getScreen(manifest, screen);
  const canvas = info?.kind === 'modal' ? getScreen(manifest, WRIST)!.canvas : (info?.canvas ?? { width: 760, height: 560 });

  // The clock only needs minute precision on the stage; a slow tick keeps the editor idle.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(t);
  }, []);

  const elFor = useCallback((addr: Addr): HTMLElement | null => {
    return stageRef.current?.querySelector<HTMLElement>(`[data-addr="${CSS.escape(addrKey(addr))}"]`) ?? null;
  }, []);

  const rectOfEl = useCallback((el: Element): Rect => {
    const s = stageRef.current!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const z = live.current.zoom;
    return { x: (r.left - s.left) / z, y: (r.top - s.top) / z, w: r.width / z, h: r.height / z };
  }, []);

  const measure = useCallback(
    (addr: Addr): Rect | null => {
      const el = elFor(addr);
      return el ? rectOfEl(el) : null;
    },
    [elFor, rectOfEl]
  );

  useLayoutEffect(() => {
    const r = selection && selection.screen === screen ? measure(selection) : null;
    setSel((prev) => (JSON.stringify(prev) === JSON.stringify(r) ? prev : r));
  });

  /** Where a part would land for a pointer position: which container, and where inside it. */
  const locateDrop = useCallback(
    (clientX: number, clientY: number, size: [number, number]): DropTarget | null => {
      const stage = stageRef.current;
      if (!stage) return null;
      const { manifest: m, screen: sc, zoom: z } = live.current;
      const sr = stage.getBoundingClientRect();
      if (clientX < sr.left || clientX > sr.right || clientY < sr.top || clientY > sr.bottom) return null;
      const hit = document.elementFromPoint(clientX, clientY);
      let el = hit && stage.contains(hit) ? hit.closest<HTMLElement>('[data-container]') : null;
      // Shared-layer mode skips containers that belong to a frame (their key does not start with '@').
      while (el && live.current.dropShared && !el.dataset.addr?.startsWith('@')) {
        el = el.parentElement?.closest<HTMLElement>('[data-container]') ?? null;
      }
      el ??= stage.querySelector<HTMLElement>('[data-container]');
      if (!el?.dataset.addr) return null;
      const container = parseAddrKey(sc, el.dataset.addr);
      const node = nodeAt(m, container);
      if (!node) return null;
      const arrange = arrangeOf(node);
      const box = rectOfEl(el);
      const er = el.getBoundingClientRect();
      const pos = { x: (clientX - er.left) / z - size[0] / 2, y: (clientY - er.top) / z - size[1] / 2 };
      if (arrange === 'free') return { container, arrange, index: (node.children ?? []).length, pos, mark: box, line: false };

      const kids = (node.children ?? []).map((_, i) => elFor(childOf(container, i)));
      const horizontal = arrange === 'row';
      let index = kids.length;
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (!k) continue;
        const r = k.getBoundingClientRect();
        const mid = horizontal ? r.left + r.width / 2 : r.top + r.height / 2;
        if ((horizontal ? clientX : clientY) < mid) {
          index = i;
          break;
        }
      }
      let mark: Rect;
      const refEl = kids[Math.min(index, kids.length - 1)];
      if (refEl) {
        const r = rectOfEl(refEl);
        const after = index >= kids.length;
        mark = horizontal
          ? { x: (after ? r.x + r.w : r.x) - 2, y: box.y + 2, w: 4, h: box.h - 4 }
          : { x: box.x + 2, y: (after ? r.y + r.h : r.y) - 2, w: box.w - 4, h: 4 };
      } else {
        mark = box;
      }
      return { container, arrange, index, pos, mark, line: !!refEl };
    },
    [elFor, rectOfEl]
  );

  const place = useCallback(
    (type: string, target: DropTarget): void => {
      if (type === 'spacer' && target.arrange === 'free') {
        onToast(L.stage.spacerInFree);
        return;
      }
      const node = makePart(type, target.arrange, target.pos);
      const res = insertNode(live.current.manifest, target.container, node, target.arrange === 'free' ? undefined : target.index);
      onChange(res.manifest);
      onSelect(res.addr);
    },
    [onChange, onSelect, onToast]
  );

  useImperativeHandle(
    ref,
    (): StageHandle => ({
      measure,
      hoverPart(clientX, clientY) {
        setDrop(locateDrop(clientX, clientY, [0, 0]));
      },
      clearHover() {
        setDrop(null);
      },
      dropPart(type, clientX, clientY) {
        setDrop(null);
        const target = locateDrop(clientX, clientY, partDef(type).size);
        if (!target) return false;
        place(type, target);
        return true;
      },
      addPart(type) {
        const { manifest: m, selection: s, screen: sc, frame: fr, dropShared: shared } = live.current;
        // Prefer the selected container, then the selection's parent, then the active frame, then the screen.
        const candidates: Array<Addr | null> = [
          s && s.screen === sc ? s : null,
          s && s.screen === sc ? parentOf(s) : null,
          fr && !shared ? { screen: sc, frame: fr, path: [] } : null,
          { screen: sc, frame: null, path: [] },
        ];
        const container = candidates.find((a) => a && isContainer(nodeAt(m, a)) && elFor(a));
        if (!container) return;
        const node = nodeAt(m, container)!;
        const box = measure(container);
        const [w, h] = partDef(type).size;
        const count = (node.children ?? []).length;
        const pos = {
          x: Math.max(8, ((box?.w ?? 200) - w) / 2 + (count % 5) * 12),
          y: Math.max(8, ((box?.h ?? 200) - h) / 2 + (count % 5) * 12),
        };
        place(type, { container, arrange: arrangeOf(node), index: count, pos, mark: box ?? { x: 0, y: 0, w: 0, h: 0 }, line: false });
      },
    }),
    [elFor, locateDrop, measure, place]
  );

  /* ---------- drag: move / reorder / resize ---------- */

  const runDrag = (onMove: (dx: number, dy: number, ev: PointerEvent) => void, onEnd: (moved: boolean) => void) => (start: React.PointerEvent) => {
    const sx = start.clientX;
    const sy = start.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      dragging.current = true;
      setHover(null);
      onMove(dx / live.current.zoom, dy / live.current.zoom, ev);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      dragging.current = false;
      setGuides({ v: [], h: [] });
      setDrop(null);
      onEnd(moved);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const startMove = (e: React.PointerEvent, addr: Addr) => {
    const start = manifest;
    const node = nodeAt(start, addr);
    const parent = parentOf(addr);
    const self = measure(addr);
    const pBox = parent ? measure(parent) : null;
    if (!node || !parent || !self || !pBox) return;

    if (isFree(node)) {
      const base = { x: node.x ?? self.x - pBox.x, y: node.y ?? self.y - pBox.y };
      const sibs = (nodeAt(start, parent)?.children ?? [])
        .map((_, i) => (i === addr.path[addr.path.length - 1] ? null : measure(childOf(parent, i))))
        .filter((r): r is Rect => !!r);
      // Alignment candidates in the parent's coordinate space: its edges and centre, plus each sibling's.
      const xs = [0, pBox.w / 2, pBox.w, ...sibs.flatMap((r) => [r.x - pBox.x, r.x - pBox.x + r.w / 2, r.x - pBox.x + r.w])];
      const ys = [0, pBox.h / 2, pBox.h, ...sibs.flatMap((r) => [r.y - pBox.y, r.y - pBox.y + r.h / 2, r.y - pBox.y + r.h])];
      const key = `move:${++dragSeq}`;
      const snap = (pos: number, size: number, cands: number[], tol: number): [number, number | null] => {
        let best: [number, number | null] = [pos, null];
        let bestD = tol;
        for (const off of [0, size / 2, size]) {
          for (const cnd of cands) {
            const d = Math.abs(pos + off - cnd);
            if (d < bestD) {
              bestD = d;
              best = [cnd - off, cnd];
            }
          }
        }
        return best;
      };
      runDrag(
        (dx, dy, ev) => {
          const tol = ev.altKey ? 0 : SNAP_PX / live.current.zoom;
          let [nx, gx] = snap(base.x + (ev.shiftKey && Math.abs(dy) > Math.abs(dx) ? 0 : dx), self.w, xs, tol);
          let [ny, gy] = snap(base.y + (ev.shiftKey && Math.abs(dx) >= Math.abs(dy) ? 0 : dy), self.h, ys, tol);
          nx = Math.round(nx);
          ny = Math.round(ny);
          setGuides({ v: gx == null ? [] : [pBox.x + gx], h: gy == null ? [] : [pBox.y + gy] });
          onChange(patchNode(start, addr, { x: nx, y: ny }), key);
        },
        () => undefined
      )(e);
      return;
    }

    // Auto-arranged part: dragging changes its order among its siblings.
    const pNode = nodeAt(start, parent)!;
    const horizontal = arrangeOf(pNode) === 'row';
    const from = addr.path[addr.path.length - 1];
    let to = from;
    runDrag(
      (_dx, _dy, ev) => {
        const kids = (pNode.children ?? []).map((_, i) => elFor(childOf(parent, i)));
        let index = kids.length - 1;
        let slot = 0;
        let found = false;
        for (let i = 0; i < kids.length; i++) {
          const k = kids[i];
          if (!k || i === from) continue;
          const r = k.getBoundingClientRect();
          const mid = horizontal ? r.left + r.width / 2 : r.top + r.height / 2;
          if ((horizontal ? ev.clientX : ev.clientY) < mid) {
            index = slot;
            found = true;
            const b = rectOfEl(k);
            setDrop({ container: parent, arrange: 'row', index, pos: { x: 0, y: 0 }, line: true, mark: horizontal ? { x: b.x - 3, y: pBox.y, w: 4, h: pBox.h } : { x: pBox.x, y: b.y - 3, w: pBox.w, h: 4 } });
            break;
          }
          slot++;
        }
        if (!found) {
          const lastEl = [...kids].reverse().find((k, i) => k && kids.length - 1 - i !== from);
          if (lastEl) {
            const b = rectOfEl(lastEl);
            setDrop({ container: parent, arrange: 'row', index, pos: { x: 0, y: 0 }, line: true, mark: horizontal ? { x: b.x + b.w - 1, y: pBox.y, w: 4, h: pBox.h } : { x: pBox.x, y: b.y + b.h - 1, w: pBox.w, h: 4 } });
          }
        }
        to = index;
      },
      (moved) => {
        if (!moved || to === from) return;
        const res = reorderNode(start, addr, to);
        onChange(res.manifest);
        onSelect(res.addr);
      }
    )(e);
  };

  const startResize = (e: React.PointerEvent, handle: Handle) => {
    e.stopPropagation();
    e.preventDefault();
    if (!selection) return;
    const addr = selection;
    const start = manifest;
    const node = nodeAt(start, addr);
    const parent = parentOf(addr);
    const self = measure(addr);
    if (!node || !self) return;
    const pBox = (parent && measure(parent)) || { x: 0, y: 0, w: 0, h: 0 };
    const free = isFree(node);
    const base = { x: node.x ?? self.x - pBox.x, y: node.y ?? self.y - pBox.y, w: self.w, h: self.h };
    const pNode = parent ? nodeAt(start, parent) : null;
    const key = `resize:${++dragSeq}`;
    runDrag(
      (dx, dy) => {
        let { x, y, w, h } = base;
        if (handle.includes('e')) w = base.w + dx;
        if (handle.includes('s')) h = base.h + dy;
        if (handle.includes('w')) {
          w = base.w - dx;
          x = base.x + dx;
        }
        if (handle.includes('n')) {
          h = base.h - dy;
          y = base.y + dy;
        }
        if (w < 8) {
          if (handle.includes('w')) x -= 8 - w;
          w = 8;
        }
        if (h < 8) {
          if (handle.includes('n')) y -= 8 - h;
          h = 8;
        }
        const patch: Record<string, unknown> = {};
        const horiz = handle.includes('e') || handle.includes('w');
        const vert = handle.includes('n') || handle.includes('s');
        if (horiz) patch.w = Math.round(w);
        if (vert) patch.h = Math.round(h);
        if (free) {
          patch.x = Math.round(x);
          patch.y = Math.round(y);
        } else if (node.flex != null && pNode) {
          // A part that stretches to fill the main axis stops stretching once sized by hand.
          const mainHoriz = pNode.type === 'row';
          if ((mainHoriz && horiz) || (!mainHoriz && vert)) patch.flex = undefined;
        }
        onChange(patchNode(start, addr, patch), key);
      },
      () => undefined
    )(e);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (play || e.button !== 0) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-addr]');
    if (!el?.dataset.addr) {
      onSelect(null);
      return;
    }
    const addr = parseAddrKey(screen, el.dataset.addr);
    onSelect(addr);
    if (addr.path.length > 0) startMove(e, addr);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (play || dragging.current) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-addr]');
    const r = el ? rectOfEl(el) : null;
    setHover((prev) => (JSON.stringify(prev) === JSON.stringify(r) ? prev : r));
  };

  const onClick = (e: React.MouseEvent) => {
    if (!play) return;
    const cmd = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]')?.dataset.cmd;
    if (cmd) onCommand(cmd);
  };

  /* ---------- keyboard ---------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { manifest: m, selection: s, screen: sc } = live.current;
      if (play || isTyping(e.target) || !s || s.screen !== sc) return;
      const node = nodeAt(m, s);
      if (!node) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const step = e.shiftKey ? 10 : 1;
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (arrows[e.key] && isFree(node)) {
        e.preventDefault();
        const [dx, dy] = arrows[e.key];
        onChange(patchNode(m, s, { x: (node.x ?? 0) + dx, y: (node.y ?? 0) + dy }), `nudge:${addrKey(s)}`);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && s.path.length > 0) {
        e.preventDefault();
        onChange(removeNode(m, s));
        onSelect(parentOf(s));
      } else if (e.key === 'Escape') {
        onSelect(parentOf(s));
      } else if (ctrl && e.key.toLowerCase() === 'd' && s.path.length > 0) {
        e.preventDefault();
        const res = duplicateNode(m, s);
        onChange(res.manifest);
        onSelect(res.addr);
      } else if (ctrl && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'x') && s.path.length > 0) {
        clipboard.current = structuredClone(node);
        if (e.key.toLowerCase() === 'x') {
          onChange(removeNode(m, s));
          onSelect(parentOf(s));
        }
      } else if (ctrl && e.key.toLowerCase() === 'v' && clipboard.current) {
        e.preventDefault();
        const target = isContainer(node) ? s : parentOf(s);
        const tNode = target && nodeAt(m, target);
        if (!target || !tNode) return;
        const copy = structuredClone(clipboard.current);
        if (arrangeOf(tNode) === 'free') {
          copy.x = (copy.x ?? 0) + 16;
          copy.y = (copy.y ?? 0) + 16;
          // A part copied out of an auto-arranged container needs a size to be visible when free-placed.
          if (isContainer(copy) || partDef(copy.type).category) {
            copy.w ??= partDef(copy.type).size[0];
            if (copy.type !== 'text' && copy.type !== 'badge') copy.h ??= partDef(copy.type).size[1];
          }
        } else {
          delete copy.x;
          delete copy.y;
        }
        const res = insertNode(m, target, copy);
        onChange(res.manifest);
        onSelect(res.addr);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onChange, onSelect, play]);

  /* ---------- render ---------- */

  const selNode = selection && selection.screen === screen ? nodeAt(manifest, selection) : null;
  const z = zoom;
  const px = (n: number) => n / z;
  const box = (r: Rect): React.CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
  const handles: Handle[] = !selNode || !selection || selection.path.length === 0 ? [] : isFree(selNode) ? [...HANDLES] : ['e', 'se', 's'];
  const handlePos = (h: Handle, r: Rect): React.CSSProperties => ({
    left: r.x + (h.includes('w') ? 0 : h.includes('e') ? r.w : r.w / 2) - px(5),
    top: r.y + (h.includes('n') ? 0 : h.includes('s') ? r.h : r.h / 2) - px(5),
    width: px(10),
    height: px(10),
    borderWidth: px(1.5),
    cursor: `${h}-resize`,
  });

  return (
    <div className="stage-scale" style={{ width: canvas.width * z, height: canvas.height * z }}>
      <div
        className={`stage ${play ? 'is-play' : ''}`}
        style={{ width: canvas.width, minHeight: canvas.height, transform: `scale(${z})` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
        onClick={onClick}
      >
        <div className="stage-canvas" style={{ width: canvas.width, height: canvas.height, outlineWidth: px(1) }} />
        <div ref={stageRef} className="stage-content">
          <ScreenView manifest={manifest} screen={screen} frame={frame} accent={accent} assets={assets} interactive now={now} />
        </div>
        {!play && (
          <div className="stage-overlay">
            {hover && !sameRect(hover, sel) && <div className="ov-hover" style={{ ...box(hover), outlineWidth: px(1) }} />}
            {drop && <div className={drop.line ? 'ov-line' : 'ov-drop'} style={{ ...box(drop.mark), outlineWidth: px(2) }} />}
            {guides.v.map((x, i) => (
              <div key={`v${i}`} className="ov-guide" style={{ left: x, top: 0, width: px(1), height: '100%' }} />
            ))}
            {guides.h.map((y, i) => (
              <div key={`h${i}`} className="ov-guide" style={{ top: y, left: 0, height: px(1), width: '100%' }} />
            ))}
            {sel && selNode && selection && (
              <>
                <div className="ov-sel" style={{ ...box(sel), outlineWidth: px(1.5) }} />
                <div className="ov-tag" style={{ left: sel.x, top: sel.y - px(20), fontSize: px(11), padding: `${px(1)}px ${px(6)}px`, borderRadius: px(4) }}>
                  {L.parts[selNode.type] ?? selNode.type}
                  <span>{selection.frame ? L.stage.onlyFrame(selection.frame) : L.stage.shared}</span>
                </div>
                {handles.map((h) => (
                  <div key={h} className="ov-handle" style={handlePos(h, sel)} onPointerDown={(e) => startResize(e, h)} />
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

function sameRect(a: Rect | null, b: Rect | null): boolean {
  return !!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;
}

export { sameAddr };
