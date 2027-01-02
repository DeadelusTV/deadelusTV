// ADR-14. Les deux modes partagent les mêmes contrôles HTTP.
import {createServer} from 'node:http';

const portal = 'portal_official';
const modulePath = '/modules/dcg/portal.js';
const instant = n => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000;
const waiting = '/dcg-attente?portail=1#tcg';

// Aucune session ni requête de l'internaute n'entre dans ce contrat.
// Une date, même passée, ne vaut jamais autorisation.
async function status(scope, read) {
  if (read) {
    const signal = AbortSignal.timeout(2000);
    try {
      const row = await Promise.race([
        read(signal),
        new Promise(resolve=>signal.addEventListener('abort',()=>resolve(null),{once:true}))
      ]);
      if (!signal.aborted && row?.scope === scope && typeof row.is_open === 'boolean' &&
          (row.reveal_ms == null || instant(row.reveal_ms)) &&
          (row.server_ms === undefined || instant(row.server_ms))) {
        return {scope,is_open:row.is_open,server_ms:row.server_ms ?? Date.now(),reveal_ms:row.reveal_ms ?? null};
      }
    } catch { /* Fermé si la lecture échoue. */ }
  }
  return {scope,is_open:false,server_ms:Date.now(),reveal_ms:null};
}

// Pas de module de jeu, de reprise de session ou de lecteur distant.
export function createClosedServer(addresses,waitingFiles) {
  return portalHttp(addresses,waitingFiles);
}

export function portalHttp({site, game, supabase},files,readStatus,readPreview) {
  const host = new URL(site).host;
  const pending = new Map();
  function state(scope) {
    if (!pending.has(scope)) pending.set(scope,status(scope,scope === portal ? readStatus : readPreview)
      .finally(()=>pending.delete(scope)));
    return pending.get(scope);
  }
  const sessionPolicy = [
    "default-src 'none'", "script-src 'self' https://cdn.jsdelivr.net", 'connect-src '+supabase,
    "style-src 'unsafe-inline'", 'frame-ancestors '+game, 'form-action '+game, "base-uri 'none'"
  ].join('; ');
  async function serve(req,res) {
    const send = (code,body,headers={}) => {
      res.writeHead(code,headers);
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    if (req.headersDistinct.host?.length !== 1 || req.headers.host !== host) return send(421);
    if (!['GET','HEAD'].includes(req.method)) return send(405,null,{Allow:'GET, HEAD'});
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0)) return send(400);
    if (req.headers.origin && req.headers.origin !== site && req.headers.origin !== game) return send(403);
    const path = req.url.split('?',1)[0];
    if (!/^\/[a-z0-9._/-]*$/i.test(path) || path.includes('//') || path.includes('/.')) return send(400);
    if (req.url === '/_internal/health') return send(204);
    if (path === '/api/dcg-portal' || path === '/api/dcg-repetition') {
      const row = await state(path === '/api/dcg-portal' ? portal : 'preview');
      return send(200,JSON.stringify(row),{'Content-Type':'application/json; charset=utf-8'});
    }
    const session = /^\/dcg-session(?:\.html)?\/?$/.test(path);
    const wait = /^\/dcg-attente(?:\.html)?\/?$/.test(path);
    if (path === modulePath || session) {
      if (!(await state(portal)).is_open) {
        return session ? send(303,null,{Location:waiting}) : send(403);
      }
    }
    if ((wait || session) && path.endsWith('/')) {
      // Les ressources HTML ont des chemins relatifs. Conserver le fragment
      // côté navigateur et seulement le sélecteur d'attente reconnu.
      const suffix = wait && req.url === path+'?portail=1' ? '?portail=1' : '';
      return send(307,null,{Location:(wait ? '/dcg-attente' : '/dcg-session')+suffix});
    }
    const file = session ? '/dcg-session.html' : wait ? '/dcg-attente.html' : path;
    const data = files.get(file);
    if (!data) return send(404);
    const headers = {
      'Content-Length':String(data.length),
      'Content-Type':file.endsWith('.html') ? 'text/html; charset=utf-8' :
        file.endsWith('.webp') ? 'image/webp' : file.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8'
    };
    if (session) {
      headers['Content-Security-Policy'] = sessionPolicy;
      headers['Referrer-Policy'] = 'strict-origin';
    }
    if (wait) {
      headers['Content-Security-Policy'] = "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
    }
    return send(200,data,headers);
  }

  return createServer({requestTimeout:10000,headersTimeout:8000,maxHeaderSize:32768},(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    serve(req,res).catch(()=>{
      if (res.headersSent) return res.destroy();
      res.writeHead(500).end();
    });
  });
}
