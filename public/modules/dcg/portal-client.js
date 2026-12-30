(() => {
 'use strict';
 const id=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
 const isCode=x=>typeof x==='string'&&/^[a-z0-9]{6}$/i.test(x)&&/[a-z]/i.test(x);
 const config=()=>window.DEADELUSTV_DCG_CONFIG;
 const fail=error=>({data:null,error:error instanceof Error?error:Error(String(error))});
 function space(row,dcgCode,route){
  if(!id(row.dcg_id)||!/^\d+$/.test(row.broadcaster_id)||typeof row.display_name!=='string')throw Error('Communauté invalide');
  const href=route==='rejoindre'?window.DCGSession.invitationHref(dcgCode||row.broadcaster_id):window.DCGSession.href(row.dcg_id,route,{dcgCode});
  return{...row,id:row.dcg_id,dcgCode,name:row.display_name,broadcasterId:row.broadcaster_id,avatar:/^https:\/\//.test(row.avatar_url||'')?row.avatar_url:'modules/dcg/assets/rules-avatar.svg',gameBase:config().gameBase,href,status:row.launched?'Ouvert':'En préparation'};
 }
 // Partager seulement le travail en cours, jamais le résultat d'une visite précédente.
 let pending=new WeakMap();
 const invalidate=()=>{pending=new WeakMap();};
 for(const event of ['deadelustv:auth-change','tcg:directory-change','hashchange','pageshow'])
  window.addEventListener(event,invalidate);
 document.addEventListener('visibilitychange',invalidate);
 function together(raw,actor,token,key,read){
  let group=pending.get(raw);
  if(!group||group.actor!==actor||group.token!==token){
   group={actor,token,reads:new Map()};
   pending.set(raw,group);
  }
  if(!group.reads.has(key)){
   const task=Promise.resolve().then(read).finally(()=>{
    group.reads.delete(key);
    if(!group.reads.size&&pending.get(raw)===group)pending.delete(raw);
   });
   group.reads.set(key,task);
  }
  return group.reads.get(key);
 }
 async function client({initialXP}={}){
  const raw=await window.DEADELUSTV_AUTH.getClient();
  async function session(){
   const {data,error}=await raw.auth.getSession();
   const actor=data?.session?.user?.id,token=data?.session?.access_token;
   if(error||!id(actor)||!token)throw Error('Connexion requise');
   return {actor,token};
  }
  async function unchanged(actor,token){
   const last=await raw.auth.getSession();
   if(last.error||last.data?.session?.user?.id!==actor||last.data?.session?.access_token!==token)throw Error('Compte ou session modifiés');
  }
  // Les écritures, l'entrée dans un DCG et les récompenses gardent leur propre vérification.
  async function own(work,parallelRead=false){
   const local=parallelRead?await session():null;
   const first=local?await together(raw,local.actor,local.token,'identity',()=>raw.auth.getUser()):await raw.auth.getUser();
   const {actor,token}=await session();
   if(first.error||first.data?.user?.id!==actor)throw Error('Connexion requise');
   if(local&&(local.actor!==actor||local.token!==token))throw Error('Compte ou session modifiés');
   const result=await work(actor,token);
   await unchanged(actor,token);
   return result;
  }
  async function routeCodes(dcgs){
   const ids=[...new Set(dcgs)];if(ids.some(dcg=>!id(dcg)))throw Error('Communauté invalide');
   const codes=new Map(),used=new Set();
   for(let i=0;i<ids.length;i+=50){
    const batch=ids.slice(i,i+50),r=await raw.rpc('tcg_dcg_route_codes',{p_dcg_ids:batch});
    if(['PGRST202','42883'].includes(r.error?.code))return new Map();
    if(r.error||!Array.isArray(r.data))throw r.error||Error('Liens DCG indisponibles');
    for(const row of r.data){
     const dcg=row?.dcg_id,code=isCode(row?.code)?row.code.toLowerCase():null;
     if(!batch.includes(dcg)||!code||codes.has(dcg)||used.has(code))throw Error('Lien DCG invalide');
     codes.set(dcg,code);used.add(code);
    }
   }
   return codes;
  }
  async function directorySpaces(rows,route){
   const codes=await routeCodes(rows.map(row=>row?.dcg_id));
   return rows.map(row=>space(row,codes.get(row.dcg_id),route));
  }
  async function portalData(actor,action,payload){
   const r=await raw.rpc('tcg_portal',{p_action:action,p_payload:payload});if(r.error)throw r.error;if(r.data?.actor_id!==actor)throw Error('Réponse étrangère');return r.data.data;
  }
  function streamerAccess(expected){
   return own(async actor=>{
    if(actor!==expected)throw Error('Compte modifié');
    const {data,error}=await raw.rpc('tcg_streamer_access');
    if(error||data?.actor_id!==actor||!['owner','eligible','not_admitted','paused'].includes(data.status))
     throw Error('Accès Streamer non vérifié');
    return data.status;
   },true);
  }
  function readMemberships(actor,token){
   return together(raw,actor,token,'memberships',()=>portalData(actor,'memberships',{}));
  }
  async function portal(action,payload={}){
   if(action==='memberships'&&!Object.keys(payload).length)return own(readMemberships,true);
   return own(actor=>portalData(actor,action,payload),action==='live');
  }
  async function memberRows(actor,token){
   let r;
   try{
    r=token?await readMemberships(actor,token):await portalData(actor,'memberships',{});
   }catch(error){
    // Sur TEST, la liste privée exige déjà une adhésion. Un nouveau Viewer
    // peut lire l'invitation publique, mais seul le serveur valide son inscription.
    if(error?.code==='42501'&&error.message==='Compte de recette Viewer non admis')return [];
    throw error;
   }
   if(!Array.isArray(r?.items)||r.items.some(row=>!id(row?.dcg_id)))throw Error('Appartenances indisponibles');
   return r.items;
  }
  async function memberships(expectedActor){
   return own(async (actor,token)=>{
    if(expectedActor&&actor!==expectedActor)throw Error('Compte modifié');
    return directorySpaces(await memberRows(actor,token));
   },true);
  }
  async function membership(dcgId,expectedActor){
   return own(async actor=>{
    if(actor!==expectedActor)return null;
    const items=await memberRows(actor);
    return items.find(row=>row.dcg_id===dcgId)??null;
   });
  }
  async function joinInvitation(dcgId,entry,expectedViewerId,isCurrent){
   if(!id(dcgId))throw Error('Invitation invalide.');

   let name='tcg_portal',args={p_action:'join',p_payload:{dcg_id:dcgId}};
   if(entry.token!=null){
    if(!id(entry.token))throw Error('Invitation invalide.');
    name='tcg_dcg_join';
    args={p_dcg_id:dcgId,p_invitation:entry.token};
   }else if(entry.code!=null){
    if(!isCode(entry.code))throw Error('Invitation invalide.');
    name='tcg_dcg_join_by_code';
    args={p_code:entry.code};
   }else if(!/^\d{1,32}$/.test(entry.channel||''))throw Error('Invitation invalide.');

   return own(async (actor,token)=>{
    if(actor!==expectedViewerId){
     const error=Error('Reconnecte-toi avec Twitch pour continuer.');
     error.code='viewer_session_unverified';
     throw error;
    }
    if(!isCurrent())throw Error('L’invitation a changé.');
    const reply=await raw.rpc(name,args).setHeader('Authorization','Bearer '+token);
    if(reply.error)throw reply.error;
    const membership=name==='tcg_portal'?reply.data?.data:reply.data;
    if(reply.data?.actor_id!==actor||membership?.actor_id!==actor||membership.dcg_id!==dcgId||membership.membership!=='active')throw Error('Inscription au DCG non confirmée.');
    if(!isCurrent())throw Error('L’invitation a changé.');
    return membership;
   });
  }
  async function scoped(dcg,name,args={}){
   return own(async actor=>{
    if(!id(dcg))throw Error('DCG explicite requis');
    const r=await raw.rpc('tcg_dcg_rpc',{p_dcg_id:dcg,p_rpc:name,p_args:args});
    if(r.error)throw r.error;
    if(r.data?.actor_id!==actor||r.data?.dcg_id!==dcg)throw Error('Réponse étrangère');
    return{data:r.data.data,error:null};
   },name==='tcg_my_boosters'||name==='tcg_my_xp'||name==='tcg_supporter_appearance');
  }
  async function rpc(name,args={}){try{
   if(name==='tcg_portal_discovery'){const r=await raw.rpc('tcg_portal_directory');if(r.error||!Array.isArray(r.data))throw r.error||Error('Annuaire indisponible');return{data:await directorySpaces(r.data,'rejoindre'),error:null};}
   if(name==='tcg_my_portal_stats')return own(async actor=>{const r=await raw.rpc('tcg_portal_stats');if(r.error||r.data?.actor_id!==actor)throw r.error||Error('Statistiques invalides');return r;});
   if(name==='dcg_my_xp'){
    // Uniquement au montage initial de l'accueil, avec les adhésions qui viennent d'être lues.
    const initial=initialXP;initialXP=null;
    return await own(async (actor,token)=>{
     if(initial&&initial.owner!==actor)throw Error('Compte modifié');
     const dcg=initial?initial.dcg:(await memberRows(actor,token))[0]?.dcg_id;
     if(!dcg)throw Object.assign(Error('Rejoins un DCG pour accéder à cette progression'),{code:'no_membership'});
     if(!initial)await unchanged(actor,token);
     return {data:await portalData(actor,'general_xp',{dcg_id:dcg}),error:null};
    },true);
   }
   if(['dcg_claim_general_xp','tcg_daily_pass_status'].includes(name)){
    const all=await own(actor=>memberRows(actor));if(!all.length)throw Object.assign(Error('Rejoins un DCG pour accéder à cette progression'),{code:'no_membership'});
    return{data:await portal(name==='dcg_claim_general_xp'?'claim_general_xp':'pass_status',{dcg_id:all[0].dcg_id,...(name==='dcg_claim_general_xp'?{level:args.p_level}:{})}),error:null};
   }
   throw Error('Lecture centrale historique interdite');
  }catch(e){return fail(e);}}
  async function invoke(name,options={}){try{
   if(name!=='tcg-daily-pass')throw Error('Transport non autorisé');
   return await own((_,token)=>raw.functions.invoke(name,{
    body:options.body??{},headers:{Authorization:'Bearer '+token}
   }));
  }catch(e){return fail(e);}}
  async function common(action,payload={}){return own(async actor=>{const r=await raw.rpc('tcg_common',{p_action:action,p_payload:payload});if(r.error||r.data?.actor_id!==actor)throw r.error||Error('Réponse étrangère');return r.data;});}
  async function inventory(query,expectedActor){
   return own(async (actor,token)=>{
    if(actor!==expectedActor)throw Error('Compte modifié');
    // La page serveur est déjà filtrée par les adhésions. Seuls les liens visibles sont utiles.
    const r=await raw.rpc('tcg_portal_inventory',query);
    if(r.error||r.data?.actor_id!==actor||!Array.isArray(r.data.items)||r.data.items.length>24)throw r.error||Error('Inventaire étranger');
    const data=r.data;
    const codes=await routeCodes(data.items.filter(item=>!item.space.common).map(item=>item.space.dcg_id));
    // La galerie entièrement vide propose la recherche uniquement aux joueurs sans DCG.
    const empty=data.total===0&&!query.p_search&&!query.p_offset;
    const registered=empty?(await memberRows(actor,token)).length>0:undefined;
    return {data,codes,registered};
   });
  }
  return Object.freeze({inventory,common,auth:raw.auth,rpc,functions:{invoke},memberships,membership,portal,joinInvitation,scoped,routeCodes,streamerAccess,raw});
 }
 // Les deux signaux de retour peuvent arriver dans n'importe quel ordre.
 // Chaque compteur démarre au premier signal, sans garder la réponse en cache.
 function watchVisibleCounter(valid,read,destroy){
  const resumeWindowMs=180;
  let last=-Infinity;
  function reset(){last=-Infinity;}
  function refresh(){
   if(!valid()){destroy();return;}
   if(document.hidden){reset();return;}
   const now=performance.now();
   if(now-last<resumeWindowMs)return;
   last=now;
   void read();
  }
  const timer=window.setInterval(refresh,60000);
  window.addEventListener('focus',refresh);
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{
   window.clearInterval(timer);
   window.removeEventListener('focus',refresh);
   window.removeEventListener('blur',reset);
   document.removeEventListener('visibilitychange',refresh);
  };
 }
 window.DCGPortal=Object.freeze({client,space,isCode,watchVisibleCounter});
})();
