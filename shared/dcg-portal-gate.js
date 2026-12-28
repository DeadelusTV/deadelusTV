// Seul le feu vert du portail TEST autorise l’accès. Aucun jeton utilisateur n’est relayé.
const PUBLISHABLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk1MTAzMDYzLCJleHAiOjE5NTI3ODMwNjN9.njBxU87Atz3dzMAV0dRldOB4mmSMeU4ZltVGq3cy1EQ';
const endpoint = 'https://supabase.deadelustv.com/rest/v1/rpc/dcg_portal_test_status';
export const waiting = '/dcg-attente?portail=1#tcg';
export const headers = {'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer'};
export async function allowed() {
  try {
    const response = await fetch(endpoint, {
      method:'POST', redirect:'manual', body:'{}', signal:AbortSignal.timeout(5000),
      headers:{apikey:PUBLISHABLE_KEY, Authorization:'Bearer '+PUBLISHABLE_KEY, 'Content-Type':'application/json'}
    });
    if (!response.ok) return false;
    const row = await response.json();
    return row?.scope === 'portal_test' && row.is_open === true;
  } catch { return false; }
}

export async function protectedAsset(context, document) {
  if (!await allowed()) {
    return document
      ? new Response(null,{status:303,headers:{...headers,Location:waiting}})
      : new Response(null,{status:403,headers});
  }
  const asset = await context.next();
  const response = new Response(asset.body,asset);
  response.headers.set('Cache-Control',headers['Cache-Control']);
  return response;
}
