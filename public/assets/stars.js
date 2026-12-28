/* Ciel DeadelusTV V6. Les deux dépôts utilisent le même visuel et les mêmes réglages. */
(() => {
  'use strict';
  const sky = document.getElementById('deadelustv-stars');
  if (!sky || typeof sky.animate !== 'function') return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const random = (min, max) => min + Math.random() * (max - min);
  // Centres des étoiles du fichier espace-profond.webp (1 650 × 1 000).
  const anchors = [
    [248,29],[644,16],[829,21],[1104,53],[1476,52],[367,109],[459,124],[618,203],
    [741,224],[672,285],[585,365],[482,395],[633,407],[1260,417],[1022,405],[1557,379],
    [1219,324],[1447,289],[1187,621],[1053,844],[961,800],[286,809],[559,802],[1316,650],
    [35,514],[139,691],[630,815],[359,625],[438,349],[570,255],[286,335],[783,459],
    [1031,226],[1368,825],[741,650],[1188,567],[315,510],[1473,913],[1293,186],[1084,739]
  ];
  const active = new Map();
  const visible = new Map();
  let pulseTimer, cometTimer;
  function fit() {
    const w = sky.clientWidth, h = sky.clientHeight;
    const scale = Math.max(w / 1650, h / 1000);
    visible.clear();
    for (const point of anchors) {
      const x = w / 2 + (point[0] - 825) * scale;
      const y = h / 2 + (point[1] - 500) * scale;
      if (x >= 0 && x < w && y >= 0 && y < h) visible.set(point, [x, y]);
      const star = active.get(point);
      if (star) {
        star.style.left = x + 'px';
        star.style.top = y + 'px';
      }
    }
  }
  function twinkle() {
    if (active.size >= 5) return;
    const free = [...visible.keys()].filter(point => !active.has(point));
    if (!free.length) return;
    const point = free[Math.floor(Math.random() * free.length)];
    const star = document.createElement('i');
    star.className = 'sky-spark';
    active.set(point, star);
    const [x, y] = visible.get(point);
    star.style.left = x + 'px';
    star.style.top = y + 'px';
    sky.append(star);
    const level = (22 - 5) / 60; // Éclat discret, vitesse lente.
    const peak = (.38 + level * .62) * random(.87, 1);
    const size = (1.1 + level * .85) * random(.91, 1.09);
    const animation = star.animate([
      {opacity:0, transform:'scale(.55)'},
      {opacity:peak*.35, transform:'scale(' + size*.8 + ')', offset:.22},
      {opacity:peak, transform:'scale(' + size + ')', offset:.49},
      {opacity:peak*.65, transform:'scale(' + size*.95 + ')', offset:.68},
      {opacity:0, transform:'scale(.65)'}
    ], {duration:random(4200, 7000), easing:'ease-in-out'});
    animation.onfinish = () => {
      if (active.get(point) === star) active.delete(point);
      star.remove();
    };
  }
  function meteor() {
    if (document.hidden || reduced.matches) return;
    const w = sky.clientWidth, h = sky.clientHeight;
    const x = random(w*.18, w*.82), y = random(h*.12, h*.64);
    const distance = Math.min(w, h) * random(.26, .65);
    const angle = Math.random() < .5 ? random(18, 41) : random(139, 162);
    const dx = Math.cos(angle*Math.PI/180)*distance, dy = Math.sin(angle*Math.PI/180)*distance;
    const length = random(75, 135);
    const trail = document.createElement('i');
    trail.className = 'sky-comet';
    trail.style.width = length + 'px';
    sky.append(trail);
    const at = t => 'translate3d(' + (x-length+dx*t) + 'px,' + (y+dy*t) + 'px,0) rotate(' + angle + 'deg)';
    const comet = trail.animate([
      {transform:at(0), opacity:0},
      {transform:at(.14), opacity:.47, offset:.14},
      {transform:at(.82), opacity:.47, offset:.82},
      {transform:at(1), opacity:0}
    ], {duration:random(1150, 1750), easing:'linear'});
    comet.onfinish = () => trail.remove();
    cometTimer = setTimeout(meteor, random(20000, 40000));
  }
  function stop() {
    clearInterval(pulseTimer);
    clearTimeout(cometTimer);
    for (const animation of sky.getAnimations({subtree:true})) animation.cancel();
    sky.replaceChildren();
    active.clear();
  }
  function start() {
    stop();
    if (document.hidden || reduced.matches) return;
    fit();
    twinkle();
    pulseTimer = setInterval(() => { if (Math.random() < .9) twinkle(); }, 1040);
    cometTimer = setTimeout(meteor, 5000);
  }
  window.addEventListener('resize', fit, {passive:true});
  document.addEventListener('visibilitychange', start);
  reduced.addEventListener('change', start);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', event => { if (event.persisted) start(); });
  start();
})();
