import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { request } from 'node:https';
import { pathToFileURL } from 'node:url';

const slug = 'phasmo-journal-release';
const endpoint = 'https://api.supabase.com/v1/projects/eodtxlhnfzyapkyvvxdi/functions';
const sourcePath = `supabase/functions/${slug}/index.ts`;
const releases = {
  livrer: {
    commit: '41edb0753bfe0f7a5253cf76978ba0398770cc35',
    sha256: '1726172fae7648b4175a0f5a4884d8713c1cd892671d34f207652701368e1e46',
  },
  'restaurer-v20': {
    commit: 'a289b94e79e94274498177bfaf469e1e225dd538',
    sha256: '04b56625521f93dcf1c81409c190a2c2476f0940fdbec33a11a48da693d69ebe',
  },
};

export function selectRelease(env) {
  if (env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_REPOSITORY !== 'DeadelusTV/deadelusTV'
      || env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_RUN_ATTEMPT !== '1') {
    throw new Error('Livraison réservée au premier passage du workflow manuel depuis main.');
  }
  if (!Object.hasOwn(releases, env.RELEASE_OPERATION)) {
    throw new Error('Opération hors du périmètre approuvé.');
  }
  const expectedVersion = Number(env.EXPECTED_ACTIVE_VERSION);
  if (!/^[1-9]\d*$/.test(env.EXPECTED_ACTIVE_VERSION) || !Number.isSafeInteger(expectedVersion)) {
    throw new Error('La version active vérifiée doit être un entier positif.');
  }
  return { ...releases[env.RELEASE_OPERATION], expectedVersion };
}

function readGitBlob(commit) {
  const { SUPABASE_ACCESS_TOKEN: secret, ...gitEnv } = process.env;
  return execFileSync('git', ['--no-replace-objects', 'cat-file', 'blob', `${commit}:${sourcePath}`], {
    env: gitEnv,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

export function verifySource(release, readBlob = readGitBlob) {
  const bytes = Buffer.from(readBlob(release.commit).toString('utf8').replace(/\r\n/g, '\n'));
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== release.sha256) {
    throw new Error('Empreinte SHA-256 LF du fichier non conforme.');
  }
  return bytes;
}

export function sendOnce(url, { method, headers, body }) {
  return new Promise((resolve, reject) => {
    const req = request(url, { method, headers, agent: false, signal: AbortSignal.timeout(120_000) }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.once('error', reject);
      res.once('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.once('error', reject);
    req.end(body);
  });
}

function isActiveFunction(value) {
  return value?.slug === slug && value.status === 'ACTIVE' && value.verify_jwt === true
    && typeof value.id === 'string' && value.id.length > 0 && Number.isSafeInteger(value.version);
}

export async function deployRelease(env, { readBlob, send = sendOnce } = {}) {
  const release = selectRelease(env);
  const bytes = verifySource(release, readBlob);
  const token = env.SUPABASE_ACCESS_TOKEN;
  if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) {
    throw new Error('Secret de déploiement absent ou invalide.');
  }
  const headers = { authorization: `Bearer ${token}`, accept: 'application/json' };

  let previous;
  try {
    const response = await send(`${endpoint}/${slug}`, { method: 'GET', headers });
    if (response.status !== 200) throw new Error();
    previous = JSON.parse(response.text);
  } catch {
    throw new Error('Impossible de vérifier les métadonnées de la fonction active. Aucun envoi.');
  }
  if (!isActiveFunction(previous) || previous.version !== release.expectedVersion) {
    throw new Error('Fonction active, version attendue ou protection JWT non conforme. Aucun envoi.');
  }

  const boundary = `phasmo-${randomUUID()}`;
  const metadata = JSON.stringify({ name: slug, entrypoint_path: 'index.ts', verify_jwt: true });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n${metadata}\r\n`
      + `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="index.ts"\r\n`
      + 'Content-Type: application/typescript\r\n\r\n'),
    bytes,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);

  try {
    const response = await send(`${endpoint}/deploy?slug=${slug}`, {
      method: 'POST', body,
      headers: { ...headers, 'content-type': `multipart/form-data; boundary=${boundary}`, 'content-length': body.length },
    });
    if (response.status !== 201) throw new Error();
    const deployed = JSON.parse(response.text);
    if (!isActiveFunction(deployed) || deployed.id !== previous.id || deployed.version <= previous.version) {
      throw new Error();
    }
    return { slug, version: deployed.version, verifyJwt: true, commit: release.commit, sha256Lf: release.sha256 };
  } catch {
    throw new Error('Résultat non confirmé après l’envoi. Relire la version active et son empreinte. Aucun rejeu.');
  }
}

async function main(command, env) {
  if (command === 'deploy') {
    const result = await deployRelease(env);
    console.log(JSON.stringify(result));
    return;
  }
  const release = selectRelease(env);
  if (command === 'select') {
    console.log(release.commit);
  } else if (command === 'verify') {
    verifySource(release);
    console.log(`Commit ${release.commit}, SHA-256 LF ${release.sha256} vérifié.`);
  } else {
    throw new Error('Commande du workflow inconnue.');
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv[2], process.env).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
