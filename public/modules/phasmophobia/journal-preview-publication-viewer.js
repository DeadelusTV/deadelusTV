'use strict';
/* Livre Phasmo V7 - lecture d'une publication de test, jamais du brouillon local.
 * Uniquement pour ?viewer=1&publication=preview sur l'origine DEV.
 * Enregistrement local interdit par l'atelier pendant cette consultation.
 */
(() => {
 const params=new URLSearchParams(location.search);
 if(params.get('viewer')!=='1'||params.get('publication')!=='preview')return;
 const element=document.getElementById('journal-publication-view-status');
 const base='https://supabase.deadelustv.com';
 const key='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk1MTAzMDYzLCJleHAiOjE5NTI3ODMwNjN9.njBxU87Atz3dzMAV0dRldOB4mmSMeU4ZltVGq3cy1EQ';
 const show=message=>{if(element)element.textContent=message;};
 async function connect(){
  if(!window.supabase?.createClient){
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.76.1';
    script.onload=()=>window.supabase?.createClient?resolve():reject(Error('Bibliothèque de connexion indisponible.'));
    script.onerror=()=>reject(Error('Connexion Supabase indisponible.'));
    document.head.append(script);
   });
  }
  return window.supabase.createClient(base,key,{auth:{
   flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true
  }});
 }
 (async () => {
  try {
   show('Vérification de la connexion administrateur…');
   const client=await connect();
   const {data,error}=await client.auth.getUser();
   if(error&&error.name!=='AuthSessionMissingError')throw Error('Impossible de vérifier la session Twitch. Réessaie dans un instant.');
   if(!data?.user||error){
    if(!element)return;
    const home=document.createElement('a');
    home.href='/#phasmophobia';
    home.target='_blank';
    home.rel='noopener noreferrer';
    home.style.color='inherit';
    home.textContent='le portail V2';
    const message=document.createElement('span');
    message.append('Ouvre ',home,' dans un autre onglet. Dans « Compte », connecte-toi avec Twitch, puis recharge cet aperçu.');
    element.replaceChildren(message);
    return;
   }
   const {data:role,error:accessError}=await client.from('phasmo_journal_admins')
    .select('enabled').eq('user_id',data.user.id).maybeSingle();
   if(accessError||role?.enabled!==true)throw Error('Cet aperçu est réservé aux administrateurs du carnet.');
   show('Chargement de la dernière publication privée…');
   const {data:published,error:readError}=await client.from('phasmo_journal_preview_publications')
    .select('payload,release_number,source_revision,published_at').eq('stage','preview').maybeSingle();
   if(readError)throw Error('Lecture de la publication refusée : '+readError.message);
   if(!published)throw Error('Aucune publication de test pour le moment. Publie une révision depuis l’éditeur.');
   if(published.payload?.version!==7)throw Error('Publication incompatible avec le carnet V7.');
   const bridge=window.PHASMO_JOURNAL_REMOTE_BRIDGE;
   if(!bridge?.importPayload)throw Error('Le moteur du carnet n’est pas disponible.');
   const media=window.PHASMO_JOURNAL_STORAGE_MEDIA;
   if(!media)throw Error('Module Storage indisponible. Actualise la page.');
   const restored=await media.restoreForEditor(published.payload,client,show);
   await bridge.importPayload(restored);
   document.documentElement.classList.add('journal-publication-ready');
   document.title='Publication de test #'+published.release_number+' · Livre Phasmophobia';
  }catch(error){
   show('Aperçu privé indisponible : '+(error?.message||'erreur inconnue'));
  }
 })();
})();
