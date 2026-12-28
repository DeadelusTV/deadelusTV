import {allowed,headers} from '../../shared/dcg-portal-gate.js';
export async function onRequest() {
  return Response.json({is_open:await allowed()}, {headers});
}
