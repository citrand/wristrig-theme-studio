/** Right-hand panel: settings for the selected part, the current screen, or the whole theme. */
import React from 'react';
import { ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, Copy, CornerLeftUp, Plus, Trash2 } from 'lucide-react';
import { CONTAINER_LOOK, Field, FLOW_FIELDS, partDef } from '../catalog';
import { L } from '../locales/ja';
import {
  Addr,
  addrKey,
  arrangeOf,
  Arrange,
  CANVAS_LIMIT,
  childOf,
  getScreen,
  isContainer,
  isFree,
  nodeAt,
  parentOf,
  produce,
  sanitizeId,
  splitScreen,
  SwipeConfig,
  ThemeManifest,
  ThemeNode,
  uniqueName,
  WRIST,
} from '../model';
import { duplicateNode, patchNode, Rect, removeNode, reorderNode, setArrange } from '../ops';
import {
  ActionField,
  AppField,
  ColorField,
  DataField,
  FrameField,
  Group,
  HexField,
  IconField,
  ImageField,
  Num,
  Row,
  Segmented,
  StringsField,
  TabsField,
  TextField,
  Toggle,
} from './fields';

export type PropTab = 'part' | 'screen' | 'theme';

interface Props {
  manifest: ThemeManifest;
  screen: string;
  selection: Addr | null;
  accent: string | null;
  tab: PropTab;
  assets: Record<string, string>;
  onTab: (t: PropTab) => void;
  onChange: (next: ThemeManifest, coalesce?: string) => void;
  onSelect: (addr: Addr | null) => void;
  onPickImage: (file: File) => string;
  onRenameScreen: (name: string) => void;
  onDeleteScreen: () => void;
  measure: (addr: Addr) => Rect | null;
}

const STYLE_COLORS = ['bg_color', 'surface_color', 'border_color', 'button_bg', 'button_hover_bg', 'text_color', 'muted_color', 'success_color', 'danger_color'];
const STYLE_DEFAULTS: Record<string, string> = {
  bg_color: '#090e18dc',
  surface_color: '#0f172ad4',
  border_color: '#ffffff33',
  button_bg: '#0f172ab9',
  button_hover_bg: '#22d3ee30',
  text_color: '#ecfeff',
  muted_color: '#94a3b8',
  success_color: '#34d399',
  danger_color: '#f87171',
};

const opts = (key: string, values: string[]): Array<[string, string]> => values.map((v) => [v, L.options[key]?.[v] ?? v]);

export const Properties: React.FC<Props> = (props) => {
  const { tab, onTab, selection, manifest } = props;
  const node = nodeAt(manifest, selection);
  return (
    <div className="props">
      <div className="tabs">
        {(['part', 'screen', 'theme'] as PropTab[]).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => onTab(t)}>
            {t === 'part' ? L.props.tabPart : t === 'screen' ? L.props.tabScreen : L.props.tabTheme}
          </button>
        ))}
      </div>
      <div className="props-body">
        {tab === 'part' && (node && selection ? <PartPanel {...props} node={node} addr={selection} /> : <p className="empty">{L.props.nothing}</p>)}
        {tab === 'screen' && <ScreenPanel {...props} />}
        {tab === 'theme' && <ThemePanel {...props} />}
      </div>
    </div>
  );
};

/* ---------- selected part ---------- */

const PartPanel: React.FC<Props & { node: ThemeNode; addr: Addr }> = ({ manifest, node, addr, screen, accent, assets, onChange, onSelect, onPickImage, measure }) => {
  const def = partDef(node.type);
  const Icon = def.icon;
  const parent = parentOf(addr);
  const pNode = nodeAt(manifest, parent);
  const container = isContainer(node);
  const free = isFree(node);
  const movable = addr.path.length > 0;
  const frameScreen = splitScreen(screen)[0] === 'modal' ? WRIST : screen;
  const frames = getScreen(manifest, frameScreen)?.frames ?? [];
  const set = (key: string, value: unknown) => onChange(patchNode(manifest, addr, { [key]: value }), `prop:${addrKey(addr)}:${key}`);
  const index = addr.path[addr.path.length - 1] ?? 0;
  const count = pNode?.children?.length ?? 1;
  const move = (to: number) => {
    const res = reorderNode(manifest, addr, to);
    onChange(res.manifest);
    onSelect(res.addr);
  };

  const field = (f: Field): React.ReactNode => {
    const label = L.fields[f.key] ?? f.key;
    const v = node[f.key];
    switch (f.kind) {
      case 'text':
        return (
          <Row key={f.key} label={label}>
            <TextField value={v ?? ''} inserts={f.inserts} onChange={(x) => set(f.key, x)} />
          </Row>
        );
      case 'number':
        return (
          <Row key={f.key} label={label}>
            <Num value={v ?? f.def} min={f.min} max={f.max} step={f.step} placeholder={f.optional ? L.props.auto : undefined} onChange={(x) => set(f.key, x ?? (f.optional ? undefined : f.def))} />
          </Row>
        );
      case 'select':
        return (
          <Row key={f.key} label={label}>
            <select value={v ?? f.def} onChange={(e) => set(f.key, e.target.value)}>
              {opts(f.labels ?? f.key, f.options).map(([val, text]) => (
                <option key={val} value={val}>
                  {text}
                </option>
              ))}
            </select>
          </Row>
        );
      case 'toggle':
        return (
          <Row key={f.key} label={label}>
            <Toggle value={!!v} onChange={(x) => set(f.key, x)} />
          </Row>
        );
      case 'color':
        return (
          <Row key={f.key} label={label}>
            <ColorField
              value={v ?? (f.key === 'card' ? undefined : f.def)}
              manifest={manifest}
              accent={accent}
              allowNone={f.none}
              // "No background" removes the card entirely; other colours keep an explicit `none`.
              onChange={(x) => set(f.key, f.key === 'card' && x === 'none' ? undefined : x)}
            />
          </Row>
        );
      case 'data':
        return (
          <Row key={f.key} label={label}>
            <DataField value={v ?? ''} data={f.data} onChange={(x) => set(f.key, f.data === 'flag' && !x ? undefined : x)} />
          </Row>
        );
      case 'action':
        return (
          <Row key={f.key} label={label}>
            <ActionField value={v ?? ''} manifest={manifest} screen={screen} onChange={(x) => set(f.key, x)} />
          </Row>
        );
      case 'frame':
        return (
          <Row key={f.key} label={label}>
            <FrameField value={v ?? ''} frames={frames} onChange={(x) => set(f.key, x)} />
          </Row>
        );
      case 'app':
        return (
          <Row key={f.key} label={label}>
            <AppField value={v ?? ''} onChange={(x) => set(f.key, x)} />
          </Row>
        );
      case 'icon':
        return (
          <Row key={f.key} label={label}>
            <IconField value={v ?? ''} onChange={(x) => set(f.key, x)} />
          </Row>
        );
      case 'image':
        return (
          <Row key={f.key} label={label}>
            <ImageField value={v ?? ''} assets={assets} onPick={onPickImage} onChange={(x) => set(f.key, x)} />
          </Row>
        );
      case 'tabs':
        return (
          <Row key={f.key} label={label}>
            <TabsField value={Array.isArray(v) ? v : []} frames={frames} onChange={(x) => set(f.key, x)} />
          </Row>
        );
      case 'strings':
        return (
          <Row key={f.key} label={label}>
            <StringsField value={Array.isArray(v) ? v : []} onChange={(x) => set(f.key, x)} />
          </Row>
        );
    }
  };

  const arrange = container ? arrangeOf(node) : null;
  const changeArrange = (mode: string) => {
    const rects = (node.children ?? []).map((_, i) => {
      const self = measure(addr);
      const r = measure(childOf(addr, i));
      return self && r ? { x: r.x - self.x, y: r.y - self.y, w: r.w, h: r.h } : null;
    });
    onChange(setArrange(manifest, addr, mode as Arrange, measure(addr), rects));
  };
  const size = (key: 'w' | 'h') => (
    <Row label={L.props[key]}>
      <Num value={node[key]} min={1} max={4000} placeholder={L.props.auto} onChange={(x) => set(key, x)} />
    </Row>
  );

  return (
    <>
      <header className="part-head">
        <Icon size={18} />
        <div>
          <strong>{L.parts[node.type] ?? node.type}</strong>
          <span>{addr.frame ? L.stage.onlyFrame(addr.frame) : L.stage.shared}</span>
        </div>
        {parent && (
          <button className="icon-btn" title={L.props.selectParent} onClick={() => onSelect(parent)}>
            <CornerLeftUp size={16} />
          </button>
        )}
      </header>

      {movable && (
        <Group title={L.props.place}>
          {free ? (
            <div className="f-grid2">
              <Row label={L.props.x}>
                <Num value={node.x ?? 0} onChange={(x) => set('x', x ?? 0)} />
              </Row>
              <Row label={L.props.y}>
                <Num value={node.y ?? 0} onChange={(x) => set('y', x ?? 0)} />
              </Row>
              {size('w')}
              {size('h')}
            </div>
          ) : (
            <>
              <p className="f-hint">{L.props.inFlow}</p>
              <div className="f-grid2">
                {size('w')}
                {size('h')}
              </div>
              <Row label={L.props.fill}>
                <Toggle value={node.flex != null} onChange={(x) => set('flex', x ? 1 : undefined)} />
              </Row>
            </>
          )}
          <Row label={free ? L.props.order : L.props.orderFlow}>
            <div className="f-order">
              <button className="icon-btn" title={L.props.toBack} disabled={index === 0} onClick={() => move(0)}>
                <ArrowDownToLine size={15} />
              </button>
              <button className="icon-btn" title={L.props.backward} disabled={index === 0} onClick={() => move(index - 1)}>
                <ChevronDown size={15} />
              </button>
              <button className="icon-btn" title={L.props.forward} disabled={index >= count - 1} onClick={() => move(index + 1)}>
                <ChevronUp size={15} />
              </button>
              <button className="icon-btn" title={L.props.toFront} disabled={index >= count - 1} onClick={() => move(count - 1)}>
                <ArrowUpToLine size={15} />
              </button>
            </div>
          </Row>
        </Group>
      )}

      {container && arrange && (
        <Group title={L.props.arrange}>
          <Segmented
            value={arrange}
            options={[
              ['free', L.props.arrangeFree],
              ['row', L.props.arrangeRow],
              ['col', L.props.arrangeCol],
            ]}
            onChange={changeArrange}
          />
          {arrange !== 'free' && FLOW_FIELDS.map(field)}
          {!movable && (
            <div className="f-grid2">
              {size('w')}
              {size('h')}
            </div>
          )}
        </Group>
      )}

      {def.content.length > 0 && <Group title={L.props.content}>{def.content.map(field)}</Group>}
      {(container ? CONTAINER_LOOK : def.look).length > 0 && <Group title={L.props.look}>{(container ? CONTAINER_LOOK : def.look).map(field)}</Group>}
      {def.action.length > 0 && <Group title={L.props.action}>{def.action.map(field)}</Group>}

      <details className="f-details">
        <summary>{L.props.advanced}</summary>
        {def.advanced.map(field)}
        <Row label={L.props.visibleIf} hint={L.props.visibleIfHint}>
          <input type="text" value={node.visible_if ?? ''} onChange={(e) => set('visible_if', e.target.value || undefined)} />
        </Row>
        <p className="f-hint">{L.props.visibleIfHint}</p>
      </details>

      {movable && (
        <div className="part-actions">
          <button
            className="btn"
            onClick={() => {
              const res = duplicateNode(manifest, addr);
              onChange(res.manifest);
              onSelect(res.addr);
            }}
          >
            <Copy size={14} /> {L.props.duplicate}
          </button>
          <button
            className="btn danger"
            onClick={() => {
              onChange(removeNode(manifest, addr));
              onSelect(parent);
            }}
          >
            <Trash2 size={14} /> {L.props.delete}
          </button>
        </div>
      )}
    </>
  );
};

/* ---------- current screen ---------- */

const ScreenPanel: React.FC<Props> = ({ manifest, screen, onChange, onRenameScreen, onDeleteScreen }) => {
  const info = getScreen(manifest, screen);
  if (!info) return null;
  const [kind, key] = splitScreen(screen);
  const host: Record<string, any> | null = kind === 'wrist' ? manifest : kind === 'window' ? manifest.windows![key] : null; // eslint-disable-line @typescript-eslint/no-explicit-any
  const edit = (fn: (h: Record<string, any>, d: ThemeManifest) => void, coalesce?: string) => // eslint-disable-line @typescript-eslint/no-explicit-any
    onChange(
      produce(manifest, (d) => fn(kind === 'wrist' ? d : d.windows![key], d)),
      coalesce
    );
  const setCanvas = (dim: 'width' | 'height', v: number | undefined) => {
    if (v == null) return;
    edit((h) => {
      const old = h.canvas?.[dim];
      h.canvas = { transparent: true, width: info.canvas.width, height: info.canvas.height, ...h.canvas, [dim]: v };
      // Keep a screen-filling root in step with the canvas.
      const prop = dim === 'width' ? 'w' : 'h';
      if (h.root[prop] === old) h.root[prop] = v;
    }, `canvas:${dim}`);
  };
  const swipe: SwipeConfig = host?.swipe ?? {};
  const setSwipe = (patch: Partial<SwipeConfig>) =>
    edit((h) => {
      h.swipe = { ...h.swipe, ...patch };
      for (const k of Object.keys(h.swipe)) if (h.swipe[k] === undefined || h.swipe[k] === '') delete h.swipe[k];
    });

  return (
    <>
      {kind !== 'wrist' && (
        <Group title={L.screens[kind]}>
          <Row label={L.props.screenName}>
            <input key={key} type="text" defaultValue={key} onBlur={(e) => onRenameScreen(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
          </Row>
        </Group>
      )}
      {host && (
        <Group title={L.props.canvas} hint={L.props.canvasHint}>
          <div className="f-grid2">
            <Row label={L.props.w}>
              <Num value={info.canvas.width} min={128} max={CANVAS_LIMIT.width} onChange={(v) => setCanvas('width', v)} />
            </Row>
            <Row label={L.props.h}>
              <Num value={info.canvas.height} min={128} max={CANVAS_LIMIT.height} onChange={(v) => setCanvas('height', v)} />
            </Row>
          </div>
        </Group>
      )}
      {kind === 'window' && host && (
        <Group title={L.props.physical}>
          <Row label={L.props.widthMeters}>
            <Num value={host.width_meters ?? 0.42} min={0.2} max={1.8} step={0.02} onChange={(v) => edit((h) => (h.width_meters = v ?? 0.42), 'wm')} />
          </Row>
          <Row label={L.props.distance}>
            <Num value={host.distance_meters ?? 0.65} min={0.2} max={3} step={0.05} onChange={(v) => edit((h) => (h.distance_meters = v ?? 0.65), 'dm')} />
          </Row>
          <Row label={L.props.curvature}>
            <Num value={host.curvature ?? 0.06} min={0} max={0.5} step={0.01} onChange={(v) => edit((h) => (h.curvature = v ?? 0), 'cv')} />
          </Row>
        </Group>
      )}
      {host && (
        <Group title={L.props.swipe}>
          {info.frames.length > 1 && (
            <Row label={L.props.swipeOrder}>
              <div className="f-checks">
                {info.frames.map((f) => (
                  <label key={f}>
                    <input
                      type="checkbox"
                      checked={(swipe.order ?? []).includes(f)}
                      onChange={(e) => {
                        const cur = swipe.order ?? [];
                        // Keep the swipe order in frame order rather than click order.
                        const next = info.frames.filter((x) => (x === f ? e.target.checked : cur.includes(x)));
                        setSwipe({ order: next.length ? next : undefined });
                      }}
                    />
                    {f}
                  </label>
                ))}
              </div>
            </Row>
          )}
          <Row label={L.props.swipeUp}>
            <ActionField value={swipe.up ?? ''} manifest={manifest} screen={screen} onChange={(v) => setSwipe({ up: v })} />
          </Row>
          <Row label={L.props.swipeDown}>
            <ActionField value={swipe.down ?? ''} manifest={manifest} screen={screen} onChange={(v) => setSwipe({ down: v })} />
          </Row>
          <Row label={L.props.swipeWrap}>
            <Toggle value={swipe.wrap ?? true} onChange={(v) => setSwipe({ wrap: v })} />
          </Row>
        </Group>
      )}
      {kind !== 'wrist' && (
        <div className="part-actions">
          <button className="btn danger" onClick={() => window.confirm(L.screens.confirmDelete) && onDeleteScreen()}>
            <Trash2 size={14} /> {L.screens.delete}
          </button>
        </div>
      )}
    </>
  );
};

/* ---------- whole theme ---------- */

const ThemePanel: React.FC<Props> = ({ manifest, onChange }) => {
  const edit = (fn: (d: ThemeManifest) => void, coalesce?: string) => onChange(produce(manifest, fn), coalesce);
  const text = (key: string, label: string) => (
    <Row label={label}>
      <input type="text" value={manifest[key] ?? ''} onChange={(e) => edit((d) => (d[key] = e.target.value), `theme:${key}`)} />
    </Row>
  );
  const style = manifest.style ?? {};
  const anim = manifest.animation ?? {};
  const setStyle = (key: string, v: unknown) => edit((d) => ((d.style ??= {})[key] = v), `style:${key}`);
  const setAnim = (key: string, v: unknown) => edit((d) => ((d.animation ??= {})[key] = v), `anim:${key}`);
  const colors = manifest.colors ?? {};
  const select = (key: string, values: string[], cur: string, on: (v: string) => void) => (
    <Row label={L.fields[key]}>
      <select value={cur} onChange={(e) => on(e.target.value)}>
        {opts(key, values).map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </Row>
  );

  return (
    <>
      <Group title={L.props.themeInfo}>
        {text('name', L.props.themeName)}
        <Row label={L.props.themeId}>
          <input type="text" value={manifest.id} onChange={(e) => edit((d) => (d.id = sanitizeId(e.target.value)), 'theme:id')} />
        </Row>
        {text('author', L.props.author)}
        {text('description', L.props.description)}
        {text('version', L.props.version)}
      </Group>

      <Group title={L.props.accents} hint={L.props.accentsHint}>
        {Object.entries(colors).map(([k, c]) => (
          <div key={k} className="f-accent">
            <input type="radio" name="default-accent" checked={(manifest.default_color ?? Object.keys(colors)[0]) === k} onChange={() => edit((d) => (d.default_color = k))} />
            <input type="color" value={c.accent.slice(0, 7)} onChange={(e) => edit((d) => (d.colors![k].accent = e.target.value), `accent:${k}`)} />
            <input type="text" value={c.label ?? k} onChange={(e) => edit((d) => (d.colors![k].label = e.target.value), `accent-label:${k}`)} />
            <button
              className="icon-btn"
              disabled={Object.keys(colors).length <= 1}
              onClick={() =>
                edit((d) => {
                  delete d.colors![k];
                  if (d.default_color === k) d.default_color = Object.keys(d.colors!)[0];
                })
              }
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <button
          className="btn"
          onClick={() =>
            edit((d) => {
              d.colors ??= {};
              const k = uniqueName('color', Object.keys(d.colors));
              d.colors[k] = { label: k, accent: '#f472b6' };
              d.default_color ??= k;
            })
          }
        >
          <Plus size={14} /> {L.props.addAccent}
        </button>
      </Group>

      <Group title={L.props.palette}>
        {STYLE_COLORS.map((k) => (
          <Row key={k} label={L.fields[k]}>
            <HexField value={style[k] ?? STYLE_DEFAULTS[k]} onChange={(v) => setStyle(k, v)} />
          </Row>
        ))}
      </Group>

      <Group title={L.props.shape}>
        <Row label={L.fields.corner_radius}>
          <Num value={style.corner_radius ?? 16} min={0} max={80} onChange={(v) => setStyle('corner_radius', v ?? 16)} />
        </Row>
        <Row label={L.fields.button_radius}>
          <Num value={style.button_radius ?? 12} min={0} max={60} onChange={(v) => setStyle('button_radius', v ?? 12)} />
        </Row>
        <Row label={L.fields.glass_sheen}>
          <Toggle value={!!style.glass_sheen} onChange={(v) => setStyle('glass_sheen', v)} />
        </Row>
        {select('toggle_style', ['pill', 'badge'], style.toggle_style ?? 'badge', (v) => setStyle('toggle_style', v))}
        {select('icon_style', ['none', 'soft', 'squircle', 'circle'], manifest.icon_style ?? 'none', (v) => edit((d) => (d.icon_style = v)))}
      </Group>

      <Group title={L.props.motion} hint={L.props.motionHint}>
        {select('swipe_transition', ['none', 'fade', 'slide', 'slide_fade'], anim.swipe_transition ?? 'fade', (v) => setAnim('swipe_transition', v))}
        <Row label={`${L.fields.transition_ms} (ms)`}>
          <Num value={anim.transition_ms ?? 180} min={0} max={600} step={10} onChange={(v) => setAnim('transition_ms', v ?? 180)} />
        </Row>
        {select('window_open', ['none', 'fade', 'scale_fade', 'slide_up'], anim.window_open ?? 'fade', (v) => setAnim('window_open', v))}
        <Row label={`${L.fields.window_open_ms} (ms)`}>
          <Num value={anim.window_open_ms ?? 200} min={0} max={600} step={10} onChange={(v) => setAnim('window_open_ms', v ?? 200)} />
        </Row>
        <Row label={`${L.fields.hover_ms} (ms)`}>
          <Num value={anim.hover_ms ?? 110} min={0} max={400} step={10} onChange={(v) => setAnim('hover_ms', v ?? 110)} />
        </Row>
      </Group>
    </>
  );
};
