import React, { useEffect, useState } from 'react';
import { getNodeAt, NodeAddress, ThemeManifest, ThemeNode } from '../types';

interface Props {
  manifest: ThemeManifest;
  selected: NodeAddress | null;
  onUpdateNode: (addr: NodeAddress, updater: (n: ThemeNode) => ThemeNode) => void;
  onUpdateManifest: (updater: (m: ThemeManifest) => ThemeManifest) => void;
}

type InspectorTab = 'node' | 'style' | 'package' | 'json';

function hexToParts(val?: string): { rgb: string; alpha: number } {
  if (!val || !val.startsWith('#')) return { rgb: '#1e293b', alpha: 100 };
  const raw = val.slice(1);
  if (raw.length === 6) return { rgb: `#${raw}`, alpha: 100 };
  if (raw.length === 8) {
    return {
      rgb: `#${raw.slice(0, 6)}`,
      alpha: Math.round((parseInt(raw.slice(6, 8), 16) / 255) * 100),
    };
  }
  return { rgb: '#1e293b', alpha: 100 };
}

function partsToHex(rgb: string, alphaPct: number): string {
  const a = Math.round((Math.max(0, Math.min(100, alphaPct)) / 100) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${rgb}${a}`;
}

export const InspectorPanel: React.FC<Props> = ({
  manifest,
  selected,
  onUpdateNode,
  onUpdateManifest,
}) => {
  const [tab, setTab] = useState<InspectorTab>('node');
  const [rawJson, setRawJson] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const node = getNodeAt(manifest, selected);

  useEffect(() => {
    if (tab === 'json') {
      setRawJson(JSON.stringify(manifest, null, 2));
      setJsonError(null);
    }
  }, [tab, manifest]);

  const setNumField = (field: keyof ThemeNode, raw: string) => {
    if (!selected) return;
    const v = raw.trim() === '' ? undefined : Number(raw);
    onUpdateNode(selected, (n) => {
      const next = { ...n };
      if (v === undefined || Number.isNaN(v)) delete next[field];
      else next[field] = v;
      return next;
    });
  };

  const setStrField = (field: keyof ThemeNode, raw: string) => {
    if (!selected) return;
    onUpdateNode(selected, (n) => {
      const next = { ...n };
      if (raw === '') delete next[field];
      else next[field] = raw;
      return next;
    });
  };

  const renderColorRow = (label: string, key: keyof ThemeManifest['style']) => {
    const val = (manifest.style?.[key] as string | undefined) || '#1e293bff';
    const { rgb, alpha } = hexToParts(val);
    return (
      <div className="field-row" key={key}>
        <label>{label}</label>
        <div className="color-inputs">
          <input
            type="color"
            value={rgb}
            onChange={(e) => {
              const nextHex = partsToHex(e.target.value, alpha);
              onUpdateManifest((m) => ({ ...m, style: { ...m.style, [key]: nextHex } }));
            }}
          />
          <input
            type="range"
            min={0}
            max={100}
            value={alpha}
            title={`Opacity ${alpha}%`}
            onChange={(e) => {
              const nextHex = partsToHex(rgb, Number(e.target.value));
              onUpdateManifest((m) => ({ ...m, style: { ...m.style, [key]: nextHex } }));
            }}
          />
          <span className="mono-small">{alpha}%</span>
        </div>
      </div>
    );
  };

  return (
    <div className="inspector">
      <div className="tab-strip">
        {(['node', 'style', 'package', 'json'] as InspectorTab[]).map((t) => (
          <button
            key={t}
            className={tab === t ? 'active' : ''}
            onClick={() => setTab(t)}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="inspector-body">
        {tab === 'node' && (
          <>
            {!node || !selected ? (
              <div className="empty-hint">Click any element in the canvas or tree to edit it.</div>
            ) : (
              <div className="form-grid">
                <div className="field-row">
                  <label>Type</label>
                  <span className="badge-pill">{node.type}</span>
                </div>
                {(node.type === 'text' || node.type === 'button' || node.type === 'widget_grid' || node.type === 'list') && (
                  <div className="field-row">
                    <label>{node.type === 'button' ? 'Label' : node.type === 'text' ? 'Text' : 'Title'}</label>
                    <input
                      value={
                        node.type === 'button'
                          ? node.label || ''
                          : node.type === 'text'
                            ? node.text || ''
                            : node.title || ''
                      }
                      onChange={(e) =>
                        setStrField(
                          node.type === 'button' ? 'label' : node.type === 'text' ? 'text' : 'title',
                          e.target.value
                        )
                      }
                    />
                  </div>
                )}
                <div className="field-pair">
                  <div>
                    <label>Width</label>
                    <input type="number" value={node.w ?? ''} placeholder="auto" onChange={(e) => setNumField('w', e.target.value)} />
                  </div>
                  <div>
                    <label>Height</label>
                    <input type="number" value={node.h ?? ''} placeholder="auto" onChange={(e) => setNumField('h', e.target.value)} />
                  </div>
                </div>
                <div className="field-pair">
                  <div>
                    <label>Flex</label>
                    <input type="number" value={node.flex ?? ''} placeholder="none" onChange={(e) => setNumField('flex', e.target.value)} />
                  </div>
                  <div>
                    <label>Radius</label>
                    <input type="number" value={node.radius ?? ''} placeholder="default" onChange={(e) => setNumField('radius', e.target.value)} />
                  </div>
                </div>
                <div className="field-pair">
                  <div>
                    <label>Padding</label>
                    <input type="number" value={node.padding ?? ''} placeholder="0" onChange={(e) => setNumField('padding', e.target.value)} />
                  </div>
                  <div>
                    <label>Gap</label>
                    <input type="number" value={node.gap ?? ''} placeholder="0" onChange={(e) => setNumField('gap', e.target.value)} />
                  </div>
                </div>
                {(node.type === 'row' || node.type === 'col' || node.type === 'column') && (
                  <div className="field-pair">
                    <div>
                      <label>Card</label>
                      <select value={node.card || 'none'} onChange={(e) => setStrField('card', e.target.value === 'none' ? '' : e.target.value)}>
                        <option value="none">None</option>
                        <option value="bg">Background</option>
                        <option value="surface">Surface</option>
                      </select>
                    </div>
                    <div>
                      <label>Chamfer</label>
                      <input type="number" value={node.chamfer ?? ''} placeholder="0" onChange={(e) => setNumField('chamfer', e.target.value)} />
                    </div>
                  </div>
                )}
                {node.type === 'settings_panel' && (
                  <>
                    <div className="field-pair">
                      <div>
                        <label>Tab Pos</label>
                        <select value={node.tab_position || 'top'} onChange={(e) => setStrField('tab_position', e.target.value)}>
                          <option value="top">Top</option>
                          <option value="left">Left</option>
                          <option value="bottom">Bottom</option>
                        </select>
                      </div>
                      <div>
                        <label>Layout</label>
                        <select value={node.layout || 'list'} onChange={(e) => setStrField('layout', e.target.value)}>
                          <option value="list">List (1 Col)</option>
                          <option value="grid">Grid (2 Col)</option>
                        </select>
                      </div>
                    </div>
                    <div className="field-row">
                      <label>Tab Style</label>
                      <select value={node.tab_style || 'pill'} onChange={(e) => setStrField('tab_style', e.target.value)}>
                        <option value="pill">Pill</option>
                        <option value="rect">Rect</option>
                        <option value="underline">Underline</option>
                      </select>
                    </div>
                  </>
                )}
                {node.type === 'favorites_bar' && (
                  <div className="field-pair">
                    <div>
                      <label>Max Items</label>
                      <input type="number" value={node.max_items ?? 5} onChange={(e) => setNumField('max_items', e.target.value)} />
                    </div>
                    <div>
                      <label>Shape</label>
                      <select value={node.shape || 'pill'} onChange={(e) => setStrField('shape', e.target.value)}>
                        <option value="pill">Pill</option>
                        <option value="circle">Circle</option>
                        <option value="rect">Rect</option>
                      </select>
                    </div>
                  </div>
                )}
                {node.type === 'widget_grid' && (
                  <div className="field-pair">
                    <div>
                      <label>Columns</label>
                      <input type="number" value={node.columns ?? 3} onChange={(e) => setNumField('columns', e.target.value)} />
                    </div>
                    <div>
                      <label>Rows / Page</label>
                      <input type="number" value={node.rows ?? 2} onChange={(e) => setNumField('rows', e.target.value)} />
                    </div>
                  </div>
                )}
                {node.type === 'ring' && (
                  <>
                    <div className="field-pair">
                      <div>
                        <label>Thickness</label>
                        <input type="number" value={node.thickness ?? 6} onChange={(e) => setNumField('thickness', e.target.value)} />
                      </div>
                      <div>
                        <label>Label</label>
                        <input value={node.label || ''} onChange={(e) => setStrField('label', e.target.value)} />
                      </div>
                    </div>
                    <div className="field-row">
                      <label>Value Key</label>
                      <input value={node.value_key || ''} onChange={(e) => setStrField('value_key', e.target.value)} />
                    </div>
                  </>
                )}
                {node.type === 'widget_embed' && (
                  <div className="field-pair">
                    <div>
                      <label>App ID</label>
                      <input value={node.widget_id || ''} placeholder="auto" onChange={(e) => setStrField('widget_id', e.target.value)} />
                    </div>
                    <div>
                      <label>Variant</label>
                      <input value={node.variant || ''} placeholder="default" onChange={(e) => setStrField('variant', e.target.value)} />
                    </div>
                  </div>
                )}
                {node.type === 'text' && (
                  <>
                    <div className="field-pair">
                      <div>
                        <label>Size</label>
                        <input type="number" value={node.size ?? 15} onChange={(e) => setNumField('size', e.target.value)} />
                      </div>
                      <div>
                        <label>Color</label>
                        <select value={node.color || 'text'} onChange={(e) => setStrField('color', e.target.value)}>
                          <option value="text">Text</option>
                          <option value="muted">Muted</option>
                          <option value="accent">Accent</option>
                          <option value="success">Success</option>
                          <option value="danger">Danger</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}
                {node.type === 'button' && (
                  <>
                    <div className="field-row">
                      <label>Shape</label>
                      <select value={node.shape || 'rect'} onChange={(e) => setStrField('shape', e.target.value)}>
                        <option value="rect">Rect</option>
                        <option value="pill">Pill</option>
                        <option value="circle">Circle</option>
                      </select>
                    </div>
                    <div className="field-row">
                      <label>On Click</label>
                      <input
                        value={node.on_click || ''}
                        placeholder="set_state:expanded"
                        onChange={(e) => setStrField('on_click', e.target.value)}
                      />
                    </div>
                  </>
                )}
                <div className="field-row">
                  <label>Visible If</label>
                  <input
                    value={node.visible_if || ''}
                    placeholder="keyboard.is_osc or !flag"
                    onChange={(e) => setStrField('visible_if', e.target.value)}
                  />
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'style' && (
          <div className="form-grid">
            <div className="field-pair">
              <div>
                <label>Canvas W</label>
                <input
                  type="number"
                  value={manifest.canvas.width}
                  onChange={(e) =>
                    onUpdateManifest((m) => ({
                      ...m,
                      canvas: { ...m.canvas, width: Math.max(320, Number(e.target.value) || 760) },
                    }))
                  }
                />
              </div>
              <div>
                <label>Canvas H</label>
                <input
                  type="number"
                  value={manifest.canvas.height}
                  onChange={(e) =>
                    onUpdateManifest((m) => ({
                      ...m,
                      canvas: { ...m.canvas, height: Math.max(240, Number(e.target.value) || 560) },
                    }))
                  }
                />
              </div>
            </div>
            <div className="field-pair">
              <div>
                <label>Corner R</label>
                <input
                  type="number"
                  value={manifest.style.corner_radius ?? 20}
                  onChange={(e) =>
                    onUpdateManifest((m) => ({
                      ...m,
                      style: { ...m.style, corner_radius: Number(e.target.value) || 0 },
                    }))
                  }
                />
              </div>
              <div>
                <label>Button R</label>
                <input
                  type="number"
                  value={manifest.style.button_radius ?? 14}
                  onChange={(e) =>
                    onUpdateManifest((m) => ({
                      ...m,
                      style: { ...m.style, button_radius: Number(e.target.value) || 0 },
                    }))
                  }
                />
              </div>
            </div>
            {renderColorRow('Background', 'bg_color')}
            {renderColorRow('Surface', 'surface_color')}
            {renderColorRow('Border', 'border_color')}
            {renderColorRow('Button', 'button_bg')}
            {renderColorRow('Text', 'text_color')}
            {renderColorRow('Muted', 'muted_color')}
            <div className="field-row">
              <label>Window Open</label>
              <select
                value={manifest.animation?.window_open || 'fade'}
                onChange={(e) =>
                  onUpdateManifest((m) => ({
                    ...m,
                    animation: {
                      ...m.animation,
                      window_open: e.target.value as 'none' | 'fade' | 'scale_fade' | 'slide_up',
                    },
                  }))
                }
              >
                <option value="none">None</option>
                <option value="fade">Fade</option>
                <option value="scale_fade">Scale + Fade</option>
                <option value="slide_up">Slide Up</option>
              </select>
            </div>
            <div className="field-row">
              <label>Swipe Anim</label>
              <select
                value={manifest.animation?.swipe_transition || 'fade'}
                onChange={(e) =>
                  onUpdateManifest((m) => ({
                    ...m,
                    animation: {
                      ...m.animation,
                      swipe_transition: e.target.value as 'none' | 'fade' | 'slide' | 'slide_fade',
                    },
                  }))
                }
              >
                <option value="none">None</option>
                <option value="fade">Fade</option>
                <option value="slide">Slide</option>
                <option value="slide_fade">Slide + Fade</option>
              </select>
            </div>
            <div className="field-row">
              <label>Icon Style</label>
              <select
                value={manifest.icon_style || 'none'}
                onChange={(e) =>
                  onUpdateManifest((m) => ({
                    ...m,
                    icon_style: e.target.value as 'none' | 'soft' | 'squircle' | 'circle',
                  }))
                }
              >
                <option value="none">None (Raw)</option>
                <option value="soft">Soft Badge</option>
                <option value="squircle">Squircle</option>
                <option value="circle">Circle</option>
              </select>
            </div>
            <div className="field-pair">
              <div>
                <label>Swipe Up</label>
                <input
                  value={manifest.swipe?.up || ''}
                  placeholder="open_window:tablet"
                  onChange={(e) =>
                    onUpdateManifest((m) => ({
                      ...m,
                      swipe: { ...m.swipe, up: e.target.value || undefined },
                    }))
                  }
                />
              </div>
              <div>
                <label>Swipe Down</label>
                <input
                  value={manifest.swipe?.down || ''}
                  placeholder="close_window:tablet"
                  onChange={(e) =>
                    onUpdateManifest((m) => ({
                      ...m,
                      swipe: { ...m.swipe, down: e.target.value || undefined },
                    }))
                  }
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'package' && (
          <div className="form-grid">
            <div className="field-row">
              <label>ID</label>
              <input value={manifest.id} onChange={(e) => onUpdateManifest((m) => ({ ...m, id: e.target.value }))} />
            </div>
            <div className="field-row">
              <label>Name</label>
              <input value={manifest.name} onChange={(e) => onUpdateManifest((m) => ({ ...m, name: e.target.value }))} />
            </div>
            <div className="field-pair">
              <div>
                <label>Version</label>
                <input value={manifest.version} onChange={(e) => onUpdateManifest((m) => ({ ...m, version: e.target.value }))} />
              </div>
              <div>
                <label>Min WristRig</label>
                <input
                  value={manifest.min_wristrig_version || '0.1.0'}
                  onChange={(e) => onUpdateManifest((m) => ({ ...m, min_wristrig_version: e.target.value }))}
                />
              </div>
            </div>
            <div className="field-row">
              <label>Author</label>
              <input value={manifest.author || ''} onChange={(e) => onUpdateManifest((m) => ({ ...m, author: e.target.value }))} />
            </div>
            <div className="field-row">
              <label>License</label>
              <input value={manifest.license || 'MIT'} onChange={(e) => onUpdateManifest((m) => ({ ...m, license: e.target.value }))} />
            </div>
            <div className="field-row">
              <label>Tags</label>
              <input
                value={(manifest.tags || []).join(', ')}
                placeholder="glass, minimal, dark"
                onChange={(e) =>
                  onUpdateManifest((m) => ({
                    ...m,
                    tags: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  }))
                }
              />
            </div>
            <div className="field-row">
              <label>Description</label>
              <textarea
                rows={3}
                value={manifest.description || ''}
                onChange={(e) => onUpdateManifest((m) => ({ ...m, description: e.target.value }))}
              />
            </div>
            <div className="field-row">
              <label>Update URL</label>
              <input
                value={manifest.update_url || ''}
                placeholder="https://raw.githubusercontent.com/..."
                onChange={(e) => onUpdateManifest((m) => ({ ...m, update_url: e.target.value || undefined }))}
              />
            </div>
          </div>
        )}

        {tab === 'json' && (
          <div className="json-tab">
            <textarea
              className="json-editor"
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              spellCheck={false}
            />
            {jsonError && <div className="json-error">{jsonError}</div>}
            <button
              className="primary-btn"
              onClick={() => {
                try {
                  const parsed = JSON.parse(rawJson) as ThemeManifest;
                  onUpdateManifest(() => parsed);
                  setJsonError(null);
                } catch (err) {
                  setJsonError(err instanceof Error ? err.message : 'Invalid JSON');
                }
              }}
            >
              Apply JSON
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
