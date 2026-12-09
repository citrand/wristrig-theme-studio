/** Editing operations on the node tree. Each returns a new manifest (the input is never mutated). */
import { partDef } from './catalog';
import { Addr, arrangeOf, Arrange, childOf, isFree, nodeAt, parentOf, produce, ThemeManifest, ThemeNode } from './model';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Set (or, with `undefined`, remove) properties on one node. */
export function patchNode(m: ThemeManifest, addr: Addr, patch: Record<string, unknown>): ThemeManifest {
  return produce(m, (d) => {
    const n = nodeAt(d, addr);
    if (!n) return;
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) delete n[k];
      else n[k] = v;
    }
  });
}

export function makePart(type: string, arrange: Arrange, pos?: { x: number; y: number }): ThemeNode {
  const def = partDef(type);
  const node = def.make();
  if (type === 'spacer') return node;
  const [w, h] = def.size;
  if (arrange === 'free') {
    node.x = Math.max(0, Math.round(pos?.x ?? 0));
    node.y = Math.max(0, Math.round(pos?.y ?? 0));
    if (type !== 'text' && type !== 'badge') {
      node.w = w;
      node.h = h;
    }
  } else if (type !== 'text' && type !== 'badge' && type !== 'icon') {
    // Auto-arranged parts get an explicit size too: several part types would otherwise
    // collapse to zero width inside a row.
    node.w = w;
    node.h = h;
  }
  return node;
}

export function insertNode(
  m: ThemeManifest,
  container: Addr,
  node: ThemeNode,
  index?: number
): { manifest: ThemeManifest; addr: Addr } {
  let at = 0;
  const manifest = produce(m, (d) => {
    const c = nodeAt(d, container);
    if (!c) return;
    c.children ??= [];
    at = index == null ? c.children.length : Math.max(0, Math.min(index, c.children.length));
    c.children.splice(at, 0, node);
  });
  return { manifest, addr: childOf(container, at) };
}

export function removeNode(m: ThemeManifest, addr: Addr): ThemeManifest {
  const parent = parentOf(addr);
  if (!parent) return m;
  return produce(m, (d) => {
    nodeAt(d, parent)?.children?.splice(addr.path[addr.path.length - 1], 1);
  });
}

export function duplicateNode(m: ThemeManifest, addr: Addr): { manifest: ThemeManifest; addr: Addr } {
  const parent = parentOf(addr);
  const src = nodeAt(m, addr);
  if (!parent || !src) return { manifest: m, addr };
  const copy = structuredClone(src);
  if (isFree(copy)) {
    copy.x = (copy.x ?? 0) + 16;
    copy.y = (copy.y ?? 0) + 16;
  }
  return insertNode(m, parent, copy, addr.path[addr.path.length - 1] + 1);
}

/** Move a node to another position among its siblings (also its stacking order when free-placed). */
export function reorderNode(m: ThemeManifest, addr: Addr, toIndex: number): { manifest: ThemeManifest; addr: Addr } {
  const parent = parentOf(addr);
  if (!parent) return { manifest: m, addr };
  const from = addr.path[addr.path.length - 1];
  let to = from;
  const manifest = produce(m, (d) => {
    const kids = nodeAt(d, parent)?.children;
    if (!kids) return;
    to = Math.max(0, Math.min(toIndex, kids.length - 1));
    const [item] = kids.splice(from, 1);
    kids.splice(to, 0, item);
  });
  return { manifest, addr: childOf(parent, to) };
}

/**
 * Switch how a container arranges its children.
 * Going to free placement pins every child at the spot it currently occupies (`rects`, measured
 * on the stage relative to the container), so nothing visibly jumps.
 */
export function setArrange(
  m: ThemeManifest,
  addr: Addr,
  mode: Arrange,
  self: Rect | null,
  rects: Array<Rect | null>
): ThemeManifest {
  return produce(m, (d) => {
    const n = nodeAt(d, addr);
    if (!n) return;
    const kids = n.children ?? [];
    if (mode === 'free') {
      if (arrangeOf(n) === 'free') return;
      n.children = kids
        .map((c, i) => ({ c, r: rects[i] }))
        .filter(({ c }) => c.type !== 'spacer')
        .map(({ c, r }) => {
          if (isFree(c) || !r) return c;
          delete c.flex;
          return { ...c, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) };
        });
      if (self) {
        n.w ??= Math.round(self.w);
        n.h ??= Math.round(self.h);
      }
      return;
    }
    const wasFree = arrangeOf(n) === 'free';
    n.type = mode;
    if (wasFree) {
      const axis = mode === 'row' ? 'x' : 'y';
      n.children = [...kids]
        .sort((a, b) => (a[axis] ?? 0) - (b[axis] ?? 0))
        .map((c) => {
          const { x: _x, y: _y, ...rest } = c;
          return rest as ThemeNode;
        });
      n.gap ??= 8;
      n.padding ??= 8;
    }
  });
}
