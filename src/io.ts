/**
 * Opening and saving themes.
 *
 * A theme is a folder (`theme.json` plus images). Where the browser supports it the Studio works
 * on that folder directly, so "Save" is all it takes for a running WristRig to hot-reload the
 * theme. Elsewhere it falls back to reading a single `theme.json` and exporting a zip.
 */
import JSZip from 'jszip';
import { forExport, type ThemeManifest } from './model';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type DirHandle = any;

export interface Asset {
  url: string;
  blob: Blob;
}
export type Assets = Record<string, Asset>;

export interface OpenedTheme {
  manifest: ThemeManifest;
  assets: Assets;
  dir: DirHandle | null;
  name: string;
}

const IMAGE_RE = /\.(png|jpe?g)$/i;

export const canUseFolders = (): boolean => typeof (window as any).showDirectoryPicker === 'function';

function validate(raw: unknown): ThemeManifest {
  const m = raw as ThemeManifest;
  if (!m || typeof m !== 'object' || !m.root || typeof m.root.type !== 'string') throw new Error('not a theme manifest');
  m.states ??= {};
  m.canvas ??= { width: 760, height: 560, transparent: true };
  m.style ??= {};
  return m;
}

async function readImages(dir: DirHandle, prefix: string, depth: number, out: Assets): Promise<void> {
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === 'file' && IMAGE_RE.test(name)) {
      const blob: Blob = await handle.getFile();
      out[prefix + name] = { url: URL.createObjectURL(blob), blob };
    } else if (handle.kind === 'directory' && depth > 0) {
      await readImages(handle, `${prefix}${name}/`, depth - 1, out);
    }
  }
}

async function findManifest(dir: DirHandle): Promise<File | null> {
  for (const name of ['theme.json', 'skin.json']) {
    try {
      return await (await dir.getFileHandle(name)).getFile();
    } catch {
      // try the next name
    }
  }
  return null;
}

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/** Returns `null` when the user cancels; throws when the chosen folder / file is not a theme. */
export async function openTheme(): Promise<OpenedTheme | null> {
  if (canUseFolders()) {
    let dir: DirHandle;
    try {
      dir = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
    } catch {
      return null;
    }
    const file = await findManifest(dir);
    if (!file) throw new Error('theme.json not found');
    const assets: Assets = {};
    await readImages(dir, '', 2, assets);
    return { manifest: validate(JSON.parse(await file.text())), assets, dir, name: dir.name };
  }
  const file = await pickFile('.json,application/json');
  if (!file) return null;
  return { manifest: validate(JSON.parse(await file.text())), assets: {}, dir: null, name: file.name };
}

async function writeFile(dir: DirHandle, path: string, data: Blob | string): Promise<void> {
  const parts = path.split('/');
  let cur = dir;
  for (const p of parts.slice(0, -1)) cur = await cur.getDirectoryHandle(p, { create: true });
  const w = await (await cur.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
  await w.write(data);
  await w.close();
}

/** Assets actually referenced by the theme (unused uploads are not written out). */
function usedAssets(manifest: ThemeManifest, assets: Assets): Array<[string, Asset]> {
  const json = JSON.stringify(manifest);
  return Object.entries(assets).filter(([path]) => json.includes(JSON.stringify(path)));
}

/**
 * Save into the theme's folder. Without a folder yet, ask for one: picking WristRig's `themes`
 * folder creates `<id>/` inside it, picking an existing theme folder writes straight into it.
 * Returns `null` when the user cancels the folder prompt.
 */
export async function saveTheme(manifest: ThemeManifest, assets: Assets, dir: DirHandle | null): Promise<DirHandle | null> {
  let target = dir;
  if (!target) {
    let picked: DirHandle;
    try {
      picked = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
    } catch {
      return null;
    }
    const isThemeFolder = picked.name === manifest.id || (await findManifest(picked)) != null;
    target = isThemeFolder ? picked : await picked.getDirectoryHandle(manifest.id || 'my-theme', { create: true });
  }
  for (const [path, asset] of usedAssets(manifest, assets)) await writeFile(target, path, asset.blob);
  await writeFile(target, 'theme.json', JSON.stringify(forExport(manifest), null, 2));
  return target;
}

/** Catalog-ready archive: `<id>/theme.json` plus the images the theme uses. */
export async function exportZip(manifest: ThemeManifest, assets: Assets): Promise<string> {
  const zip = new JSZip();
  const folderName = manifest.id || 'my-theme';
  const folder = zip.folder(folderName)!;
  folder.file('theme.json', JSON.stringify(forExport(manifest), null, 2));
  for (const [path, asset] of usedAssets(manifest, assets)) folder.file(path, asset.blob);
  const blob = await zip.generateAsync({ type: 'blob' });
  const name = `${folderName}-v${manifest.version || '1.0.0'}.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return name;
}

/** Register an uploaded image under `images/<name>` and return the theme-relative path. */
export function addImage(assets: Assets, file: File): { assets: Assets; path: string } {
  const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, '_');
  let path = `images/${safe}`;
  for (let i = 2; assets[path]; i++) path = `images/${safe.replace(/(\.[^.]+)$/, `-${i}$1`)}`;
  return { assets: { ...assets, [path]: { url: URL.createObjectURL(file), blob: file } }, path };
}
