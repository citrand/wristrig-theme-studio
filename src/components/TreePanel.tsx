import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  createDefaultNode,
  NodeAddress,
  sameAddress,
  ThemeManifest,
  ThemeNode,
} from '../types';

interface Props {
  manifest: ThemeManifest;
  activeState: string;
  selected: NodeAddress | null;
  onSelect: (addr: NodeAddress) => void;
  onAddChild: (parent: NodeAddress, child: ThemeNode) => void;
  onDelete: (addr: NodeAddress) => void;
  onMove: (addr: NodeAddress, delta: -1 | 1) => void;
}

const CONTAINER_TYPES = new Set(['row', 'col', 'column']);

export const TreePanel: React.FC<Props> = ({
  manifest,
  activeState,
  selected,
  onSelect,
  onAddChild,
  onDelete,
  onMove,
}) => {
  const [addType, setAddType] = React.useState<ThemeNode['type']>('button');

  const renderBranch = (node: ThemeNode, addr: NodeAddress, depth: number) => {
    const isSel = sameAddress(selected, addr);
    const isContainer = CONTAINER_TYPES.has(node.type);
    const summary = node.label || node.text || node.title || '';

    return (
      <div key={`${addr.scope}:${addr.path.join('.')}`}>
        <div
          className={`tree-row ${isSel ? 'selected' : ''}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          onClick={() => onSelect(addr)}
        >
          <span className="tree-type">{node.type}</span>
          {summary && <span className="tree-summary">{summary}</span>}
          {isSel && (
            <span className="tree-actions" onClick={(e) => e.stopPropagation()}>
              {addr.path.length > 0 && (
                <>
                  <button title="Move Up" onClick={() => onMove(addr, -1)}>
                    <ArrowUp size={12} />
                  </button>
                  <button title="Move Down" onClick={() => onMove(addr, 1)}>
                    <ArrowDown size={12} />
                  </button>
                  <button title="Delete" className="danger" onClick={() => onDelete(addr)}>
                    <Trash2 size={12} />
                  </button>
                </>
              )}
              {isContainer && (
                <button
                  title={`Add ${addType}`}
                  className="accent"
                  onClick={() => onAddChild(addr, createDefaultNode(addType))}
                >
                  <Plus size={12} />
                </button>
              )}
            </span>
          )}
        </div>
        {node.children?.map((child, idx) =>
          renderBranch(child, { scope: addr.scope, path: [...addr.path, idx] }, depth + 1)
        )}
      </div>
    );
  };

  return (
    <div className="panel-section">
      <div className="panel-header">
        <span>Node Tree</span>
        <select
          className="mini-select"
          value={addType}
          onChange={(e) => setAddType(e.target.value as ThemeNode['type'])}
        >
          <option value="button">+ button</option>
          <option value="text">+ text</option>
          <option value="row">+ row</option>
          <option value="col">+ col</option>
          <option value="bar">+ bar</option>
          <option value="spacer">+ spacer</option>
          <option value="widget_grid">+ widget_grid</option>
          <option value="favorites_bar">+ favorites_bar</option>
          <option value="widget_embed">+ widget_embed</option>
          <option value="ring">+ ring</option>
          <option value="icon">+ icon</option>
          <option value="image">+ image</option>
          <option value="list">+ list</option>
          <option value="settings_panel">+ settings_panel</option>
          <option value="home_board">+ home_board</option>
          <option value="badge">+ badge</option>
          <option value="divider">+ divider</option>
          <option value="switch">+ switch</option>
          <option value="tabs">+ tabs</option>
          <option value="slider">+ slider</option>
          <option value="dropdown">+ dropdown</option>
        </select>
      </div>
      <div className="tree-scroll">
        <div className="tree-group-title">ROOT</div>
        {renderBranch(manifest.root, { scope: 'root', path: [] }, 0)}

        {manifest.states?.[activeState] && (
          <>
            <div className="tree-group-title">STATE: {activeState.toUpperCase()}</div>
            {renderBranch(
              manifest.states[activeState],
              { scope: `state:${activeState}`, path: [] },
              0
            )}
          </>
        )}
      </div>
    </div>
  );
};
