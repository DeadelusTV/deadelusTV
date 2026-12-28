const workflow = 'https://api.github.com/repos/DeadelusTV/deadelusTV/actions/workflows/refresh-youtube.yml';
const minute = 60_000;

export function reserve(storage, hour) {
  return storage.transaction(async tx => {
    const previous = await tx.get('hour');
    if (previous !== undefined && previous >= hour) return false;
    await tx.put('hour', hour);
    return true;
  });
}

async function github(request, token, url, body) {
  const headers = {
    'User-Agent': 'deadelustv-youtube-watch',
    Accept: 'application/vnd.github+json',
    Authorization: 'Bearer ' + token,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (body) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await request(url, {
      method: body ? 'POST' : 'GET', headers, redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error(body ? 'Envoi GitHub incertain, aucun renvoi' : 'Lecture GitHub indisponible');
  }
  if (body && [200, 204].includes(response.status)) return;
  if (body || response.status !== 200) throw new Error('GitHub HTTP ' + response.status);
  try {
    return await response.json();
  } catch {
    throw new Error('Réponse GitHub illisible');
  }
}

export async function watch(time, { token, claim, request = fetch, now = Date.now }) {
  const slot = new Date(time);
  const check = slot.getUTCMinutes();
  const hour = slot.setUTCMinutes(0, 0, 0);
  const start = hour + 47 * minute;
  // Une invocation livrée tardivement ne rattrape jamais une heure passée.
  if (![52, 57].includes(check) || time > now() || now() >= hour + 60 * minute ||
      (check === 52 && now() >= hour + 57 * minute)) {
    throw new Error('Créneau YouTube hors délai');
  }
  if (!token?.trim()) throw new Error('Autorisation GitHub absente');
  const params = new URLSearchParams({
    branch: 'main', created: '>=' + new Date(start).toISOString().slice(0, 19) + 'Z', per_page: '100',
  });
  const result = await github(request, token, workflow + '/runs?' + params);
  const runs = result?.workflow_runs;
  if (!Array.isArray(runs) || result.total_count !== runs.length ||
      runs.some(run => !run?.event || !run.status || !run.head_branch ||
        !Number.isFinite(Date.parse(run.created_at)) ||
        (run.event === 'workflow_dispatch' && !run.display_title))) {
    throw new Error('Historique GitHub incomplet');
  }
  const matches = runs.filter(run =>
    run.head_branch === 'main' && Date.parse(run.created_at) >= start &&
    Date.parse(run.created_at) < hour + 60 * minute &&
    (run.event === 'schedule' ||
      (run.event === 'workflow_dispatch' && run.display_title === 'YouTube / watch')));
  if (matches.some(run => run.status === 'completed' && run.conclusion === 'success')) {
    return 'contrôle réussi';
  }
  // Un échec peut déjà avoir déclenché la collecte de secours et son alerte.
  if (matches.some(run => run.status === 'completed')) {
    throw new Error('Contrôle GitHub terminé sans succès, vérifier Actions');
  }
  if (check === 57) throw new Error('Contrôle horaire non confirmé à la minute 57');
  if (matches.length) return 'contrôle déjà en attente ou en cours';

  // Réserver avant le POST. Une réponse perdue ne vaut pas autorisation de renvoyer.
  if (!(await claim(hour))) return 'demande déjà réservée';
  if (now() >= hour + 57 * minute) throw new Error('Créneau YouTube dépassé avant envoi');
  await github(request, token, workflow + '/dispatches', { ref: 'main', inputs: { operation: 'watch' } });
  return 'demande transmise, résultat à vérifier à la minute 57';
}
