// Relais de lecture du statut public du site OVH, sans compte joueur ni secret.
// Seule la chaîne actuellement raccordée est connue de l'API historique.
import { readTwitchStatus } from './twitch-status.js';

const OWNER='99977368';
const response=(statuses,status=200,ttl=0)=>new Response(JSON.stringify({statuses}),{
  status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':ttl?'public, max-age='+ttl:'no-store','X-Content-Type-Options':'nosniff'}
});
export async function onRequestGet({request}){
  const url=new URL(request.url),ids=url.searchParams.getAll('broadcaster_id');
  if(!ids.length||ids.length>100||ids.some(id=>!/^\d{1,40}$/.test(id)))return response({},400);
  if(!ids.includes(OWNER))return response({}); // Inconnu, jamais assimilé à un live.
  const key=new Request(new URL('/api/dcg-live-status?broadcaster_id='+OWNER,url));
  const cache=globalThis.caches?.default;
  try{const hit=await cache?.match(key);if(hit)return hit;}catch{/* Cache facultatif. */}
  try{
    const result=response({[OWNER]:await readTwitchStatus()},200,15);
    try{await cache?.put(key,result.clone());}catch{/* Le statut reste exploitable sans cache. */}
    return result;
  }catch{return response({},503);}
}
