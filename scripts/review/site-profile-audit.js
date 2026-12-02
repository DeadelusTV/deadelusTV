(() => {
  'use strict';
  const $=id=>document.getElementById(id),provider=window.REVIEW_PROVIDER;
  const toggle=$('site-account-toggle'),menu=$('site-account-menu');
  let baseline,avatar,samples=[],changes=0,phase='stability',sampleFlight=Promise.resolve();
  const permissionCount=()=>provider.calls.filter(c=>c.name.startsWith('phasmo_')||c.name.startsWith('crew:')||c.name==='tcg_is_admin').length;
  const rect=element=>{const r=element.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*100)/100);};
  const buttons=()=>[...menu.querySelectorAll('a,button')].filter(e=>!e.hidden).map(e=>({label:e.textContent.trim(),rect:rect(e)}));
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const sleep=ms=>new Promise(resolve=>provider.nativeTimeout(resolve,ms));
  async function publish(){
    const data={status:'browser-observed',phase,userAgent:navigator.userAgent,viewport:[innerWidth,innerHeight],simulatedTime:provider.now,
      opens:samples.length,permissionChecks:permissionCount(),permissionChecksAtStart:baseline.permissions,
      identityChecks:provider.calls.filter(c=>c.name==='identity').length,identityChecksAtStart:baseline.identities,
      avatarStable:toggle.querySelector('img')===avatar,avatarLoaded:!!avatar?.complete&&avatar.naturalWidth>0,avatarMutations:changes,
      menuStable:samples.every(s=>JSON.stringify(s.menu)===JSON.stringify(samples[0]?.menu)),
      buttonsStable:samples.every(s=>JSON.stringify(s.buttons)===JSON.stringify(samples[0]?.buttons)),
      noUnexpectedPermissionHiding:samples.every(s=>s.news&&s.journal&&s.crew),violations:[...provider.violations],samples};
    $('review-summary').textContent=`${data.opens} réouvertures · ${data.permissionChecks-baseline.permissions} vérification supplémentaire · avatar ${data.avatarStable&&data.avatarLoaded?'stable':'à vérifier'} · boutons ${data.buttonsStable?'stables':'à vérifier'}`;
    $('review-results').textContent=JSON.stringify({...data,samples:undefined},null,2);
    await fetch('/evidence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  }
  async function reset(){
    await window.DEADELUSTV_AUTH.ensureDisplayPermissions();await document.fonts.ready;
    avatar=toggle.querySelector('img');if(avatar&&!avatar.complete)await new Promise(r=>{avatar.addEventListener('load',r,{once:true});avatar.addEventListener('error',r,{once:true});});
    samples=[];changes=0;phase='stability';baseline={permissions:permissionCount(),identities:provider.calls.filter(c=>c.name==='identity').length};
    await publish();
  }
  new MutationObserver(()=>{changes++;}).observe(toggle,{childList:true,subtree:true});
  toggle.addEventListener('click',()=>{
    if(menu.hidden)return;
    sampleFlight=(async()=>{
      await frame();await frame();
      samples.push({opening:samples.length+1,menu:rect(menu),avatar:rect(toggle),buttons:buttons(),news:!$('site-account-news-link').hidden,journal:!$('site-account-journal-link').hidden,crew:!$('site-account-crew-link').hidden});
      await publish();
    })();
  });
  $('review-reset').addEventListener('click',reset);
  $('review-ten').addEventListener('click',async()=>{
    if(!menu.hidden)toggle.click();await reset();
    for(let i=0;i<10;i++){toggle.click();await sampleFlight;await sleep(150);if(i<9){toggle.click();await sleep(100);}}
    await publish();
  });
  $('review-expire').addEventListener('click',async()=>{
    phase='simulated-outage';provider.fail();await provider.advance(60000);await sleep(50);await publish();
  });
  $('review-idle').addEventListener('click',async()=>{
    if(!menu.hidden)toggle.click();
    phase='closed-idle-10-minutes';
    const before={permissions:permissionCount(),identities:provider.calls.filter(c=>c.name==='identity').length};
    await provider.advance(600000);await sleep(50);await publish();
    const result={phase,minutes:10,permissionChecks:permissionCount()-before.permissions,
      identityChecks:provider.calls.filter(c=>c.name==='identity').length-before.identities,violations:[...provider.violations]};
    $('review-summary').textContent=`Dix minutes fermées · ${result.permissionChecks} vérification de permissions · ${result.identityChecks} vérification d’identité`;
    await fetch('/evidence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result)});
  });
  reset();
})();
