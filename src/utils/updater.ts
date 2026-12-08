import JSZip from 'jszip';
import { ThemeManifest } from '../types';

export const STUDIO_VERSION = '0.1.0';

/**
 * Default GitHub Releases API endpoint for zero-cost update checks.
 * Users or forks can override this via localStorage (`wristrig_studio_update_repo`).
 */
export const DEFAULT_UPDATE_REPO = 'citrand/wristrig-theme-studio';

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  message?: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkStudioUpdate(repo?: string): Promise<UpdateCheckResult> {
  const targetRepo = (repo || localStorage.getItem('wristrig_studio_update_repo') || DEFAULT_UPDATE_REPO).trim();
  const apiUrl = `https://api.github.com/repos/${targetRepo}/releases/latest`;
  try {
    const res = await fetch(apiUrl, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) {
      return {
        status: 'error',
        currentVersion: STUDIO_VERSION,
        message: `No release published yet (HTTP ${res.status})`,
      };
    }
    const data = (await res.json()) as { tag_name?: string; html_url?: string };
    const latest = (data.tag_name || '').replace(/^v/i, '');
    if (!latest) {
      return {
        status: 'error',
        currentVersion: STUDIO_VERSION,
        message: 'Release tag not found',
      };
    }
    if (compareSemver(latest, STUDIO_VERSION) > 0) {
      return {
        status: 'update-available',
        currentVersion: STUDIO_VERSION,
        latestVersion: latest,
        releaseUrl: data.html_url || `https://github.com/${targetRepo}/releases/latest`,
      };
    }
    return {
      status: 'up-to-date',
      currentVersion: STUDIO_VERSION,
      latestVersion: latest,
      releaseUrl: data.html_url,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion: STUDIO_VERSION,
      message: err instanceof Error ? err.message : 'Network error',
    };
  }
}

/**
 * Package a WristRig theme into a catalog-ready `.zip` archive (`<id>/theme.json`).
 */
export async function exportThemeZip(manifest: ThemeManifest): Promise<void> {
  const zip = new JSZip();
  const folderName = (manifest.id || 'my-theme').replace(/[^a-z0-9_-]/gi, '-').toLowerCase();
  const folder = zip.folder(folderName);
  folder?.file('theme.json', JSON.stringify(manifest, null, 2));

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${folderName}-v${manifest.version || '1.0.0'}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
