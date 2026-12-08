import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FolderOpen,
  Package,
  RefreshCw,
  Save,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CanvasPreview } from './components/CanvasPreview';
import { InspectorPanel } from './components/InspectorPanel';
import { TreePanel } from './components/TreePanel';
import { PRESET_THEMES } from './presets';
import {
  addChildAt,
  cloneManifest,
  deleteNodeAt,
  moveNodeAt,
  NodeAddress,
  ThemeManifest,
  ThemeNode,
  updateNodeAt,
} from './types';
import {
  checkStudioUpdate,
  exportThemeZip,
  STUDIO_VERSION,
  UpdateCheckResult,
} from './utils/updater';

interface FsFileHandle {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
}

export const App: React.FC = () => {
  const [manifest, setManifest] = useState<ThemeManifest>(() =>
    cloneManifest(PRESET_THEMES['vision-glass'])
  );
  const [activeState, setActiveState] = useState<string>('compact');
  const [activeColor, setActiveColor] = useState<string>('blue');
  const [selected, setSelected] = useState<NodeAddress | null>({ scope: 'root', path: [] });
  const [zoom, setZoom] = useState<number>(0.85);
  const [fileHandle, setFileHandle] = useState<FsFileHandle | null>(null);
  const [dirty, setDirty] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const applyManifest = useCallback((next: ThemeManifest) => {
    setManifest(next);
    setDirty(true);
  }, []);

  const handleOpenFile = async () => {
    const win = window as unknown as {
      showOpenFilePicker?: (opts: unknown) => Promise<FsFileHandle[]>;
    };
    if (win.showOpenFilePicker) {
      try {
        const [handle] = await win.showOpenFilePicker({
          types: [{ description: 'WristRig Theme JSON', accept: { 'application/json': ['.json'] } }],
        });
        const file = await handle.getFile();
        const parsed = JSON.parse(await file.text()) as ThemeManifest;
        setManifest(parsed);
        setFileHandle(handle);
        setActiveState(parsed.default_state || 'compact');
        setActiveColor(parsed.default_color || Object.keys(parsed.colors || {})[0] || 'blue');
        setSelected({ scope: 'root', path: [] });
        setDirty(false);
        showToast(`Opened ${handle.name} (live save enabled)`);
      } catch {
        // user cancelled
      }
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text()) as ThemeManifest;
        setManifest(parsed);
        setFileHandle(null);
        setActiveState(parsed.default_state || 'compact');
        setActiveColor(parsed.default_color || Object.keys(parsed.colors || {})[0] || 'blue');
        setDirty(false);
        showToast(`Loaded ${file.name}`);
      } catch {
        showToast('Failed to parse theme.json');
      }
    };
    input.click();
  };

  const handleSave = useCallback(async () => {
    const json = JSON.stringify(manifest, null, 2);
    if (fileHandle) {
      try {
        const writable = await fileHandle.createWritable();
        await writable.write(json);
        await writable.close();
        setDirty(false);
        showToast(`Saved ${fileHandle.name} (WristRig hot-reloads automatically)`);
        return;
      } catch {
        showToast('Direct save failed; downloading copy instead');
      }
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'theme.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDirty(false);
    showToast('Downloaded theme.json');
  }, [fileHandle, manifest, showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave]);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    const res = await checkStudioUpdate();
    setUpdateInfo(res);
    setCheckingUpdate(false);
    if (res.status === 'update-available') {
      showToast(`Update available: v${res.latestVersion}`);
    } else if (res.status === 'up-to-date') {
      showToast(`Up to date (v${res.currentVersion})`);
    } else {
      showToast(res.message || 'Update check unavailable');
    }
  };

  const stateKeys = Object.keys(manifest.states || { compact: {}, expanded: {}, settings: {} });
  const colorKeys = Object.keys(manifest.colors || {});

  return (
    <div className="studio-shell">
      <header className="topbar">
        <div className="brand">
          <Sparkles size={18} className="brand-icon" />
          <span className="brand-title">WristRig Theme Studio</span>
          <span className="version-pill">v{STUDIO_VERSION}</span>
          {fileHandle && (
            <span className="file-pill">
              {fileHandle.name}
              {dirty ? ' •' : ''}
            </span>
          )}
        </div>

        <div className="toolbar-group">
          <select
            className="preset-select"
            value=""
            onChange={(e) => {
              const p = PRESET_THEMES[e.target.value];
              if (!p) return;
              const next = cloneManifest(p);
              setManifest(next);
              setFileHandle(null);
              setActiveState(next.default_state || 'compact');
              setActiveColor(next.default_color || Object.keys(next.colors || {})[0] || 'blue');
              setSelected({ scope: 'root', path: [] });
              setDirty(false);
              showToast(`Loaded starter: ${next.name}`);
            }}
          >
            <option value="" disabled>
              New from Preset...
            </option>
            <option value="vision-glass">Vision Glass</option>
            <option value="cyber-dock">Cyber Dock</option>
            <option value="halo-watch">Halo Watch (Round)</option>
          </select>

          <button className="tool-btn" onClick={handleOpenFile}>
            <FolderOpen size={15} /> Open theme.json
          </button>
          <button className="tool-btn primary" onClick={handleSave}>
            <Save size={15} /> Save
          </button>
          <button
            className="tool-btn"
            onClick={async () => {
              await exportThemeZip(manifest);
              showToast(`Exported ${manifest.id}-v${manifest.version}.zip`);
            }}
          >
            <Package size={15} /> Export ZIP
          </button>
          <button className="tool-btn" onClick={handleCheckUpdate} disabled={checkingUpdate}>
            <RefreshCw size={15} className={checkingUpdate ? 'spin' : ''} />
            {updateInfo?.status === 'update-available'
              ? `Update v${updateInfo.latestVersion}`
              : 'Updates'}
          </button>
          {updateInfo?.status === 'update-available' && updateInfo.releaseUrl && (
            <a
              className="tool-btn accent-link"
              href={updateInfo.releaseUrl}
              target="_blank"
              rel="noreferrer"
            >
              <Download size={15} /> Download
            </a>
          )}
        </div>
      </header>

      <div className="workspace">
        <aside className="left-pane">
          <TreePanel
            manifest={manifest}
            activeState={activeState}
            selected={selected}
            onSelect={setSelected}
            onAddChild={(parent, child) => {
              const { manifest: next, newAddr } = addChildAt(manifest, parent, child);
              applyManifest(next);
              setSelected(newAddr);
            }}
            onDelete={(addr) => {
              applyManifest(deleteNodeAt(manifest, addr));
              setSelected({ scope: addr.scope, path: addr.path.slice(0, -1) });
            }}
            onMove={(addr, delta) => {
              const { manifest: next, newAddr } = moveNodeAt(manifest, addr, delta);
              applyManifest(next);
              setSelected(newAddr);
            }}
          />
        </aside>

        <main className="center-pane">
          <div className="canvas-bar">
            <div className="pill-group">
              {stateKeys.map((st) => (
                <button
                  key={st}
                  className={activeState === st ? 'active' : ''}
                  onClick={() => setActiveState(st)}
                >
                  {st}
                </button>
              ))}
            </div>

            {colorKeys.length > 0 && (
              <div className="pill-group">
                {colorKeys.map((c) => (
                  <button
                    key={c}
                    className={activeColor === c ? 'active' : ''}
                    onClick={() => setActiveColor(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            <div className="zoom-controls">
              <button onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}>
                <ZoomOut size={14} />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}>
                <ZoomIn size={14} />
              </button>
            </div>
          </div>

          <div className="canvas-viewport">
            <CanvasPreview
              manifest={manifest}
              activeState={activeState}
              activeColor={activeColor}
              selected={selected}
              zoom={zoom}
              onSelect={setSelected}
              onSwitchState={setActiveState}
            />
          </div>
        </main>

        <aside className="right-pane">
          <InspectorPanel
            manifest={manifest}
            selected={selected}
            onUpdateNode={(addr, updater: (n: ThemeNode) => ThemeNode) => {
              applyManifest(updateNodeAt(manifest, addr, updater));
            }}
            onUpdateManifest={(updater) => {
              applyManifest(updater(cloneManifest(manifest)));
            }}
          />
        </aside>
      </div>

      {toast && <div className="studio-toast">{toast}</div>}
    </div>
  );
};
