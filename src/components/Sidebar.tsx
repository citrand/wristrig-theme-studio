/** Left-hand panel: the list of screens and the parts palette. */
import React from 'react';
import { AppWindow, MessageSquare, Plus, Watch } from 'lucide-react';
import { CATEGORIES, PARTS } from '../catalog';
import { L } from '../locales/ja';
import { listScreens, ThemeManifest } from '../model';
import { Thumb } from '../render/ScreenView';

interface Props {
  manifest: ThemeManifest;
  screen: string;
  accent: string | null;
  assets: Record<string, string>;
  onScreen: (id: string) => void;
  onAddWindow: () => void;
  onAddModal: () => void;
  onPartPointerDown: (type: string, e: React.PointerEvent) => void;
}

const KIND_ICON = { wrist: Watch, window: AppWindow, modal: MessageSquare };

export const Sidebar: React.FC<Props> = ({ manifest, screen, accent, assets, onScreen, onAddWindow, onAddModal, onPartPointerDown }) => (
  <div className="sidebar">
    <section className="side-section">
      <h3>{L.screens.title}</h3>
      <div className="screen-list">
        {listScreens(manifest).map((s) => {
          const Icon = KIND_ICON[s.kind];
          return (
            <button key={s.id} className={`screen-item ${s.id === screen ? 'on' : ''}`} onClick={() => onScreen(s.id)}>
              <Thumb manifest={manifest} screen={s.id} frame={s.defaultFrame} accent={accent} assets={assets} width={64} />
              <span className="screen-meta">
                <strong>{s.kind === 'wrist' ? L.screens.wrist : s.key}</strong>
                <small>
                  <Icon size={11} /> {L.screens[s.kind]}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="side-actions">
        <button className="btn" onClick={onAddWindow}>
          <Plus size={13} /> {L.screens.addWindow}
        </button>
        <button className="btn" onClick={onAddModal}>
          <Plus size={13} /> {L.screens.addModal}
        </button>
      </div>
    </section>

    <section className="side-section grow">
      <h3>
        {L.palette.title} <small>{L.palette.hint}</small>
      </h3>
      {CATEGORIES.map((cat) => (
        <div key={cat} className="palette-cat">
          <h5>{L.palette[cat]}</h5>
          <div className="palette-grid">
            {PARTS.filter((p) => p.category === cat).map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.type} className="palette-item" data-part={p.type} title={L.partHints[p.type]} onPointerDown={(e) => onPartPointerDown(p.type, e)}>
                  <Icon size={18} />
                  <span>{L.parts[p.type]}</span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  </div>
);
