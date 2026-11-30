(() => {
  'use strict';
  const DRAFT_IMAGES='phasmo-news-draft-images';
  const PUBLIC_IMAGES='phasmo-news-published-images';
  const BOOK_ASSETS='phasmo-journal-draft-assets';
  const UUID='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
  const imageRef=new RegExp('^phasmo-media:('+UUID+'/('+UUID+')[.](png|jpg|webp|gif))$');
  const mimes={png:'image/png',jpg:'image/jpeg',webp:'image/webp',gif:'image/gif'};
  const blocks=new Set(['doc','paragraph','heading','text','image','bulletList','orderedList','listItem','hardBreak','blockquote','youtube']);
  const marks=new Set(['bold','italic','underline','strike','code']);
  const safeUrl=value=>{
    try { const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!/\.svg$/i.test(u.pathname)&&u.href.length<=2048?u.href:''; }
    catch { return ''; }
  };
  const revision=r=>typeof r==='string'&&r.length<100?r:null;
  const fromResponse=r=>{if(r.error)throw Object.assign(Error(r.error.message||'Opération Phasmophobia refusée.'),{code:r.error.code});return r.data;};
  const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  const sessionId=token=>{
    try{return JSON.parse(atob(token.split('.')[1].replaceAll('-','+').replaceAll('_','/'))).session_id;}
    catch{return null;}
  };

  async function open(client,{dedicated,live=()=>true}={}){
    let stopped=false;
    const urls=new Map(),pending=new Map(),unknown=new Set();
    const first=fromResponse(await client.auth.getSession())?.session;
    const actor=first?.user?.id, session=sessionId(first?.access_token||'');
    if(!actor||!session)throw Error('Session Phasmophobia indisponible.');

    async function verify(){
      const now=fromResponse(await client.auth.getSession())?.session;
      if(stopped||!live()||now?.user?.id!==actor||sessionId(now.access_token)!==session)throw Error('Session remplacée. Rechargez l’éditeur.');
    }
    async function rpc(action,args={},request=null){
      await verify();
      const result=await client.rpc('site_phasmo_official',{p_action:action,p_args:args,p_request:request});
      await verify();
      return fromResponse(result);
    }
    async function context(){
      const c=await rpc('context');
      if(c?.actor_id!==actor||c?.session_id!==session||c?.dedicated!==dedicated)throw Error('Identité éditoriale refusée.');
      return c;
    }
    const caps=await context();
    const prefix='phasmo:official:'+actor+':'+session+':';
    async function once(action,args,send){
      await verify();
      const key=prefix+await digest(new TextEncoder().encode(JSON.stringify([action,args])));
      if(pending.has(key))return pending.get(key);
      const id=sessionStorage.getItem(key)||crypto.randomUUID();
      sessionStorage.setItem(key,id);
      const clear=()=>{sessionStorage.removeItem(key);unknown.delete(key);};
      const request=(async()=>{
        try{const result=await send(id);await verify();clear();return result;}
        catch(error){
          if(/^(22\d{3}|23\d{3}|40001|42501)$/.test(error.code||'')){clear();throw error;}
          unknown.add(key);
          throw Error('Résultat non confirmé. Relisez l’état ou reprenez la même commande.');
        }
      })().finally(()=>pending.delete(key));
      pending.set(key,request);return request;
    }
    const write=(action,args)=>once(action,args,id=>rpc(action,args,id));
    async function release(action,args={}){
      const call=async request=>{
        await verify();
        const result=await client.functions.invoke('phasmo-journal-release',{body:{...args,action,official:true,...(request?{request}: {})}});
        if(result.error){
          const response=result.error.context;
          if([400,401,403,409,423].includes(response?.status)){
            let body;try{body=await response.json();}catch{}
            throw Object.assign(Error(body?.error||'Commande Carnet refusée.'),{code:response.status===409?'40001':'42501'});
          }
          throw result.error;
        }
        if(result.data?.aborted)throw Object.assign(Error('Publication interrompue et réservation annulée.'),{code:'40001'});
        return result.data;
      };
      return action==='status'?call(null):once('release.'+action,args,call);
    }

    async function storage(bucket,method,path,file,options){
      await verify();
      const store=client.storage.from(bucket);
      const res=method==='upload'?await store.upload(path,file,{...options,upsert:false}):await store.download(path);
      await verify();return res;
    }
    async function newsUpload(file){
      const extension=Object.keys(mimes).find(ext=>mimes[ext]===file?.type);
      if(!extension||!file.size||file.size>10485760)throw Error('Image PNG, JPEG, WebP ou GIF de 10 Mio maximum attendue.');
      const head=new Uint8Array(await file.slice(0,12).arrayBuffer());
      const bytes=String.fromCharCode(...head);
      const valid={png:bytes.startsWith('\x89PNG\r\n\x1a\n'),jpg:bytes.startsWith('\xff\xd8\xff'),gif:/^GIF8[79]a/.test(bytes),webp:/^RIFF.{4}WEBP/s.test(bytes)};
      if(!valid[extension])throw Error('Signature de l’image invalide.');
      const path=actor+'/'+crypto.randomUUID()+'.'+extension;
      fromResponse(await storage(DRAFT_IMAGES,'upload',path,file,{contentType:file.type}));
      return 'phasmo-media:'+path;
    }
    async function newsImage(ref){
      const match=imageRef.exec(ref);if(!match)throw Error('Référence image refusée.');
      if(!urls.has(ref)){
        const blob=fromResponse(await storage(DRAFT_IMAGES,'download',match[1]));
        if(!blob||stopped)throw Error('Image privée indisponible.');
        urls.set(ref,URL.createObjectURL(blob));
      }
      return urls.get(ref);
    }
    async function publishedPayload(draft){
      const copied=new Map();let count=0,images=0,hasText=false;
      async function image(src){
        const match=imageRef.exec(src||'');
        if(!match){const url=safeUrl(src);if(!url)throw Error('Référence image invalide.');return url;}
        if(copied.has(src))return copied.get(src);
        const job=(async()=>{
          const blob=fromResponse(await storage(DRAFT_IMAGES,'download',match[1]));
          const mime=mimes[match[3]];
          // An immutable destination is stable on retry and remains compatible with existing Storage policies.
          const permit=await write('news.media.prepare',{id:draft.publishedId||draft.id,expected:draft.articleRevision||'0',source:match[1]});
          const path=permit.path;
          if(path!=='production/'+actor+'/'+match[2]+'.'+match[3])throw Error('Destination média inattendue.');
          const saved=await storage(PUBLIC_IMAGES,'upload',path,blob,{contentType:mime});
          if(saved.error){
            if(!/409|already exists|duplicate/i.test(String(saved.error.statusCode)+' '+String(saved.error.message)))throw saved.error;
            const previous=fromResponse(await storage(PUBLIC_IMAGES,'download',path));
            if(await digest(await previous.arrayBuffer())!==await digest(await blob.arrayBuffer()))throw Error('Une copie publique différente existe déjà.');
          }
          return client.storage.from(PUBLIC_IMAGES).getPublicUrl(path).data.publicUrl;
        })();
        copied.set(src,job);return job;
      }
      async function walk(node,depth=0){
        if(!node||depth>15||++count>1800||!blocks.has(node.type))throw Error('Format de document invalide.');
        if(node.type==='text'){
          const text=String(node.text||'').slice(0,20000);hasText||=Boolean(text.trim());
          const tags=(Array.isArray(node.marks)?node.marks:[]).slice(0,12).flatMap(m=>marks.has(m?.type)?[{type:m.type}]:
            m?.type==='link'&&safeUrl(m.attrs?.href)?[{type:'link',attrs:{href:safeUrl(m.attrs.href)}}]:[]);
          return {type:'text',text,...(tags.length?{marks:tags}:{})};
        }
        if(node.type==='image'){
          if(++images>40)throw Error('Limite de 40 images par article.');
          return {type:'image',attrs:{src:await image(node.attrs?.src),alt:String(node.attrs?.alt||'').slice(0,180)}};
        }
        if(node.type==='youtube'){
          const videoId=String(node.attrs?.videoId||'');if(!/^[A-Za-z0-9_-]{11}$/.test(videoId))throw Error('Vidéo YouTube invalide.');
          return {type:'youtube',attrs:{videoId}};
        }
        const out={type:node.type};
        if(node.type==='heading')out.attrs={level:node.attrs?.level===3?3:2};
        if(['paragraph','heading'].includes(node.type)&&['left','center','right'].includes(node.attrs?.textAlign))out.attrs={...out.attrs,textAlign:node.attrs.textAlign};
        if(Array.isArray(node.content))out.content=await Promise.all(node.content.slice(0,200).map(item=>walk(item,depth+1)));
        return out;
      }
      const title=draft.title.trim(),excerpt=draft.excerpt.trim(),sourceUrl=safeUrl(draft.sourceUrl);
      if(!title||title.length>160||!excerpt||excerpt.length>350||draft.doc?.type!=='doc'||(draft.sourceUrl&&!sourceUrl))throw Error('Titre, résumé, source ou document invalide.');
      const document=await walk(draft.doc);
      if(!hasText)throw Error('Le document doit contenir du texte.');
      return {title,excerpt,translator:String(draft.translator||'').slice(0,120),sourceUrl,cover:draft.cover?await image(draft.cover):'',document};
    }

    async function newsBackend(){
      const first=await rpc('news.list');
      const versions=new Map(first.drafts.map(d=>[d.id,d.revision]));
      let articles=new Map(first.articles.map(a=>[a.id,a]));
      const initialDrafts=first.drafts.map(row=>{
        const linked=articles.get(row.id);
        return !row.payload.publishedId&&linked?.author_id===actor?{...row.payload,publishedId:linked.id,publishedSlug:linked.slug,articleRevision:linked.revision}:row.payload;
      });
      let queue=Promise.resolve();
      const serial=run=>{const task=queue.then(run);queue=task.catch(()=>{});return task;};
      return {
        initial:{drafts:initialDrafts,selectedId:initialDrafts[0]?.id},published:first.articles,viewerId:actor,canEditAll:true,
        validImageRef:ref=>imageRef.test(ref),imageUrl:newsImage,uploadImage:newsUpload,hasPending:()=>pending.size>0||unknown.size>0,
        save:(id,snapshot)=>serial(async()=>{
          const payload=snapshot();
          const result=await write('news.draft.save',{id,expected:versions.get(id)||'0',payload});versions.set(id,result.revision);
        }),
        remove:id=>serial(async()=>{
          if(!versions.has(id))return;
          await write('news.draft.remove',{id,expected:versions.get(id)});versions.delete(id);
        }),
        async listPublished(){const state=await rpc('news.list');articles=new Map(state.articles.map(a=>[a.id,a]));return state.articles;},
        publish:d=>serial(async()=>{
          if(d.publishedId&&!revision(d.articleRevision))throw Error('Rechargez l’article publié pour obtenir sa révision.');
          const payload=await publishedPayload(d);
          return write('news.publish',{id:d.publishedId||d.id,expected:d.articleRevision||'0',slug:d.slug,date:d.publishedAt,payload});
        }),
        unpublish:(item,drafts)=>serial(async()=>{
          const old=item.revision;
          const receipt=await write('news.withdraw',{id:item.id,expected:old});
          for(const row of receipt.drafts){
            const local=drafts.find(d=>d.id===row.id);
            if(local?.publishedId===item.id&&local.articleRevision===old&&versions.get(row.id)===row.prior_revision){
              local.articleRevision=receipt.revision;versions.set(row.id,row.revision);
            }
          }
        }),
        ...(caps.news_delete?{deleteArticle:id=>serial(()=>{
          const item=articles.get(id);if(!item)throw Error('Rechargez la liste des articles.');
          return write('news.delete',{id,expected:item.revision,confirm:true});
        })}:{}),
      };
    }

    const bookClient=Object.freeze({
      storage:{from(bucket){
        if(bucket!==BOOK_ASSETS&&bucket!=='phasmo-adm03a-private')throw Error('Bucket Carnet refusé.');
        return {upload:(p,f,o)=>storage(BOOK_ASSETS,'upload',p,f,o),download:p=>storage(BOOK_ASSETS,'download',p)};
      }},
      async rpc(name,p){
        try{
          if(name==='phasmo_journal_find_private_asset')return {data:await rpc('book.media.find',{kind:p.p_kind,sha:p.p_sha256,ext:p.p_extension})};
          if(name==='phasmo_journal_list_private_assets')return {data:await rpc('book.media.list',{kind:p.p_kind,page:p.p_page})};
        }catch(error){return {error};}
        return {error:Error('Action bibliothèque refusée.')};
      }
    });
    return Object.freeze({actor,session,caps,context,read:rpc,write,release,newsBackend,bookClient,
      hasPending:()=>pending.size>0||unknown.size>0,destroy(){stopped=true;for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();}});
  }
  window.PhasmoOfficialClient=Object.freeze({open});
})();
