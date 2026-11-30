(() => {
 'use strict';
 const editors=new WeakMap();
 async function get(client){
  if(!client||!window.PhasmoOfficialClient)return null;
  const state=await client.rpc('site_phasmo_official_cutover');
  if(state.error){
   if(['42883','PGRST202'].includes(state.error.code))return null;
   throw Error('État du raccordement Phasmophobia indisponible.');
  }
  if(state.data!==true)return null;
  let editor=editors.get(client);
  if(editor){
   try{
    const fresh=await editor.context();
    if(['news','news_delete','book','book_release'].every(k=>fresh[k]===editor.caps[k]))return editor;
   }catch{/* A replaced session must reopen its own transport. */}
   editor.destroy();editors.delete(client);
  }
  editor=await window.PhasmoOfficialClient.open(client,{dedicated:false});
  editors.set(client,editor);
  return editor;
 }
 window.PhasmoOfficialSite=Object.freeze({get});
})();
