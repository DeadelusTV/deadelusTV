import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deployRelease, selectRelease, verifySource } from '../scripts/deploy-phasmo-journal-release.mjs';

const env = {
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REPOSITORY: 'DeadelusTV/deadelusTV',
  GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', RELEASE_OPERATION: 'livrer',
  EXPECTED_ACTIVE_VERSION: '20', SUPABASE_ACCESS_TOKEN: 'fixture-only',
};
const original = {
  id: 'fixture-function', slug: 'phasmo-journal-release', status: 'ACTIVE', verify_jwt: true, version: 20,
};
const base = 'https://api.supabase.com/v1/projects/eodtxlhnfzyapkyvvxdi/functions';
const hashes = [
  '1726172fae7648b4175a0f5a4884d8713c1cd892671d34f207652701368e1e46',
  '04b56625521f93dcf1c81409c190a2c2476f0940fdbec33a11a48da693d69ebe',
];

test('livraison et retour arrière lisent les deux objets Git approuvés', () => {
  const delivery = selectRelease(env);
  const rollback = selectRelease({ ...env, RELEASE_OPERATION: 'restaurer-v20' });
  assert.equal(delivery.commit, '41edb0753bfe0f7a5253cf76978ba0398770cc35');
  assert.equal(rollback.commit, 'a289b94e79e94274498177bfaf469e1e225dd538');
  assert.deepEqual([delivery.sha256, rollback.sha256], hashes);
  assert.notDeepEqual(verifySource(delivery), verifySource(rollback));
});

test('accepte le même contenu CRLF et refuse toute différence de source', () => {
  const release = selectRelease(env);
  const exact = verifySource(release);
  const crlf = Buffer.from(exact.toString().replace(/\n/g, '\r\n'));
  assert.deepEqual(verifySource(release, () => crlf), exact);
  assert.throws(() => verifySource(release, () => Buffer.concat([exact, Buffer.from(' ')])), /Empreinte/);
});

test('refuse toute exécution automatique, autre branche, autre dépôt ou relance GitHub', async () => {
  for (const overrides of [
    { GITHUB_EVENT_NAME: 'push' }, { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_REF: 'refs/heads/codex/fixture' }, { GITHUB_REF: 'refs/tags/main' },
    { GITHUB_REPOSITORY: 'fixture/deadelusTV' }, { GITHUB_RUN_ATTEMPT: '2' },
  ]) {
    await assert.rejects(deployRelease({ ...env, ...overrides }, {
      readBlob: () => assert.fail('Git ne doit pas être lu'),
      send: () => assert.fail('Aucune requête autorisée'),
    }), /premier passage du workflow manuel/);
  }
});

test('refuse les opérations et les versions hors contrat', () => {
  for (const operation of ['', 'main', 'toString', '__proto__', 'livrer;false']) {
    assert.throws(() => selectRelease({ ...env, RELEASE_OPERATION: operation }), /hors du périmètre/);
  }
  for (const version of ['', '0', '-1', '020', '20.5', '2e1', '9007199254740992']) {
    assert.throws(() => selectRelease({ ...env, EXPECTED_ACTIVE_VERSION: version }), /entier positif/);
  }
});

test('refuse le secret absent ou la source altérée avant toute requête', async () => {
  const send = () => assert.fail('Aucune requête autorisée');
  await assert.rejects(deployRelease({ ...env, SUPABASE_ACCESS_TOKEN: '' }, { send }), /Secret de déploiement/);
  await assert.rejects(deployRelease(env, { send, readBlob: () => Buffer.from('fichier inattendu') }), /Empreinte/);
});

for (const [operation, version, sha256] of [['livrer', 20, hashes[0]], ['restaurer-v20', 21, hashes[1]]]) {
  test(`${operation} envoie uniquement index.ts et exige verify_jwt=true`, async () => {
    const context = { ...env, RELEASE_OPERATION: operation, EXPECTED_ACTIVE_VERSION: String(version) };
    const previous = { ...original, version };
    const calls = [];
    const result = await deployRelease(context, { send: async (url, options) => {
      calls.push([options.method, url]);
      assert.equal(options.headers.authorization, 'Bearer fixture-only');
      if (options.method === 'GET') return { status: 200, text: JSON.stringify(previous) };
      const form = await new Response(options.body, { headers: options.headers }).formData();
      assert.deepEqual([...form.keys()], ['metadata', 'file']);
      assert.deepEqual(JSON.parse(form.get('metadata')), {
        name: original.slug, entrypoint_path: 'index.ts', verify_jwt: true,
      });
      assert.equal(form.get('file').name, 'index.ts');
      assert.deepEqual(Buffer.from(await form.get('file').arrayBuffer()), verifySource(selectRelease(context)));
      return { status: 201, text: JSON.stringify({ ...previous, version: version + 1 }) };
    } });
    assert.deepEqual(calls, [['GET', `${base}/${original.slug}`], ['POST', `${base}/deploy?slug=${original.slug}`]]);
    assert.equal(result.version, version + 1);
    assert.equal(result.verifyJwt, true);
    assert.equal(result.sha256Lf, sha256);
  });
}

test('une version active périmée ou une protection divergente interdit le POST', async () => {
  for (const active of [{ version: 21 }, { verify_jwt: false }, { slug: 'autre' }, { status: 'INACTIVE' }]) {
    let calls = 0;
    await assert.rejects(deployRelease(env, { send: async (_url, { method }) => {
      calls++;
      assert.equal(method, 'GET');
      return { status: 200, text: JSON.stringify({ ...original, ...active }) };
    } }), /non conforme. Aucun envoi/);
    assert.equal(calls, 1);
  }
});

test('refuse de livrer lorsque la fonction active est introuvable', async () => {
  let calls = 0;
  await assert.rejects(deployRelease(env, { send: async () => {
    calls++;
    return { status: 404, text: 'not found' };
  } }), /Impossible de vérifier les métadonnées/);
  assert.equal(calls, 1);
});

test('réponse perdue après enregistrement et seconde demande sur référence périmée', async () => {
  let live = original;
  let writes = 0;
  const send = async (_url, { method }) => {
    if (method === 'GET') return { status: 200, text: JSON.stringify(live) };
    writes++;
    live = { ...live, version: 21 };
    throw new Error('fixture-only');
  };
  await assert.rejects(deployRelease(env, { send }), /Résultat non confirmé.*Aucun rejeu/);
  await assert.rejects(deployRelease({ ...env, GITHUB_RUN_ATTEMPT: '2' }, { send }), /premier passage/);
  await assert.rejects(deployRelease(env, { send }), /version attendue.*Aucun envoi/);
  assert.equal(writes, 1);
});

test('un accusé incorrect ou un échec HTTP après POST ne lance ni rejeu ni retour automatique', async () => {
  for (const reply of [
    { status: 307, text: '' }, { status: 429, text: 'fixture-only' }, { status: 500, text: 'fixture-only' },
    { status: 201, text: JSON.stringify({ ...original, version: 21, verify_jwt: false }) },
    { status: 201, text: JSON.stringify({ ...original, version: 21, id: 'autre' }) },
    { status: 201, text: JSON.stringify(original) }, { status: 201, text: 'illisible' },
  ]) {
    const methods = [];
    await assert.rejects(deployRelease(env, { send: async (_url, { method }) => {
      methods.push(method);
      return method === 'GET' ? { status: 200, text: JSON.stringify(original) } : reply;
    } }), /Résultat non confirmé.*Aucun rejeu/);
    assert.deepEqual(methods, ['GET', 'POST']);
  }
});

test('le filtre OVH ignore uniquement le lot Carnet et conserve le blocage de publication du portail TEST', () => {
  const normalize = (text) => text.replace(/\r\n/g, '\n');
  const workflow = normalize(readFileSync('.github/workflows/deploy-ovh.yml', 'utf8'));
  // Workflow OVH de main après la PR #169. Seule la retenue DCG doit différer sur TEST.
  const baseline = normalize(execFileSync('git', ['show', 'a44bd23d621db102aa963c669ffb93333027ec8e:.github/workflows/deploy-ovh.yml'], { encoding: 'utf8' }));
  assert.match(workflow, /run: node scripts\/hold-dcg-portal-publication\.cjs --publication/);
  const filter = workflow.match(/    paths-ignore:\n(?:      - '[^'\n]+'\n)+/)[0];
  const ignored = filter.split('\n').slice(1, -1).map((line) => line.trim().slice(3, -1));
  assert.deepEqual(ignored, [
    '.github/workflows/deploy-ovh.yml', '.github/workflows/deploy-phasmo-journal-release.yml',
    'scripts/deploy-phasmo-journal-release.mjs', 'tests/deploy-phasmo-journal-release.test.mjs',
    'docs/phasmo-journal-edge-delivery.md', 'docs/manifests/phasmo-journal-edge-delivery.json',
  ]);
  const triggersOnPush = (paths) => paths.some((path) => !ignored.includes(path));
  assert.equal(triggersOnPush(ignored), false);
  assert.equal(triggersOnPush(['public/index.html']), true);
  assert.equal(triggersOnPush([...ignored, 'public/modules/phasmophobia/journal-editor.html']), true);
  assert.equal(triggersOnPush(['.github/workflows/refresh-youtube.yml']), true);
  const beforeBackup = '      - name: Tester les garde-fous des sauvegardes avant toute publication';
  const hold = [
    '      - name: Retenir le portail avant la bascule DCG coordonnée',
    '        run: node scripts/hold-dcg-portal-publication.cjs --publication',
    '',
    beforeBackup,
  ].join('\n');
  assert.ok(baseline.includes(beforeBackup));
  assert.equal(workflow, baseline.replace(beforeBackup, hold));
});

test('le workflow Edge utilise exclusivement un déclenchement manuel et un environnement dédié sérialisé', () => {
  const workflow = readFileSync('.github/workflows/deploy-phasmo-journal-release.yml', 'utf8');
  assert.match(workflow, /\non:\r?\n  workflow_dispatch:/);
  assert.doesNotMatch(workflow, /^  (?:push|pull_request|schedule|workflow_run|workflow_call):/m);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main' && github\.run_attempt == '1'/);
  assert.match(workflow, /environment: phasmo-journal-release-test/);
  assert.match(workflow, /group: phasmo-journal-release-eodtxlhnfzyapkyvvxdi\r?\n      cancel-in-progress: false/);
  assert.equal([...workflow.matchAll(/secrets\.SUPABASE_ACCESS_TOKEN/g)].length, 1);
  assert.match(workflow, /SUPABASE_ACCESS_TOKEN:[^\n]+\n        run: node scripts\/deploy-phasmo-journal-release\.mjs deploy/);
});
