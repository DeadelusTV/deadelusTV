// Le fichier OVH est actualisé par le workflow refresh-youtube.
const upstream = 'https://www.deadelustv.com/data/latest-youtube.json';
const channelId = 'UCTHePQHat_CYO3tqRfxLFRw';
const channelUrl = 'https://www.youtube.com/@deadelustv';

export async function onRequestGet({ request, env }) {
  const fallback = () => env.ASSETS.fetch(new URL('/data/latest-youtube.json', request.url));
  try {
    const response = await fetch(upstream, {
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(3500)
    });
    if (!response.ok) return fallback();

    const { schemaVersion, channelId: id, videoId, title, thumbnail } = await response.json();
    if (schemaVersion !== 1 || id !== channelId ||
        typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId) ||
        typeof title !== 'string' || !title.trim() ||
        typeof thumbnail !== 'string') return fallback();

    const image = new URL(thumbnail);
    if (image.origin !== 'https://i.ytimg.com' || image.username || image.password) return fallback();

    return Response.json({
      schemaVersion,
      channelId,
      channelUrl,
      source: channelUrl + '/videos',
      videoId,
      title,
      url: 'https://www.youtube.com/watch?v=' + videoId,
      thumbnail: image.href
    }, {
      headers: {
        'Cache-Control': 'public, max-age=60',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch {
    // Le fichier statique reste disponible pendant une panne du VPS.
    return fallback();
  }
}
