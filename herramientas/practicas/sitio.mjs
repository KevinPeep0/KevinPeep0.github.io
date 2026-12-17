// What the tools need to know about the site.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

export const SITE_URL = 'https://kevinpeep0.github.io/';

/**
 * data.js is the site's own file; it only assigns window.SiteData.
 * @returns {{ areas: Record<string, string>, projects: Record<string, string> }} names by slug
 */
export function readSiteData(root) {
  const window = {};
  runInNewContext(readFileSync(join(root, 'js', 'data.js'), 'utf8'), { window });
  const { areas, projects } = window.SiteData;
  return { areas: { ...areas }, projects: Object.fromEntries(projects.map(({ slug, title }) => [slug, title])) };
}
