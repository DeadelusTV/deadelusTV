import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { watch, reserve } from '../ops/youtube-watch/watch.mjs';

const hour = Date.parse('2026-12-28T15:00:00Z');
const at = m => hour + m * 60_000;
const success = {
  head_branch: 'main', event: 'schedule', created_at: new Date(at(47)).toISOString(),
  status: 'completed', conclusion: 'success',
};
const relay = { ...success, event: 'workflow_dispatch', display_title: 'YouTube / watch' };

function setup(runs = [], post = () => new Response(null, { status: 204 })) {
  const calls = [];
  const memory = new Map();
  let chain = Promise.resolve();
  const storage = {
    transaction(fn) {
      chain = chain.then(() => fn({
        get: key => memory.get(key),
        put: (key, value) => memory.set(key, value),
      }));
      return chain;
    },
  };
  const options = {
    token: 'fictif', claim: key => reserve(storage, key),
    request: async (url, init) => {
      calls.push({ url, ...init });
      return init.method === 'POST' ? post() :
        Response.json({ total_count: runs.length, workflow_runs: runs });
    },
  };
  return {
    calls, posts: () => calls.filter(c => c.method === 'POST'),
    run: (m = 52, opts = {}) => watch(at(m), { ...options, now: () => at(m), ...opts }),
  };
}

test('absence à 52, une seule demande watch sur main puis confirmation à 57', async () => {
  const runs = [];
  const s = setup(runs);
  assert.match(await s.run(), /transmise/);
  const [get, post] = s.calls;
  const url = new URL(get.url);
  assert.equal(url.searchParams.get('branch'), 'main');
  assert.equal(url.searchParams.get('created'), '>=2026-12-28T15:47:00Z');
  assert.equal(post.url, 'https://api.github.com/repos/DeadelusTV/deadelusTV/actions/workflows/refresh-youtube.yml/dispatches');
  assert.deepEqual(JSON.parse(post.body), { ref: 'main', inputs: { operation: 'watch' } });
  assert.equal(post.redirect, 'manual');
  assert.equal(post.headers.Authorization, 'Bearer fictif');
  runs.push({ ...relay, created_at: new Date(at(52)).toISOString() });
  assert.match(await s.run(57), /réussi/);
  assert.equal(s.posts().length, 1);
});

test('API GitHub avec un reçu HTTP 200', async () => {
  const s = setup([], () => Response.json({ workflow_run_id: 123 }));
  assert.match(await s.run(), /transmise/);
});

for (const status of ['completed', 'queued', 'in_progress', 'waiting', 'pending', 'requested']) {
  test('aucune relance pour un contrôle ' + status, async () => {
    const s = setup([{ ...success, status }]);
    await s.run();
    if (status === 'completed') await s.run(57);
    else await assert.rejects(s.run(57), /non confirmé/);
    assert.equal(s.posts().length, 0);
  });
}

test('un audit manuel, une autre branche et les anciennes heures ne comptent pas', async () => {
  const s = setup([{ ...relay, display_title: 'YouTube / audit' },
    { ...relay, head_branch: 'test' }, { ...success, created_at: new Date(at(46)).toISOString() }]);
  await s.run();
  assert.equal(s.posts().length, 1);
});

test('un échec GitHub peut déjà avoir déclenché le secours', async () => {
  const s = setup([{ ...success, conclusion: 'failure' }]);
  await assert.rejects(s.run(), /sans succès/);
  assert.equal(s.posts().length, 0);
});

test('pas de deuxième envoi si deux invocations arrivent ensemble ou après redémarrage', async () => {
  const s = setup();
  await Promise.all([s.run(), s.run(), s.run()]);
  assert.equal(s.posts().length, 1);
  await s.run(112);
  await s.run(52);
  assert.equal(s.posts().length, 2);
});

test('réponse du POST perdue, échec visible et aucun renvoi', async () => {
  const s = setup([], () => { throw new Error('confidentiel'); });
  await assert.rejects(s.run(), /incertain, aucun renvoi$/);
  await s.run();
  await assert.rejects(s.run(57), /non confirmé/);
  assert.equal(s.posts().length, 1);
});

test('créneau 57 sans trace, événement en retard ou hors créneau', async () => {
  const s = setup();
  await assert.rejects(s.run(57), /non confirmé/);
  for (const m of [17, 47, 53]) await assert.rejects(s.run(m), /hors délai/);
  await assert.rejects(s.run(52, { now: () => at(57) }), /hors délai/);
  await assert.rejects(s.run(57, { now: () => at(60) }), /hors délai/);
  assert.equal(s.posts().length, 0);
});

test('lecture lente en fin de fenêtre, aucun envoi tardif', async () => {
  const s = setup();
  let t = at(52);
  await assert.rejects(s.run(52, { now: () => t, claim: async () => { t = at(57); return true; } }), /dépassé/);
  assert.equal(s.posts().length, 0);
});

test('réponses incomplètes, refus, erreur réseau ou absence de secret', async () => {
  const s = setup();
  await assert.rejects(s.run(52, { token: '' }), /absente/);
  for (const request of [
    () => Response.json({ total_count: 2, workflow_runs: [] }),
    () => Response.json({ total_count: 1, workflow_runs: [{}] }),
    () => new Response('fictif', { status: 403 }),
    () => new Response(null, { status: 302 }),
    () => new Response('fictif'),
    () => { throw new Error('fictif'); },
  ]) await assert.rejects(s.run(52, { request }), e => !e.message.includes('fictif'));
  assert.equal(s.posts().length, 0);
});

test('refus de GitHub lors du déclenchement, aucun second POST', async () => {
  const s = setup([], () => new Response(null, { status: 422 }));
  await assert.rejects(s.run(), /HTTP 422/);
  await s.run();
  assert.equal(s.posts().length, 1);
});

test('la configuration ne donne aucune entrée publique et cible uniquement la surveillance', () => {
  const config = JSON.parse(readFileSync('ops/youtube-watch/wrangler.jsonc', 'utf8'));
  assert.deepEqual(config.triggers.crons, ['52,57 * * * *']);
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.routes, undefined);
  const workflow = readFileSync('.github/workflows/refresh-youtube.yml', 'utf8');
  assert.match(workflow, /run-name: YouTube \/ .*'watch' \|\| inputs.operation/);
  assert.match(workflow, /^          - watch\r?$/m);
  assert.match(workflow, /^  queue: max\r?$/m);
  assert.match(workflow, /group: ovh-deadelustv-accueil/);
  assert.doesNotMatch(workflow, /YOUTUBE_ACTIONS_TOKEN/);
});

// Exercer seulement la décision de surveillance du YAML. Aucune clé, commande
// distante ou publication possible. Toutes les commandes externes sont exclues.
for (const [scenario, expected] of [
  ['healthy', []],
  ['late', ['alert=true', 'fallback=true']],
  ['disabled', ['fallback=true']],
]) {
  test('décision GitHub hors réseau / ' + scenario, () => {
    const yaml = readFileSync('.github/workflows/refresh-youtube.yml', 'utf8');
    const branch = yaml.match(/^ +watch\)\r?\n([\s\S]*?)^ +;;/m)?.[1];
    assert.ok(branch?.includes('health < scripts/home_videos.py'));
    const script = [
      'set -euo pipefail', 'PATH=/nonexistent',
      'remote=(simuler)',
      'simuler() {',
      '  case "$1" in',
      '    test) [[ "$SCENARIO" != disabled ]] ;;',
      '    python3) [[ "$*" == "python3 -I -B - health" ]] || exit 91',
      '             [[ "$SCENARIO" == healthy ]] ;;',
      '    *) exit 92 ;;',
      '  esac',
      '}',
      branch.replaceAll('\r', '').replaceAll('>> "$GITHUB_OUTPUT"', '>&1'),
    ].join('\n');
    const bash = process.platform === 'win32' ?
      process.env.ProgramFiles + '/Git/bin/bash.exe' : '/bin/bash';
    const r = spawnSync(bash, ['--noprofile', '--norc', '-s'], {
      input: script, encoding: 'utf8', timeout: 5000,
      env: { SCENARIO: scenario, SystemRoot: process.env.SystemRoot },
    });
    assert.equal(r.status, 0, r.stderr || r.error?.message);
    assert.deepEqual(r.stdout.match(/(?:alert|fallback)=true/g) ?? [], expected);
  });
}
