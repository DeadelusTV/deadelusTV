(() => {
  'use strict';
  const validId=id=>typeof id==='string'&&/^\d{1,40}$/.test(id);
  const pollMs=60000, maxAgeMs=120000;
  function mount(host,{userId,spaces,read,isCurrent}){
    const channels=spaces.filter(space=>validId(space.broadcasterId));
    const liveUntil=new Map();
    let active=true,request=null,expiryTimer=null;
    const valid=()=>active&&host.isConnected&&!!userId&&isCurrent();

    function sync(){
      window.clearTimeout(expiryTimer);
      const now=Date.now(),show=valid()&&!document.hidden;
      let next=Infinity;
      for(const [id,until] of liveUntil){
        if(until<=now)liveUntil.delete(id);
        else next=Math.min(next,until);
      }
      for(const node of host.querySelectorAll('[data-portal-live]'))node.hidden=!(show&&liveUntil.has(node.dataset.portalLive));
      if(show&&next<Infinity)expiryTimer=window.setTimeout(sync,next-now);
    }
    function cancelRead(){
      if(request)window.clearTimeout(request.timer);
      request=null;
    }
    async function refresh(){
      if(!valid()||document.hidden||request||!channels.length)return;
      const started=Date.now(),current={pending:new Set(channels)};
      request=current;
      current.timer=window.setTimeout(()=>{
        if(request!==current)return;
        for(const space of current.pending)liveUntil.delete(space.broadcasterId);
        request=null;
        sync();
      },8000);
      try{
        await Promise.all(channels.map(async space=>{
          let until=0;
          try{
            const r=await read(space);
            if(r.dcg_id===space.id&&r.broadcaster_id===space.broadcasterId&&r.online===true){
              // Le délai de deux minutes part de la mesure Twitch, jamais du retour sur l'onglet.
              until=r.checked_at===undefined?started+pollMs:Math.min(started,Date.parse(r.checked_at))+maxAgeMs;
            }
          }catch{ /* Statut inconnu pour cette chaîne uniquement. */ }
          if(request!==current||!valid())return;
          current.pending.delete(space);
          if(until>Date.now())liveUntil.set(space.broadcasterId,until);
          else liveUntil.delete(space.broadcasterId);
          sync();
        }));
      }finally{
        if(request===current)cancelRead();
      }
    }
    const focus=()=>{if(valid())void refresh();else destroy();};
    const visibility=()=>{
      if(!valid()){destroy();return;}
      if(document.hidden)cancelRead();
      // Restaurer le badge encore fiable avant d'attendre la réponse réseau.
      sync();
      if(!document.hidden)void refresh();
    };
    const timer=window.setInterval(focus,pollMs);
    function destroy(){
      if(!active)return;
      active=false;cancelRead();liveUntil.clear();sync();window.clearInterval(timer);
      window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',visibility);
    }
    window.addEventListener('focus',focus);document.addEventListener('visibilitychange',visibility);
    sync();void refresh();
    return Object.freeze({sync,refresh,destroy});
  }
  window.DCGPortalLive=Object.freeze({mount});
})();
