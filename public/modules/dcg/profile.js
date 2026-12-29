/* Profil du portail : lecture de ses constellations et cartes, sans action de jeu. */
(() => {
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl=value=>{try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:'';}catch{return '';}};
  const ranks={1:'Commun',2:'Peu commun',3:'Rare',4:'Épique',5:'Légendaire',6:'Exclusive'};
  const finishes={normal:'Normale',gold:'Dorée',holo:'Stellar','holo-gold':'Lunar',ultimate:'Galactique','black-diamond':'Singularité'};
  const sorts={name:'Alphabétique',number:'Numéro de carte',rarity:'Rareté',collection:'Collection',streamer:'Streamer'};
  const collator=new Intl.Collator('fr',{numeric:true,sensitivity:'base'});
  const positive=value=>Number.isSafeInteger(value)&&value>0;
  const numberOf=item=>positive(item.display.catalogue_number)?item.display.catalogue_number:null;
  const variant=card=>JSON.stringify([card.model_id,card.finish||'normal',card.rarity_level,card.star_count||0,card.is_first===true]);
  let host=null,state=null,generation=0,request=0,trigger=null;
  const gameUrl=(space,path,options={})=>window.DCGSession.href(space.id,path,{...options,dcgCode:space.dcgCode});
  const valid=(run,owner)=>host?.isConnected&&generation===run&&state?.owner===owner;
  const blank=copy=>'<p class="portal-empty" role="status">'+copy+'</p>';
  const cardView=(card,space,large=false)=>'<tcg-card '+(space.common?'':'data-supporter-dcg="'+esc(space.id)+'" ')+(large?'aura ':'hover="external" ')+'model-id="'+esc(card.model_id||'')+'" '+'family="'+esc(card.family||'classic')+'" name="'+esc(card.name)+'" collection="'+esc(card.collection)+'" rarity="'+esc(ranks[card.rarity_level]||'Commun')+'" finish="'+esc(card.finish||'normal')+'" subtitle="'+esc(card.subtitle||'')+'" stars="'+Math.max(0,Math.min(6,Number(card.star_count)||0))+'" first="'+(card.is_first===true)+'" stats="false" image-framing="'+esc(JSON.stringify(card.image_framing||{}))+'" '+(safeUrl(card.image_url)?'image="'+esc(safeUrl(card.image_url))+'"':'placeholder="viewer"')+'></tcg-card>';
  function portrait(space){
    const src=safeUrl(space.avatar);
    return !space.common&&src.startsWith('https://')
      ? '<img data-profile-portrait src="'+esc(src)+'" alt="" referrerpolicy="no-referrer">' : '';
  }
  function thumbnail(item,index){
    const {display:card,space,quantity}=item;
    const label=['Voir '+card.name,card.collection,quantity+(quantity>1?' exemplaires':' exemplaire'),
      numberOf(item)?'N° '+numberOf(item):'',space.name,ranks[card.rarity_level],
      finishes[card.finish]||card.finish,card.is_first?'First':''].filter(Boolean).join(' · ');
    const initial=Array.from(space.name.trim())[0]||'✦';
    return `<article class="portal-owned-card"><button class="portal-owned-open" type="button" data-profile-open="${index}" aria-label="${esc(label)}">
      <span class="portal-card-mini" aria-hidden="true">${cardView(card,space)}
        <span class="portal-owned-avatar" title="${esc(space.name)}" aria-hidden="true"><span>${space.common?'✦':esc(initial.toLocaleUpperCase('fr'))}</span>${portrait(space)}</span>
        ${quantity>=2?'<span class="portal-owned-quantity" aria-hidden="true">×'+esc(quantity)+'</span>':''}
      </span>
    </button></article>`;
  }
  function preview(card,space){
    const back=space.common?safeUrl(window.DCGCommon?.backUrl(space.id)):'';
    const artwork=back.startsWith('https://')?'<img class="portal-common-back" src="'+esc(back)+'" alt="" referrerpolicy="no-referrer">':portrait(space);
    return `<button type="button" class="portal-card-large" data-profile-flip aria-pressed="false" aria-labelledby="profile-flip-action profile-card-title profile-card-collection">
      <span class="portal-flip-label"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10a8 8 0 0 1 14-3l2 3m0-6v6h-6M20 14a8 8 0 0 1-14 3l-2-3m0 6v-6h6"/></svg><span id="profile-flip-action">Voir le dos</span></span>
      <span class="portal-card-turn">
        <span class="portal-card-front" aria-hidden="false">${cardView(card,space,true)}</span>
        <span class="portal-card-back" aria-hidden="true">${artwork}</span>
      </span>
    </button>`;
  }
  function flip(button){
    const back=button.getAttribute('aria-pressed')!=='true';
    button.setAttribute('aria-pressed',String(back));
    button.querySelector('#profile-flip-action').textContent=back?'Voir le recto':'Voir le dos';
    button.querySelector('.portal-card-front').setAttribute('aria-hidden',String(back));
    button.querySelector('.portal-card-back').setAttribute('aria-hidden',String(!back));
  }
  function onImageError(event){
    if(event.target.matches('img[data-profile-portrait],img.portal-common-back'))event.target.remove();
  }
  function dialog(){return '<dialog class="portal-card-dialog" data-profile-dialog aria-labelledby="profile-card-title"><button type="button" class="portal-dialog-close" data-profile-close aria-label="Fermer l’aperçu">×</button><div data-profile-card-body></div></dialog>';}
  function close(restore=true){const saved=trigger;trigger=null;const modal=host?.querySelector('[data-profile-dialog]');if(modal?.open)modal.close();if(restore&&saved?.isConnected)saved.focus();}
  function open(index,button){
    const item=state?.items[index];if(!item||state.loading)return;
    const card=item.display,space=item.space,modal=host.querySelector('[data-profile-dialog]'),body=host.querySelector('[data-profile-card-body]');
    const destination=space.common?location.origin+'/#tcg/collections-communes':gameUrl(space,'constellation',{possession:'owned',collection:card.collection_id});
    trigger=button;
    const action=space.common?'Voir mes collections communes':'Aller voir ma carte sur le DCG de '+space.name;
    body.innerHTML=`<div class="portal-card-detail">${preview(card,space)}<div>
      <span class="overline">${esc(space.name)}</span><h2 id="profile-card-title">${esc(card.name)}</h2>
      <dl>
        ${numberOf(item)?'<div><dt>Numéro</dt><dd>N° '+numberOf(item)+'</dd></div>':''}
        <div><dt>Collection</dt><dd id="profile-card-collection">${esc(card.collection)}</dd></div>
        <div><dt>Rareté</dt><dd>${esc(ranks[card.rarity_level]||'Commun')}</dd></div>
        <div><dt>Finition</dt><dd>${esc(finishes[card.finish]||card.finish)}</dd></div>
        <div><dt>Exemplaires possédés</dt><dd>${esc(item.quantity)}${card.is_first?' · First':''}</dd></div>
      </dl>
      <a class="button-primary" href="${esc(destination)}">${esc(action)}</a>
    </div></div>`;
    modal.showModal();
  }
  function filters(){return '<form class="portal-profile-filters" data-profile-search-form role="search"><label>Rechercher une carte<input type="search" maxlength="80" name="search" data-profile-search value="'+esc(state.search)+'" placeholder="Nom ou collection…"></label><button class="button-outline" type="submit" '+(state.loading?'disabled':'')+'>Rechercher</button><label>Trier par<select data-profile-sort '+(state.loading?'disabled':'')+'>'+Object.entries(sorts).map(([value,label])=>'<option value="'+value+'"'+(state.sort===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label><label>Ordre<select data-profile-direction '+(state.loading?'disabled':'')+'><option value="asc"'+(state.direction==='asc'?' selected':'')+'>Croissant</option><option value="desc"'+(state.direction==='desc'?' selected':'')+'>Décroissant</option></select></label></form>';}
  function emptyProfile(message){
    const action=state.registered?'':'<button type="button" class="button-primary" data-portal-search-open aria-haspopup="dialog">Rechercher un streamer</button>';
    return '<div class="panel portal-profile-empty">'+blank(message)+action+'</div>';
  }
  function paintCards(){
    if(!state.total&&!state.search&&!state.offset){
      host.innerHTML=emptyProfile('Tu ne possèdes pas encore de carte.');
      return;
    }
    // Garder les champs en place pendant la lecture de la page suivante.
    if(!host.querySelector('[data-profile-results]')){
      host.innerHTML=filters()+'<p class="portal-owned-count" role="status"></p><div data-profile-results></div>'+dialog();
    }
    const results=host.querySelector('[data-profile-results]');
    const count=host.querySelector('.portal-owned-count');
    const paged=state.offset>0||state.next!==null;
    const page=Math.floor(state.offset/24)+1;
    const versions=state.total+(state.total>1?' versions':' version');
    const copies=state.totalCopies+(state.totalCopies>1?' exemplaires possédés':' exemplaire possédé');
    count.hidden=state.total===0;
    count.textContent=(paged?'Page '+page+' · ':'')+versions+' · '+copies;
    const cards=state.items.map(thumbnail).join('');
    const empty=state.search
      ? '<div class="panel portal-profile-empty">'+blank('Aucune carte possédée ne correspond à cette recherche.')+
        '<button class="button-outline" type="button" data-profile-reset>Effacer la recherche</button></div>'
      : blank('Il n’y a plus de cartes sur cette page.');
    const pages=paged?'<nav class="portal-owned-pages" aria-label="Pages des cartes possédées">'+
      '<button class="button-outline" type="button" data-profile-page="previous" '+(!state.offset?'disabled':'')+'>← Précédente</button>'+
      '<span>Page '+page+'</span><button class="button-outline" type="button" data-profile-page="next" '+(state.next===null?'disabled':'')+'>Suivante →</button></nav>':'';
    results.innerHTML=(cards?'<div class="portal-owned-grid">'+cards+'</div>':empty)+pages;
    results.removeAttribute('inert');
    for(const field of host.querySelectorAll('.portal-profile-filters :is(button,select)'))field.disabled=false;
  }
  function paint(){
    if(!host||!state)return;
    close(false);
    if(state.loading){
      const results=host.querySelector('[data-profile-results]');
      if(!results){host.innerHTML=blank('Recherche de tes constellations…');return;}
      const count=host.querySelector('.portal-owned-count');
      count.hidden=false;
      count.textContent='Chargement des cartes…';
      results.setAttribute('inert','');
      for(const field of host.querySelectorAll('.portal-profile-filters :is(button,select)'))field.disabled=true;
      return;
    }
    if(state.error){host.innerHTML=blank('Impossible de charger tes constellations pour le moment.')+'<button class="button-outline" type="button" data-profile-retry>Réessayer</button>';return;}
    if(state.view==='constellations'){
      const spaces=state.spaces.map(space=>{
        // Préférer une coupure entre deux mots du pseudo, sans changer son texte.
        const name=esc(space.name).replace(/(\p{Ll})(?=\p{Lu})/gu,'$1<wbr>');
        const manage=space.owner?'<button class="button-outline" data-profile-list="'+esc(space.id)+'" data-listed="'+space.listed+'">'+
          (space.listed?'Masquer de l’annuaire':'Afficher dans l’annuaire')+'</button>':'';
        return '<article class="portal-account-space"><img src="'+esc(space.avatar)+'" width="70" height="70" alt="">'+
          '<div><h2>'+name+'</h2><p>'+esc(space.status)+'</p></div><div class="portal-account-actions">'+
          '<a class="button-primary" href="'+esc(gameUrl(space,'constellation'))+'">Voir ma constellation →</a>'+
          '<a class="button-outline" href="'+esc(gameUrl(space,space.owner?'streamer-creation':'profil'))+'">'+
          (space.owner?'Gérer mon DCG':'Mon profil dans ce DCG')+'</a>'+manage+'</div></article>';
      }).join('');
      host.innerHTML='<section class="portal-account-section" aria-label="Mes DCG">'+(spaces||emptyProfile('Tu n’as pas encore rejoint de DCG.'))+
        '</section><a class="text-link" data-common-link hidden href="#tcg/collections-communes">Mes collections communes →</a>';
      void window.DCGCommon?.updateLinks(host);return;
    }
    paintCards();
  }
  async function load(focus=''){
    const run=generation,owner=state.owner,serial=++request;state.loading=true;state.error=false;paint();
    const current=()=>valid(run,owner)&&serial===request;
    try{
      const client=await window.DCGPortal.client();
      if(!current())return;
      if(state.view==='cartes'){
        const {data,codes,registered}=await client.inventory({
          p_search:state.search,p_sort:state.sort,p_direction:state.direction,p_offset:state.offset
        },owner);
        if(!current())return;
        if(!Number.isSafeInteger(data.total)||data.total<0||!Number.isSafeInteger(data.total_copies)||data.total_copies<0)throw Error('Page invalide');
        state.registered=registered;
        state.items=data.items.map(item=>({...item,space:item.space.common?{...item.space,id:item.space.dcg_id,name:item.space.display_name}:window.DCGPortal.space(item.space,codes.get(item.space.dcg_id))}));
        state.total=data.total;state.totalCopies=data.total_copies;state.next=data.next_offset;
      }else{
        const spaces=await client.memberships(owner);
        if(!current())return;
        state.spaces=spaces;state.registered=spaces.length>0;
      }
      state.loading=false;paint();
      // Une réponse tardive ne doit pas reprendre le focus si le joueur s’est déplacé.
      if(!focus||document.activeElement!==document.body)return;
      if(focus==='page'){
        const first=host.querySelector('[data-profile-open]');
        if(first){
          first.focus({preventScroll:true});
          host.querySelector('.portal-owned-count').scrollIntoView?.({block:'start',behavior:'instant'});
        }
      }else if(focus==='retry'){
        const first=host.querySelector('[data-profile-search],.portal-account-actions a,[data-portal-search-open]');
        if(!first)host.tabIndex=-1;
        (first||host).focus({preventScroll:true});
      }else host.querySelector(focus)?.focus({preventScroll:true});
    }catch{
      if(!current())return;
      state.loading=false;state.error=true;state.items=[];paint();
      if(focus&&document.activeElement===document.body)host.querySelector('[data-profile-retry]')?.focus();
    }
  }
  async function changeListing(button){
    const run=generation,owner=state.owner,dcgId=button.dataset.profileList,listed=button.dataset.listed!=='true';
    button.disabled=true;
    try{
      const client=await window.DCGPortal.client();
      const result=await client.portal('listing',{dcg_id:dcgId,listed});
      if(result?.listed!==listed)throw Error('Visibilité non confirmée');
      window.dispatchEvent(new Event('tcg:directory-change'));
      if(valid(run,owner))void load();
    }catch{
      if(valid(run,owner)&&button.isConnected){
        button.disabled=false;
        button.textContent='Modification indisponible — réessayer';
      }
    }
  }
  function onClick(event){
    const turn=event.target.closest('[data-profile-flip]');if(turn){flip(turn);return;}
    const listing=event.target.closest('[data-profile-list]');if(listing){void changeListing(listing);return;}

    const card=event.target.closest('[data-profile-open]');if(card)open(Number(card.dataset.profileOpen),card);
    if(event.target.closest('[data-profile-close]'))close();
    if(event.target.closest('[data-profile-retry]')){void load('retry');return;}
    if(event.target.closest('[data-profile-reset]')&&!state.loading){
      const field=host.querySelector('[data-profile-search]');
      field.value='';
      field.focus({preventScroll:true});
      state.search='';state.offset=0;void load();
    }
    const page=event.target.closest('[data-profile-page]');
    if(page&&!page.disabled&&!state.loading){
      state.offset=page.dataset.profilePage==='next'?state.next:Math.max(0,state.offset-24);
      if(state.offset!==null)void load('page');
    }
    if(event.target.matches('[data-profile-dialog]')){const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();}
  }
  function onSubmit(event){
    if(!event.target.matches('[data-profile-search-form]'))return;
    event.preventDefault();
    if(state.loading)return;
    state.search=event.target.querySelector('[data-profile-search]').value.trim().slice(0,80);
    state.offset=0;
    void load(document.activeElement===event.submitter?'[data-profile-search-form] button':'[data-profile-search]');
  }
  function onChange(event){
    if(state.loading)return;
    const field=event.target,sort=field.matches('[data-profile-sort]'),direction=field.matches('[data-profile-direction]');
    if(sort&&Object.hasOwn(sorts,field.value))state.sort=field.value;else if(direction&&['asc','desc'].includes(field.value))state.direction=field.value;else return;
    const search=host.querySelector('[data-profile-search]')?.value;
    state.offset=0;if(search!==undefined)state.search=search.trim().slice(0,80);
    void load(sort?'[data-profile-sort]':'[data-profile-direction]');
  }
  function onClose(event){if(event.target.matches('[data-profile-dialog]')){trigger?.isConnected&&trigger.focus();trigger=null;}}
  function unmount(){generation++;request++;close(false);if(host){host.removeEventListener('error',onImageError,true);host.removeEventListener('click',onClick);host.removeEventListener('submit',onSubmit);host.removeEventListener('change',onChange);host.removeEventListener('close',onClose,true);host.replaceChildren();}host=null;state=null;}
  function mount(element,{user,view='constellations'}={}){unmount();host=element;if(!host||!user?.id)return;state={owner:user.id,view,registered:false,loading:false,error:false,search:'',sort:'name',direction:'asc',offset:0,next:null,allItems:[],items:[],total:0,totalCopies:0};host.addEventListener('error',onImageError,true);host.addEventListener('click',onClick);host.addEventListener('submit',onSubmit);host.addEventListener('change',onChange);host.addEventListener('close',onClose,true);void load();}
  window.DCGProfile=Object.freeze({mount,unmount});
})();

