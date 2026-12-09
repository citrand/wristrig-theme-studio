/** Bottom strip: the frames (states) of the current screen, shown as thumbnails like a timeline. */
import React, { useState } from 'react';
import { Copy, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { L } from '../locales/ja';
import { addFrame, deleteFrame, ensureSwitch, getScreen, produce, renameFrame, setDefault, ThemeManifest } from '../model';
import { Thumb } from '../render/ScreenView';

interface Props {
  manifest: ThemeManifest;
  screen: string;
  frame: string | null;
  accent: string | null;
  assets: Record<string, string>;
  onFrame: (name: string | null) => void;
  onChange: (next: ThemeManifest) => void;
}

export const Filmstrip: React.FC<Props> = ({ manifest, screen, frame, accent, assets, onFrame, onChange }) => {
  const [renaming, setRenaming] = useState<string | null>(null);
  const info = getScreen(manifest, screen);
  if (!info) return null;

  const add = (copyFrom?: string) => {
    let name: string | null = null;
    const next = produce(manifest, (d) => {
      name = addFrame(d, screen, copyFrom ?? 'frame', copyFrom);
    });
    onChange(next);
    if (name) onFrame(name);
  };

  if (info.kind === 'modal') {
    return (
      <div className="filmstrip">
        <p className="film-note">{L.frames.modal}</p>
      </div>
    );
  }

  if (!info.hasSwitch) {
    return (
      <div className="filmstrip">
        <p className="film-note">
          {L.frames.none} {L.frames.hint}
        </p>
        <button
          className="btn primary"
          onClick={() => {
            if (info.frames.length === 0) return add();
            onChange(produce(manifest, (d) => ensureSwitch(d, screen)));
            onFrame(info.defaultFrame);
          }}
        >
          <Plus size={14} /> {L.frames.enable}
        </button>
      </div>
    );
  }

  return (
    <div className="filmstrip">
      <div className="film-head">
        <strong>{L.frames.title}</strong>
        <small>{L.frames.hint}</small>
      </div>
      <div className="film-row">
        {info.frames.map((f) => (
          <div key={f} className={`film-cell ${f === frame ? 'on' : ''}`} onClick={() => onFrame(f)}>
            <Thumb manifest={manifest} screen={screen} frame={f} accent={accent} assets={assets} width={132} />
            <div className="film-name">
              {renaming === f ? (
                <input
                  autoFocus
                  defaultValue={f}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') setRenaming(null);
                  }}
                  onBlur={(e) => {
                    setRenaming(null);
                    let to = f;
                    const next = produce(manifest, (d) => {
                      to = renameFrame(d, screen, f, e.target.value);
                    });
                    if (to !== f) {
                      onChange(next);
                      onFrame(to);
                    }
                  }}
                />
              ) : (
                <span>{f}</span>
              )}
              {info.defaultFrame === f && <Star size={12} className="film-star" aria-label={L.frames.isDefault} />}
            </div>
            {f === frame && (
              <div className="film-tools" onClick={(e) => e.stopPropagation()}>
                <button className="icon-btn" title={L.frames.rename} onClick={() => setRenaming(f)}>
                  <Pencil size={13} />
                </button>
                <button className="icon-btn" title={L.frames.duplicate} onClick={() => add(f)}>
                  <Copy size={13} />
                </button>
                <button
                  className="icon-btn"
                  title={L.frames.makeDefault}
                  disabled={info.defaultFrame === f}
                  onClick={() => onChange(produce(manifest, (d) => setDefault(d, screen, f)))}
                >
                  <Star size={13} />
                </button>
                <button
                  className="icon-btn"
                  title={L.frames.delete}
                  disabled={info.frames.length <= 1}
                  onClick={() => {
                    if (!window.confirm(L.frames.confirmDelete(f))) return;
                    const next = produce(manifest, (d) => deleteFrame(d, screen, f));
                    onChange(next);
                    onFrame(getScreen(next, screen)?.defaultFrame ?? null);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </div>
        ))}
        <button className="film-add" onClick={() => add()}>
          <Plus size={18} />
          <span>{L.frames.add}</span>
        </button>
      </div>
    </div>
  );
};
