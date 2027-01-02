// ADR-18. Seules les sept ressources de la page d'attente sont transformées.
// Aucun changement des fichiers publics ou des fonctions Pages.
import {lstat, readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const testSite = 'deadelustv.pages.dev';
const testGame = 'tcg.yekelle-boulet.workers.dev';

export function validate({site, game, supabase}) {
  const values = [site, game, supabase];
  for (const value of values) {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.origin !== value || /\.(pages|workers)\.dev$/.test(url.hostname)) {
      throw Error('Origine HTTPS dédiée requise');
    }
  }
  if (new Set(values.map(value=>new URL(value).hostname)).size !== 3) throw Error('Hôtes distincts requis');
}

function change(text, pattern, replacement) {
  const next = text.replace(pattern, () => replacement);
  if (text === next) throw Error('Source différente de la version prévue, revoir la préparation');
  return next;
}

// Conserver le compteur de TEST et ses contrôles de date. Remplacer son accès
// direct aux deux RPC par deux lectures anonymes auprès du site lui-même.
function waiting(source, site) {
  let text = source.replace(/  const dcgUrls = Object\.freeze\(\{[^}]+\}\); \/\/ ADR-03\n/, '');
  text = change(text, /  const host = location\.hostname;[\s\S]+?(?=  let tick, poll, request, deadline, shownPhase;)/,
    "  if (location.origin !== " + JSON.stringify(site) + ") return;\n" +
    "  const portal = location.search === '?portail=1';\n" +
    "  const scope = portal ? 'portal_official' : 'preview';\n" +
    "  const endpoint = portal ? '/api/dcg-portal' : '/api/dcg-repetition';\n");
  text = change(text, /method:'POST', body:'\{\}',[\s\S]+?Authorization:'Bearer '\+PUBLISHABLE_KEY\}/,
    "method:'GET', credentials:'omit', cache:'no-store', redirect:'error', signal:controller.signal");
  if (/portal_test|PUBLISHABLE_KEY|Authorization|dcg_preview_status|dcgUrls/.test(text)) {
    throw Error('La page d’attente contient encore un accès de TEST');
  }
  return text;
}

function adapt(path, data, origins) {
  if (!/\.(?:js|html|css)$/.test(path)) return data;
  let text = data.toString('utf8').replaceAll('\r\n','\n');
  if (path === '/assets/dcg-attente.js') text = waiting(text, origins.site);
  // Les URL sont produites au moment de la préparation. Ni la requête ni un
  // paramètre du navigateur ne choisissent les hôtes. Aucun traitement PayPal.
  text = text.replaceAll(testSite, new URL(origins.site).host)
    .replaceAll(testGame, new URL(origins.game).host)
    .replaceAll('https://supabase.deadelustv.com',origins.supabase);
  if (/\.(pages|workers)\.dev\b|dcg_portal_test_status/.test(text)) {
    throw Error('Adresse TEST non traitée dans ' + path);
  }
  return Buffer.from(text);
}

async function source(root, path) {
  let name = join(root,'public');
  for (const part of path.split('/')) {
    name = join(name,part);
    const stat = await lstat(name);
    if (stat.isSymbolicLink()) throw Error('Lien non autorisé dans ' + path);
  }
  const bytes = await readFile(name);
  if (!bytes.length || bytes.subarray(0,42).toString().startsWith('version https://git-lfs.github.com/spec/')) {
    throw Error('Ressource incomplète dans ' + path);
  }
  return bytes;
}

export async function prepareWaiting(origins, paths) {
  validate(origins);
  const files = new Map();
  for (const path of paths) {
    if (!/^\/[a-zA-Z0-9_/-]+\.(?:js|html|webp|css)$/.test(path))
      throw Error('Ressource invalide');
    files.set(path, adapt(path, await source(repo,path),origins));
  }
  return files;
}
