const upstream = 'https://www.deadelustv.com/api/twitch-status';
const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

export async function readTwitchStatus() {
  const response = await fetch(upstream, {
    headers: { Accept: 'application/json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error('Statut Twitch indisponible');

  const status = await response.json();
  if (typeof status?.live !== 'boolean') throw new Error('Statut Twitch invalide');
  return status.live;
}

export async function onRequestGet() {
  try {
    return Response.json({ live: await readTwitchStatus() }, { headers });
  } catch {
    return Response.json({ error: 'twitch_status_unavailable' }, { status: 503, headers });
  }
}
