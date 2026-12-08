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
 async function client(){
  const raw=await window.DEADELUSTV_AUTH.getClient();
  async function own(work){const first=await raw.auth.getUser(),s=await raw.auth.getSession(),actor=first.data?.user?.id,token=s.data?.session?.access_token;
   if(first.error||s.error||!id(actor)||!token||s.data.session.user.id!==actor)throw Error('Connexion requise');
   const result=await work(actor,token),last=await raw.auth.getSession();
   if(last.error||last.data?.session?.user?.id!==actor||last.data?.session?.access_token!==token)throw Error('Compte ou session modifiés');return result;}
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
  async function portal(action,payload={}){return own(actor=>portalData(actor,action,payload));}
  async function memberRows(actor){
   const r=await portalData(actor,'memberships',{});
   if(!Array.isArray(r?.items)||r.items.some(row=>!id(row?.dcg_id)))throw Error('Appartenances indisponibles');
   return r.items;
  }
  async function memberships(){return own(async actor=>directorySpaces(await memberRows(actor)));}
  async function joinInvitation(dcgId,entry,rules,expectedViewerId,isCurrent){
   const {version,accepted}=rules;
   if(!id(dcgId)||!Number.isInteger(version)||version<1)throw Error('Invitation ou règlement invalide.');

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
    const authorization='Bearer '+token;
    if(accepted!==true){
     const reply=await raw.rpc('tcg_accept_rule',{p_audience:'viewer',p_version:version}).setHeader('Authorization',authorization);
     if(reply.error)throw reply.error;
     if(reply.data?.ok!==true||reply.data.audience!=='viewer'||reply.data.version!==version)throw Error('Acceptation du règlement non confirmée.');
    }
    if(!isCurrent())throw Error('L’invitation a changé.');
    const reply=await raw.rpc(name,args).setHeader('Authorization',authorization);
    if(reply.error)throw reply.error;
    const membership=name==='tcg_portal'?reply.data?.data:reply.data;
    if(reply.data?.actor_id!==actor||membership?.actor_id!==actor||membership.dcg_id!==dcgId||membership.membership!=='active')throw Error('Inscription au DCG non confirmée.');
    if(!isCurrent())throw Error('L’invitation a changé.');
    return membership;
   });
  }
  async function scoped(dcg,name,args={}){return own(async actor=>{if(!id(dcg))throw Error('DCG explicite requis');const r=await raw.rpc('tcg_dcg_rpc',{p_dcg_id:dcg,p_rpc:name,p_args:args});if(r.error)throw r.error;if(r.data?.actor_id!==actor||r.data?.dcg_id!==dcg)throw Error('Réponse étrangère');return{data:r.data.data,error:null};});}
  async function rpc(name,args={}){try{
   if(name==='tcg_portal_discovery'){const r=await raw.rpc('tcg_portal_directory');if(r.error||!Array.isArray(r.data))throw r.error||Error('Annuaire indisponible');return{data:await directorySpaces(r.data,'rejoindre'),error:null};}
   if(name==='tcg_my_portal_stats')return own(async actor=>{const r=await raw.rpc('tcg_portal_stats');if(r.error||r.data?.actor_id!==actor)throw r.error||Error('Statistiques invalides');return r;});
   if(['dcg_my_xp','dcg_claim_general_xp','tcg_daily_pass_status'].includes(name)){
    const all=await own(memberRows);if(!all.length)throw Error('Rejoins un DCG pour accéder à cette progression');
    return{data:await portal(name==='dcg_my_xp'?'general_xp':name==='dcg_claim_general_xp'?'claim_general_xp':'pass_status',{dcg_id:all[0].dcg_id,...(name==='dcg_claim_general_xp'?{level:args.p_level}:{})}),error:null};
   }
   throw Error('Lecture centrale historique interdite');
  }catch(e){return fail(e);}}
  async function invoke(name,options={}){try{
   if(name!=='tcg-daily-pass')throw Error('Transport non autorisé');
   const all=await own(memberRows);if(!all.length)throw Error('Aucune inscription éligible');
   const b=options.body||{},action=b.action||'visit';
   return await own(async actor=>{const r=await raw.functions.invoke('tcg-dcg-portal',{body:{action,dcg_id:all[0].dcg_id,payload:Object.fromEntries(Object.entries(b).filter(([k])=>k!=='action'))}});if(r.error)throw r.error;if(r.data?.actor_id!==actor)throw Error('Réponse étrangère');return{data:r.data.data,error:null};});
  }catch(e){return fail(e);}}
  async function common(action,payload={}){return own(async actor=>{const r=await raw.rpc('tcg_common',{p_action:action,p_payload:payload});if(r.error||r.data?.actor_id!==actor)throw r.error||Error('Réponse étrangère');return r.data;});}
  async function inventory(query){return own(async actor=>{const r=await raw.rpc('tcg_portal_inventory',query);if(r.error||r.data?.actor_id!==actor||!Array.isArray(r.data.items))throw r.error||Error('Inventaire étranger');return r.data;});}
  async function admin(action,payload={},request){return own(async actor=>{const r=await raw.rpc(action==='state'?'tcg_common_admin':'tcg_common_admin_save',action==='state'?{p_action:action,p_payload:payload}:{p_action:action,p_payload:payload,p_request_id:request});if(r.error||r.data?.actor_id!==actor)throw r.error||Error('Réponse centrale étrangère');return r.data;});}
  return Object.freeze({admin,inventory,common,auth:raw.auth,rpc,functions:{invoke},memberships,portal,joinInvitation,scoped,routeCodes,raw});
 }
 window.DCGPortal=Object.freeze({client,space,isCode});
})();
