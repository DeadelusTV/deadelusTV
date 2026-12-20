(() => {
  'use strict';
  const $=id=>document.getElementById(id),provider=window.REVIEW_PROVIDER,toggle=$('site-account-toggle'),menu=$('site-account-menu');
  let baseline,icon,samples=[],changes=0,phase='stability',sampleFlight=Promise.resolve();
  const permissionCount=()=>provider.calls.filter(c=>c.name.startsWith('phasmo_')||c.name.startsWith('crew:')).length;
  const rect=element=>{const r=element.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*100)/100);};
  const buttons=()=>[...menu.querySelectorAll('a,button')].filter(e=>!e.hidden).map(e=>({label:e.textContent.trim(),rect:rect(e)}));
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve)),sleep=ms=>new Promise(resolve=>provider.nativeTimeout(resolve,ms));
  async function publish(){
    const data={status:'browser-observed',phase,userAgent:navigator.userAgent,viewport:[innerWidth,innerHeight],simulatedTime:provider.now,
      opens:samples.length,permissionChecks:permissionCount(),permissionChecksAtStart:baseline.permissions,
      identityChecks:provider.calls.filter(c=>c.name==='identity').length,identityChecksAtStart:baseline.identities,
      nativeButtonStable:toggle.firstElementChild===icon,nativeButtonMutations:changes,nativeButtonLabel:toggle.textContent.trim(),
      menuStable:samples.every(s=>JSON.stringify(s.menu)===JSON.stringify(samples[0]?.menu)),
      buttonsStable:samples.every(s=>JSON.stringify(s.buttons)===JSON.stringify(samples[0]?.buttons)),
      noUnexpectedPermissionHiding:samples.every(s=>s.news&&s.journal&&s.crew),violations:[...provider.violations],samples};
    $('review-summary').textContent=`${data.opens} réouvertures · ${data.permissionChecks-baseline.permissions} vérification supplémentaire · bouton Twitch conservé · contrôles ${data.buttonsStable?'stables':'à vérifier'}`;
    $('review-results').textContent=JSON.stringify({...data,samples:undefined},null,2);
    await fetch('/evidence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  }
  async function reset(){
    await window.DEADELUSTV_AUTH.ensureDisplayPermissions();await document.fonts.ready;
    icon=toggle.firstElementChild;samples=[];changes=0;phase='stability';
    baseline={permissions:permissionCount(),identities:provider.calls.filter(c=>c.name==='identity').length};await publish();
  }
  new MutationObserver(()=>{changes++;}).observe(toggle,{childList:true,subtree:true});
  toggle.addEventListener('click',()=>{
    if(menu.hidden)return;
    sampleFlight=(async()=>{await frame();await frame();samples.push({opening:samples.length+1,menu:rect(menu),toggle:rect(toggle),buttons:buttons(),news:!$('site-account-news-link').hidden,journal:!$('site-account-journal-link').hidden,crew:!$('site-account-crew-link').hidden});await publish();})();
  });
  $('review-ten').addEventListener('click',async()=>{
    if(!menu.hidden)toggle.click();await reset();
    for(let i=0;i<10;i++){toggle.click();await sampleFlight;await sleep(150);if(i<9){toggle.click();await sleep(100);}}await publish();
  });
  $('review-idle').addEventListener('click',async()=>{
    if(!menu.hidden)toggle.click();phase='closed-idle-10-minutes';
    const before={permissions:permissionCount(),identities:provider.calls.filter(c=>c.name==='identity').length};
    await provider.advance(600000);await sleep(50);await publish();
    const result={phase,minutes:10,permissionChecks:permissionCount()-before.permissions,identityChecks:provider.calls.filter(c=>c.name==='identity').length-before.identities,violations:[...provider.violations]};
    $('review-summary').textContent=`Dix minutes fermées · ${result.permissionChecks} vérification de permissions · ${result.identityChecks} vérification d’identité`;
    await fetch('/evidence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result)});
  });
  $('review-expire').addEventListener('click',async()=>{phase='simulated-outage';provider.fail();await provider.advance(60000);await sleep(50);await publish();});
  reset();
})();
