/** Small form controls shared by the property panels. Every control edits a value without exposing JSON. */
import React, { useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { COLOR_TOKENS, DATA_KEYS, ICON_NAMES, KNOWN_APPS, TEXT_INSERTS } from '../catalog';
import { L } from '../locales/ja';
import { buildCommand, COMMAND_KINDS, getScreen, parseCommand, splitScreen, ThemeManifest, WRIST } from '../model';
import { buildPalette, iconFor, resolveColor } from '../render/ScreenView';

export const Row: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <label className="f-row" title={hint}>
    <span className="f-label">{label}</span>
    <span className="f-control">{children}</span>
  </label>
);

export const Group: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <section className="f-group">
    <h4>{title}</h4>
    {hint && <p className="f-hint">{hint}</p>}
    {children}
  </section>
);

export const Num: React.FC<{
  value: number | undefined;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  onChange: (v: number | undefined) => void;
}> = ({ value, min, max, step = 1, placeholder, onChange }) => (
  <input
    type="number"
    className="f-num"
    value={value ?? ''}
    min={min}
    max={max}
    step={step}
    placeholder={placeholder}
    onChange={(e) => {
      if (e.target.value === '') return onChange(undefined);
      let v = Number(e.target.value);
      if (Number.isNaN(v)) return;
      if (min != null) v = Math.max(min, v);
      if (max != null) v = Math.min(max, v);
      onChange(v);
    }}
  />
);

export const Segmented: React.FC<{
  value: string;
  options: Array<[string, string]>;
  onChange: (v: string) => void;
}> = ({ value, options, onChange }) => (
  <div className="f-seg">
    {options.map(([v, label]) => (
      <button key={v} type="button" className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
        {label}
      </button>
    ))}
  </div>
);

export const Toggle: React.FC<{ value: boolean; onChange: (v: boolean) => void }> = ({ value, onChange }) => (
  <button type="button" role="switch" aria-checked={value} className={`f-toggle ${value ? 'on' : ''}`} onClick={() => onChange(!value)}>
    <span />
  </button>
);

/** Text with one-click placeholders (clock, battery, ...) so nobody has to type `{time.hhmm}`. */
export const TextField: React.FC<{ value: string; inserts?: boolean; onChange: (v: string) => void }> = ({ value, inserts, onChange }) => {
  const ref = useRef<HTMLInputElement>(null);
  const insert = (token: string) => {
    const el = ref.current;
    const at = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    onChange(value.slice(0, at) + token + value.slice(end));
  };
  return (
    <div className="f-text">
      <input ref={ref} type="text" value={value} onChange={(e) => onChange(e.target.value)} />
      {inserts && (
        <div className="f-chips">
          <span>{L.props.insert}</span>
          {TEXT_INSERTS.map((t) => (
            <button key={t} type="button" onClick={() => insert(t)}>
              {L.inserts[t]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

function splitHex(hex: string): { rgb: string; alpha: number } {
  const raw = hex.replace('#', '');
  if (raw.length === 8) return { rgb: `#${raw.slice(0, 6)}`, alpha: parseInt(raw.slice(6), 16) };
  if (raw.length === 6) return { rgb: `#${raw}`, alpha: 255 };
  return { rgb: '#ffffff', alpha: 255 };
}

function joinHex(rgb: string, alpha: number): string {
  return alpha >= 255 ? rgb : `${rgb}${Math.round(alpha).toString(16).padStart(2, '0')}`;
}

/** Colour with transparency (`#RRGGBB` / `#RRGGBBAA`). */
export const HexField: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => {
  const { rgb, alpha } = splitHex(value);
  return (
    <div className="f-hex">
      <input type="color" value={rgb} onChange={(e) => onChange(joinHex(e.target.value, alpha))} />
      <input type="range" min={0} max={255} value={alpha} title={L.fields.opacity} onChange={(e) => onChange(joinHex(rgb, Number(e.target.value)))} />
    </div>
  );
};

/** Theme colour roles as swatches, plus a free colour. Roles follow the theme when it is recoloured. */
export const ColorField: React.FC<{
  value: string | undefined;
  manifest: ThemeManifest;
  accent: string | null;
  allowNone?: boolean;
  onChange: (v: string | undefined) => void;
}> = ({ value, manifest, accent, allowNone, onChange }) => {
  const p = buildPalette(manifest, accent);
  const custom = !!value && value.startsWith('#');
  return (
    <div className="f-color">
      <div className="f-swatches">
        {allowNone && (
          <button type="button" className={`sw none ${!value || value === 'none' ? 'on' : ''}`} title={L.colors.none} onClick={() => onChange('none')} />
        )}
        {COLOR_TOKENS.map((t) => (
          <button
            key={t}
            type="button"
            className={`sw ${value === t ? 'on' : ''}`}
            title={L.colors[t]}
            style={{ background: resolveColor(t, p, '#fff') }}
            onClick={() => onChange(t)}
          />
        ))}
        <button type="button" className={`sw custom ${custom ? 'on' : ''}`} title={L.colors.custom} onClick={() => onChange(custom ? value : '#ffffff')}>
          +
        </button>
      </div>
      {custom && <HexField value={value!} onChange={onChange} />}
    </div>
  );
};

/** Pick from known choices, or type another value. */
export const Choice: React.FC<{
  value: string;
  options: Array<[string, string]>;
  allowEmpty?: boolean;
  onChange: (v: string) => void;
}> = ({ value, options, allowEmpty, onChange }) => {
  const known = options.some(([v]) => v === value) || (allowEmpty && value === '');
  const [typing, setTyping] = React.useState(!known);
  const custom = typing || !known;
  return (
    <div className="f-choice">
      <select
        value={custom ? '__custom' : value}
        onChange={(e) => {
          if (e.target.value === '__custom') return setTyping(true);
          setTyping(false);
          onChange(e.target.value);
        }}
      >
        {allowEmpty && <option value="">{L.props.none}</option>}
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
        <option value="__custom">{L.props.custom}</option>
      </select>
      {custom && <input type="text" value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
};

export const DataField: React.FC<{ value: string; data: 'percent' | 'list' | 'flag'; onChange: (v: string) => void }> = ({ value, data, onChange }) => (
  <Choice value={value} allowEmpty={data === 'flag'} options={DATA_KEYS[data].map((k) => [k, L.data[k] ?? k])} onChange={onChange} />
);

export const AppField: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <Choice value={value} options={KNOWN_APPS.map((a) => [a, L.apps[a] ?? a])} onChange={onChange} />
);

export const IconField: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div className="f-icons">
    {ICON_NAMES.map((name) => {
      const Icon = iconFor(name);
      return (
        <button key={name} type="button" className={value === name ? 'on' : ''} title={L.icons[name]} onClick={() => onChange(name)}>
          <Icon size={18} />
        </button>
      );
    })}
  </div>
);

export const FrameField: React.FC<{ value: string; frames: string[]; onChange: (v: string | undefined) => void }> = ({ value, frames, onChange }) => (
  <select value={value} onChange={(e) => onChange(e.target.value || undefined)}>
    <option value="">{L.props.none}</option>
    {frames.map((f) => (
      <option key={f} value={f}>
        {f}
      </option>
    ))}
    {value && !frames.includes(value) && <option value={value}>{`${value} ${L.commands.missing}`}</option>}
  </select>
);

export const ImageField: React.FC<{
  value: string;
  assets: Record<string, string>;
  onPick: (file: File) => string;
  onChange: (v: string) => void;
}> = ({ value, assets, onPick, onChange }) => {
  const input = useRef<HTMLInputElement>(null);
  const names = Object.keys(assets);
  return (
    <div className="f-image">
      {assets[value] ? <img src={assets[value]} alt="" /> : <div className="f-image-empty">{value || L.props.noImage}</div>}
      <div className="f-image-actions">
        <button type="button" className="btn" onClick={() => input.current?.click()}>
          {L.props.pickImage}
        </button>
        {names.length > 0 && (
          <select value={names.includes(value) ? value : ''} onChange={(e) => e.target.value && onChange(e.target.value)}>
            <option value="">—</option>
            {names.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onChange(onPick(f));
          e.target.value = '';
        }}
      />
    </div>
  );
};

export const StringsField: React.FC<{ value: string[]; onChange: (v: string[]) => void }> = ({ value, onChange }) => (
  <div className="f-list">
    {value.map((s, i) => (
      <div key={i} className="f-list-row">
        <input type="text" value={s} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
        <button type="button" className="icon-btn" onClick={() => onChange(value.filter((_, j) => j !== i))}>
          <Trash2 size={14} />
        </button>
      </div>
    ))}
    <button type="button" className="btn" onClick={() => onChange([...value, ''])}>
      <Plus size={14} /> {L.props.addItem}
    </button>
  </div>
);

interface TabItem {
  label?: string;
  state?: string;
  on_click?: string;
}

export const TabsField: React.FC<{ value: TabItem[]; frames: string[]; onChange: (v: TabItem[]) => void }> = ({ value, frames, onChange }) => (
  <div className="f-list">
    {value.map((it, i) => {
      const set = (patch: TabItem) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)));
      return (
        <div key={i} className="f-list-row">
          <input type="text" value={it.label ?? ''} placeholder={L.props.tabLabel} onChange={(e) => set({ label: e.target.value })} />
          <FrameField value={it.state ?? ''} frames={frames} onChange={(v) => set({ state: v })} />
          <button type="button" className="icon-btn" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <Trash2 size={14} />
          </button>
        </div>
      );
    })}
    <button type="button" className="btn" onClick={() => onChange([...value, { label: `Tab ${value.length + 1}`, state: frames[value.length] }])}>
      <Plus size={14} /> {L.props.addItem}
    </button>
  </div>
);

/**
 * "What happens when pressed" as a plain choice. The command string the engine expects
 * (`set_state:home`, `toggle_window:tablet`, ...) is assembled behind the scenes.
 */
export const ActionField: React.FC<{
  value: string;
  manifest: ThemeManifest;
  screen: string;
  onChange: (v: string) => void;
}> = ({ value, manifest, screen, onChange }) => {
  const parsed = parseCommand(value);
  // An empty command parses as "do nothing", so direct-input mode is remembered separately.
  const [rawMode, setRawMode] = React.useState(false);
  const cmd = rawMode ? { kind: 'raw', arg: value, extra: '' } : parsed;
  // A modal lives inside the wrist panel, so its buttons switch the wrist panel's frames.
  const frameScreen = splitScreen(screen)[0] === 'modal' ? WRIST : screen;
  const frames = getScreen(manifest, frameScreen)?.frames ?? [];
  const windows = Object.keys(manifest.windows ?? {});
  const modals = Object.keys(manifest.modals ?? {});
  const targets: Record<string, string[]> = {
    set_state: frames,
    open_window: windows,
    close_window: windows,
    toggle_window: windows,
    window_curve: windows,
    window_lock: windows,
    open_modal: modals,
    toggle_modal: modals,
  };
  const setKind = (kind: string) => {
    setRawMode(kind === 'raw');
    if (kind === 'raw') return;
    const first = targets[kind]?.[0] ?? (kind === 'toggle_widget_float' || kind === 'widget' ? KNOWN_APPS[0] : '');
    onChange(buildCommand({ kind, arg: targets[kind]?.includes(cmd.arg) ? cmd.arg : first, extra: kind === 'widget' ? 'toggle' : '' }));
  };
  const list = targets[cmd.kind];
  return (
    <div className="f-action">
      <select value={cmd.kind} onChange={(e) => setKind(e.target.value)}>
        {COMMAND_KINDS.map((k) => (
          <option key={k} value={k}>
            {L.commands[k]}
          </option>
        ))}
      </select>
      {list && (
        <select value={cmd.arg} onChange={(e) => onChange(buildCommand({ ...cmd, arg: e.target.value }))}>
          {!list.includes(cmd.arg) && <option value={cmd.arg}>{cmd.arg ? `${cmd.arg} ${L.commands.missing}` : L.commands.pick}</option>}
          {list.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      )}
      {(cmd.kind === 'toggle_widget_float' || cmd.kind === 'widget') && (
        <AppField value={cmd.arg} onChange={(v) => onChange(buildCommand({ ...cmd, arg: v }))} />
      )}
      {cmd.kind === 'widget' && (
        <input type="text" value={cmd.extra} placeholder={L.commands.widgetTarget} onChange={(e) => onChange(buildCommand({ ...cmd, extra: e.target.value }))} />
      )}
      {cmd.kind === 'raw' && <input type="text" value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
};
