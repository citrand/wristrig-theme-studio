import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, FolderOpen, Gauge, Map as MapIcon, Maximize, Package, Pencil, Play, Redo2, RefreshCw, Save, Sparkles, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { partDef } from './catalog';
import { Filmstrip } from './components/Filmstrip';
import { FlowMap } from './components/FlowMap';
import { Properties, PropTab } from './components/Properties';
import { Sidebar } from './components/Sidebar';
import { Stage, StageHandle } from './components/Stage';
import { addImage, Assets, canUseFolders, DirHandle, exportZip, openTheme, saveTheme } from './io';
import { L } from './locales/ja';
import {
  Addr,
  addModal,
  addWindow,
  deleteScreen,
  estimateLoad,
  getScreen,
  nodeAt,
  parseCommand,
  produce,
  renameScreen,
  splitScreen,
  ThemeManifest,
  WRIST,
} from './model';
import { makeTemplate, TEMPLATE_IDS, TemplateId } from './templates';
import { checkStudioUpdate, STUDIO_VERSION } from './utils/updater';

interface History {
  past: ThemeManifest[];
  present: ThemeManifest;
  future: ThemeManifest[];
  /** Consecutive edits with the same key (one drag, typing in one field) collapse into one undo step. */
  key: string | null;
  at: number;
}

const HISTORY_LIMIT = 100;

export const App: React.FC = () => {
  const [hist, setHist] = useState<History>(() => ({ past: [], present: makeTemplate('watch-tablet'), future: [], key: null, at: 0 }));
  const manifest = hist.present;
  const [screen, setScreen] = useState<string>(WRIST);
  const [frames, setFrames] = useState<Record<string, string | null>>({});
  const [selection, setSelection] = useState<Addr | null>(null);
  const [zoom, setZoom] = useState(1);
  const [play, setPlay] = useState(false);
  const [accent, setAccent] = useState<string | null>(null);
  const [tab, setTab] = useState<PropTab>('screen');
  const [mapOpen, setMapOpen] = useState(false);
  const [dropShared, setDropShared] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [assets, setAssets] = useState<Assets>({});
  const [dir, setDir] = useState<DirHandle | null>(null);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ type: string; x: number; y: number } | null>(null);
  const stage = useRef<StageHandle>(null);
  const viewport = useRef<HTMLDivElement>(null);

  const info = getScreen(manifest, screen) ?? getScreen(manifest, WRIST)!;
  const frame = (() => {
    const f = frames[info.id];
    return f && info.frames.includes(f) ? f : info.defaultFrame;
  })();
  const assetUrls = useMemo(() => Object.fromEntries(Object.entries(assets).map(([k, v]) => [k, v.url])), [assets]);
  const load = useMemo(() => estimateLoad(manifest), [manifest]);
  const colorKeys = Object.keys(manifest.colors ?? {});

  const say = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const apply = useCallback((next: ThemeManifest, coalesce?: string) => {
    setHist((h) => {
      const now = Date.now();
      if (coalesce && coalesce === h.key && now - h.at < 1500) return { ...h, present: next, at: now };
      return { past: [...h.past.slice(-HISTORY_LIMIT), h.present], present: next, future: [], key: coalesce ?? null, at: now };
    });
    setDirty(true);
  }, []);

  const undo = useCallback(() => {
    setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], key: null, at: 0 } : h));
    setDirty(true);
  }, []);
  const redo = useCallback(() => {
    setHist((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), key: null, at: 0 } : h));
    setDirty(true);
  }, []);

  const select = useCallback((addr: Addr | null) => {
    setSelection(addr);
    if (addr) setTab('part');
  }, []);

  const goScreen = useCallback((id: string, f?: string | null) => {
    setScreen(id);
    setSelection(null);
    if (f !== undefined) setFrames((cur) => ({ ...cur, [id]: f }));
  }, []);

  const setFrame = useCallback(
    (f: string | null) => {
      setFrames((cur) => ({ ...cur, [info.id]: f }));
      setSelection((s) => (s && s.frame && s.frame !== f ? null : s));
    },
    [info.id]
  );

  const fit = useCallback(() => {
    const vp = viewport.current;
    const s = getScreen(manifest, screen);
    if (!vp || !s) return;
    const size = s.kind === 'modal' ? getScreen(manifest, WRIST)!.canvas : s.canvas;
    const z = Math.min(2, (vp.clientWidth - 128) / size.width, (vp.clientHeight - 128) / size.height);
    setZoom(Math.max(0.25, Math.round(z * 20) / 20));
  }, [manifest, screen]);

  // Re-fit when switching screens (their canvases differ a lot in size), not on every edit.
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => {
    fitRef.current();
  }, [screen]);
  useEffect(() => {
    const onResize = () => fitRef.current();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Drop a selection that no longer points at anything (after undo, delete, switching themes).
  useEffect(() => {
    if (selection && !nodeAt(manifest, selection)) setSelection(null);
  }, [manifest, selection]);

  const loadDocument = (m: ThemeManifest, a: Assets, d: DirHandle | null) => {
    setHist({ past: [], present: m, future: [], key: null, at: 0 });
    setAssets(a);
    setDir(d);
    setScreen(WRIST);
    setFrames({});
    setSelection(null);
    setAccent(null);
    setTab('screen');
    setPlay(false);
    setDirty(false);
  };

  const confirmDiscard = () => !dirty || window.confirm(L.toast.discard);

  const onNew = (id: TemplateId) => {
    setMenuOpen(false);
    if (!confirmDiscard()) return;
    loadDocument(makeTemplate(id), {}, null);
  };

  const onOpen = async () => {
    if (!confirmDiscard()) return;
    try {
      const res = await openTheme();
      if (!res) return;
      loadDocument(res.manifest, res.assets, res.dir);
      say(L.toast.opened(res.name));
    } catch {
      say(L.toast.openFailed);
    }
  };

  const onExport = useCallback(async () => {
    say(L.toast.exported(await exportZip(manifest, assets)));
  }, [assets, manifest, say]);

  const onSave = useCallback(async () => {
    if (!canUseFolders()) return onExport();
    try {
      if (!dir) say(L.toast.pickThemesFolder);
      const target = await saveTheme(manifest, assets, dir);
      if (!target) return;
      setDir(target);
      setDirty(false);
      say(L.toast.saved(target.name));
    } catch {
      say(L.toast.saveFailed);
    }
  }, [assets, dir, manifest, onExport, say]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (ctrl && key === 's') {
        e.preventDefault();
        void onSave();
        return;
      }
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return;
      if (ctrl && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSave, redo, undo]);

  /** Test play: follow a command the way WristRig would, as far as navigation goes. */
  const runCommand = (raw: string) => {
    for (const part of raw.split(';')) {
      const cmd = parseCommand(part);
      const [kind, key] = splitScreen(screen);
      switch (cmd.kind) {
        case 'set_state': {
          const host = kind === 'modal' ? WRIST : screen;
          if (getScreen(manifest, host)?.frames.includes(cmd.arg)) setFrames((cur) => ({ ...cur, [host]: cmd.arg }));
          break;
        }
        case 'open_window':
          if (manifest.windows?.[cmd.arg]) goScreen(`window:${cmd.arg}`);
          break;
        case 'toggle_window':
          if (kind === 'window' && key === cmd.arg) goScreen(WRIST);
          else if (manifest.windows?.[cmd.arg]) goScreen(`window:${cmd.arg}`);
          break;
        case 'close_window':
          if (kind === 'window' && key === cmd.arg) goScreen(WRIST);
          break;
        case 'open_modal':
          if (manifest.modals?.[cmd.arg]) goScreen(`modal:${cmd.arg}`);
          break;
        case 'toggle_modal':
          if (kind === 'modal' && key === cmd.arg) goScreen(WRIST);
          else if (manifest.modals?.[cmd.arg]) goScreen(`modal:${cmd.arg}`);
          break;
        case 'close_modal':
          if (kind === 'modal') goScreen(WRIST);
          break;
        case 'cycle_theme': {
          const cur = accent ?? manifest.default_color ?? colorKeys[0];
          setAccent(colorKeys[(colorKeys.indexOf(cur) + 1) % Math.max(1, colorKeys.length)] ?? null);
          break;
        }
      }
    }
  };

  /** Palette drag: a short press adds the part in place, a drag drops it where the pointer is released. */
  const startPartDrag = (type: string, e: React.PointerEvent) => {
    if (play || e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      moved = true;
      setGhost({ type, x: ev.clientX, y: ev.clientY });
      stage.current?.hoverPart(ev.clientX, ev.clientY);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setGhost(null);
      stage.current?.clearHover();
      if (moved) stage.current?.dropPart(type, ev.clientX, ev.clientY);
      else stage.current?.addPart(type);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const addScreen = (make: (d: ThemeManifest) => string) => {
    let id = '';
    apply(
      produce(manifest, (d) => {
        id = make(d);
      })
    );
    goScreen(id);
    setTab('screen');
  };

  const GhostIcon = ghost ? partDef(ghost.type).icon : null;

  return (
    <div className="studio">
      <header className="topbar">
        <div className="brand">
          <Sparkles size={18} />
          <strong>{L.app.title}</strong>
          <span className="pill">v{STUDIO_VERSION}</span>
          <span className="doc-name">
            {manifest.name || L.app.untitled}
            {dirty && <em>{L.top.unsaved}</em>}
          </span>
        </div>

        <div className="tools">
          <div className="menu-wrap">
            <button className="btn" onClick={() => setMenuOpen((v) => !v)}>
              <FilePlus2 size={15} /> {L.top.newTheme}
            </button>
            {menuOpen && (
              <div className="menu" onMouseLeave={() => setMenuOpen(false)}>
                {TEMPLATE_IDS.map((id) => (
                  <button key={id} onClick={() => onNew(id)}>
                    <strong>{L.templates[id]}</strong>
                    <small>{id === 'blank' ? L.templates.blankHint : id === 'watch-tablet' ? L.templates['watch-tablet-hint'] : L.templates.sampleHint}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="btn" onClick={onOpen}>
            <FolderOpen size={15} /> {L.top.open}
          </button>
          <button className="btn primary" onClick={onSave} title={L.top.saveHint}>
            <Save size={15} /> {L.top.save}
          </button>
          <button className="btn" onClick={onExport}>
            <Package size={15} /> {L.top.exportZip}
          </button>
          <span className="sep" />
          <button className="icon-btn" title={L.top.undo} disabled={!hist.past.length} onClick={undo}>
            <Undo2 size={16} />
          </button>
          <button className="icon-btn" title={L.top.redo} disabled={!hist.future.length} onClick={redo}>
            <Redo2 size={16} />
          </button>
          <span className="sep" />
          <div className="f-seg mode">
            <button className={!play ? 'on' : ''} onClick={() => setPlay(false)}>
              <Pencil size={14} /> {L.top.edit}
            </button>
            <button
              className={play ? 'on' : ''}
              title={L.top.playHint}
              onClick={() => {
                setPlay(true);
                setSelection(null);
              }}
            >
              <Play size={14} /> {L.top.play}
            </button>
          </div>
          <button className="btn" onClick={() => setMapOpen(true)}>
            <MapIcon size={15} /> {L.top.map}
          </button>
        </div>

        <div className="status">
          <span
            className={`load ${load.level}`}
            title={`${L.load.title}\n${L.load.pixels}: ${load.megapixels.toFixed(2)} MP\n${L.load.parts}: ${load.parts}\n${L.load.live}: ${load.live}\n${L.load.note}`}
          >
            <Gauge size={14} /> {L.load[load.level]}
          </span>
          <button
            className="icon-btn"
            title={L.top.updates}
            onClick={async () => {
              const res = await checkStudioUpdate();
              say(res.status === 'update-available' ? L.toast.updateAvailable(res.latestVersion ?? '') : res.status === 'up-to-date' ? L.toast.upToDate(res.currentVersion) : (res.message ?? ''));
            }}
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="left">
          <Sidebar
            manifest={manifest}
            screen={info.id}
            accent={accent}
            assets={assetUrls}
            onScreen={(id) => {
              goScreen(id);
              setTab('screen');
            }}
            onAddWindow={() => addScreen((d) => addWindow(d, 'window'))}
            onAddModal={() => addScreen((d) => addModal(d, 'popup'))}
            onPartPointerDown={startPartDrag}
          />
        </aside>

        <main className="center">
          <div className="stage-bar">
            <span className="crumb">
              {info.kind === 'wrist' ? L.screens.wrist : `${L.screens[info.kind]}「${info.key}」`}
              {frame && info.hasSwitch && <b>{frame}</b>}
              <small>{L.stage.canvasSize(info.canvas.width, info.canvas.height)}</small>
            </span>
            {play && <span className="play-banner">{L.stage.playBanner}</span>}
            {!play && info.hasSwitch && frame && (
              <span className="f-seg layer" title={L.stage.layerHint}>
                <button className={!dropShared ? 'on' : ''} onClick={() => setDropShared(false)}>
                  {L.stage.layerFrame(frame)}
                </button>
                <button className={dropShared ? 'on' : ''} onClick={() => setDropShared(true)}>
                  {L.stage.layerShared}
                </button>
              </span>
            )}
            <span className="grow" />
            {colorKeys.length > 1 && (
              <span className="accents" title={L.top.accent}>
                {colorKeys.map((k) => (
                  <button
                    key={k}
                    className={(accent ?? manifest.default_color ?? colorKeys[0]) === k ? 'on' : ''}
                    style={{ background: manifest.colors![k].accent.slice(0, 7) }}
                    title={manifest.colors![k].label ?? k}
                    onClick={() => setAccent(k)}
                  />
                ))}
              </span>
            )}
            <span className="zoom" title={L.top.zoom}>
              <button className="icon-btn" onClick={() => setZoom((z) => Math.max(0.25, Math.round((z - 0.1) * 10) / 10))}>
                <ZoomOut size={15} />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button className="icon-btn" onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.1) * 10) / 10))}>
                <ZoomIn size={15} />
              </button>
              <button className="icon-btn" title={L.top.fit} onClick={fit}>
                <Maximize size={15} />
              </button>
            </span>
          </div>
          <div className="viewport" ref={viewport}>
            <Stage
              ref={stage}
              manifest={manifest}
              screen={info.id}
              frame={frame}
              selection={selection}
              zoom={zoom}
              play={play}
              dropShared={dropShared && info.hasSwitch}
              accent={accent}
              assets={assetUrls}
              onSelect={select}
              onChange={apply}
              onCommand={runCommand}
              onToast={say}
            />
          </div>
          <Filmstrip manifest={manifest} screen={info.id} frame={frame} accent={accent} assets={assetUrls} onFrame={setFrame}
            onChange={(next) => {
              // Frame operations can shift part positions in the tree, so a held selection may go stale.
              apply(next);
              setSelection(null);
            }}
          />
        </main>

        <aside className="right">
          <Properties
            manifest={manifest}
            screen={info.id}
            selection={selection}
            accent={accent}
            tab={tab}
            assets={assetUrls}
            onTab={setTab}
            onChange={apply}
            onSelect={select}
            onPickImage={(file) => {
              const res = addImage(assets, file);
              setAssets(res.assets);
              return res.path;
            }}
            onRenameScreen={(name) => {
              let id = info.id;
              const next = produce(manifest, (d) => {
                id = renameScreen(d, info.id, name);
              });
              if (id === info.id) return;
              apply(next);
              goScreen(id);
            }}
            onDeleteScreen={() => {
              apply(produce(manifest, (d) => deleteScreen(d, info.id)));
              goScreen(WRIST);
            }}
            measure={(addr) => stage.current?.measure(addr) ?? null}
          />
        </aside>
      </div>

      {mapOpen && (
        <FlowMap
          manifest={manifest}
          accent={accent}
          assets={assetUrls}
          onClose={() => setMapOpen(false)}
          onOpen={(id, f) => {
            goScreen(id, f);
            setMapOpen(false);
          }}
          onPick={(addr) => {
            goScreen(addr.screen, addr.frame ?? undefined);
            setPlay(false);
            select(addr);
            setMapOpen(false);
          }}
        />
      )}
      {ghost && GhostIcon && (
        <div className="ghost" style={{ left: ghost.x, top: ghost.y }}>
          <GhostIcon size={16} /> {L.parts[ghost.type]}
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
};
