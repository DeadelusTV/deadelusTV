/* Auth Twitch commune au portail DeadelusTV.
 * Identité Supabase existante (TCG/News) ; permissions vérifiées côté serveur.
 * Ne pas utiliser les métadonnées Twitch pour attribuer des droits.
 */
(() => {
  'use strict';
  const root = document.getElementById('site-account');
  const toggle = document.getElementById('site-account-toggle');
  const menu = document.getElementById('site-account-menu');
  const signin = document.getElementById('site-account-signin');
  const signout = document.getElementById('site-account-signout');
  const signoutAll = document.getElementById('site-account-signout-all');
  const retryCheck = document.getElementById('site-account-retry');
  const status = document.getElementById('site-account-status');
  const note = document.getElementById('site-account-note');
  const newsLink = document.getElementById('site-account-news-link');
  const journalLink = document.getElementById('site-account-journal-link');
  const crewLink = document.getElementById('site-account-crew-link');
  if (!root || !toggle || !menu || !signin || !signout || !status || !note || !newsLink || !journalLink || !crewLink) return;

  // Clé publiable uniquement. Le même projet Auth est déjà utilisé par les News.
  const PROJECT_URL = 'https://supabase.deadelustv.com';
  const PUBLISHABLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk1MTAzMDYzLCJleHAiOjE5NTI3ODMwNjN9.njBxU87Atz3dzMAV0dRldOB4mmSMeU4ZltVGq3cy1EQ';
  const RETURN_KEY = 'deadelustv.site.oauth-return.v1';
  let client = null, sdkPromise = null, clientPromise = null, requestNumber = 0;
  let lastIdentity = null;
  let verificationPending = false, verificationTimer, verificationAttempt = 0;
  let providerToken = null, crewCache = null;
  const DISPLAY_TTL = 60000, CHECK_TIMEOUT = 15000;
  let authGeneration = 0, signingOut = false;
  let sessionKey = null, sessionAccessToken = null, sessionExpires = Infinity;
  let display = null, displayFlight = null, displayTimer = null, sessionTimer = null, crewTimer = null, staleTimer = null;
  const crewFlights = new Map();

  // Portée du cache seulement : cette claim ne prouve aucune autorisation.
  // Sans session_id, le repli au jeton interdit le partage entre deux jetons.
  function sessionScope(session) {
    if (!session?.user?.id) return null;
    let id = session.access_token || '';
    try {
      const payload = id.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      id = JSON.parse(window.atob(payload)).session_id || id;
    } catch { /* Ancien format de session. */ }
    return session.user.id + ':' + id;
  }
  function usableSession(session) {
    return session?.user?.id && !(Number(session.expires_at) > 0 && session.expires_at * 1000 <= Date.now());
  }
  function displayPermissions() {
    expireStalePermissions();
    return Object.freeze({userId: display?.userId || null, news: display?.news === true});
  }
  function notifyPermissions() {
    window.dispatchEvent(new CustomEvent('deadelustv:permissions-change', {detail: displayPermissions()}));
  }
  function stopVerification() {
    clearTimeout(verificationTimer);
    verificationAttempt = 0;
    if (verificationPending) showNote('');
    verificationPending = false;
    if (retryCheck) retryCheck.hidden = true;
  }
  function invalidateSession(forceAuthEvent = false) {
    stopVerification();
    ++authGeneration; ++requestNumber;
    providerToken = null; sessionKey = null; sessionAccessToken = null; sessionExpires = Infinity;
    crewCache = null; crewFlights.clear(); display = null;
    clearTimeout(displayTimer); clearTimeout(sessionTimer); clearTimeout(crewTimer); clearTimeout(staleTimer);
    setAnonymous(); notifyAuth(null, forceAuthEvent); notifyPermissions();
  }
  function captureSession(event, session) {
    if (event === 'SIGNED_OUT' || !usableSession(session)) {
      if (sessionKey || lastIdentity || verificationPending || event === 'SIGNED_OUT') invalidateSession();
      return null;
    }
    const key = sessionScope(session);
    if (sessionKey && sessionKey !== key) invalidateSession();
    const credentialsChanged = sessionKey === key && (sessionAccessToken !== (session.access_token || '') ||
      session.provider_token && session.provider_token !== providerToken);
    if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED' || credentialsChanged) {
      ++authGeneration; ++requestNumber;
      crewCache = null; crewFlights.clear();
      if (display) display.expiresAt = 0;
    }
    sessionKey = key;
    sessionAccessToken = session.access_token || '';
    sessionExpires = Number(session.expires_at) > 0 ? session.expires_at * 1000 : Infinity;
    if (session.provider_token) providerToken = session.provider_token;
    scheduleSessionExpiry();
    scheduleDisplayExpiry();
    return session;
  }
  function bounded(promise, timeout = CHECK_TIMEOUT) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('verification_timeout')), Math.max(0, timeout));
    })]).finally(() => clearTimeout(timer));
  }
  async function getCrewAccess({action='status', legacyToken=null, force=false, expectedSession=null}={}) {
    if(signingOut && action!=='revoke')return {role:null};
    const startGeneration = authGeneration;
    const auth = await getClient();
    const {data,error} = await auth.auth.getSession();
    if(error)throw error;
    if(startGeneration!==authGeneration)throw new Error('session_changed');
    if(expectedSession && sessionScope(data?.session)!==expectedSession)throw new Error('session_changed');
    const session=captureSession('READ', data?.session);
    if(!session)return {role:null};
    if(signingOut && action!=='revoke')return {role:null};
    const generation=authGeneration, scope=sessionKey;
    if(action==='session' && !force && crewCache?.scope===scope &&
       Date.parse(crewCache.expires_at)>Date.now()+60000)return crewCache;
    // Statuts d'affichage et baux Crew restent distincts. Aucune mutualisation
    // des actions link/revoke ; seulement des lectures de même action/session.
    const key=generation+':'+scope+':'+action;
    if(['status','session'].includes(action) && crewFlights.has(key))return crewFlights.get(key);
    const pending=(async()=>{
      const response = await fetch('https://supabase.deadelustv.com/functions/v1/crew-twitch-access', {
        method:'POST', cache:'no-store', signal:AbortSignal.timeout(30000),
        headers:{Authorization:'Bearer '+session.access_token, 'Content-Type':'application/json',
          apikey:PUBLISHABLE_KEY},
        body:JSON.stringify({action,provider_token:providerToken, ...(legacyToken?{legacy_token:legacyToken}:{})})
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error || 'crew_unavailable');
      const current=await auth.auth.getSession();
      if(generation!==authGeneration || (signingOut && action!=='revoke'))
        throw new Error('session_changed');
      if(current.error || !usableSession(current.data?.session) || sessionScope(current.data.session)!==scope) {
        // Une transition peut aussi être découverte par cette lecture, avant
        // l'événement Auth. Effacer alors tous les raccourcis de l'ancien compte.
        if(current.error)invalidateSession();
        else captureSession('READ',current.data?.session);
        throw new Error('session_changed');
      }
      if((result.expires_at!=null || result.session) && !(Date.parse(result.expires_at)>Date.now()))
        throw new Error('crew_expired');
      if(action==='session'||action==='link')crewCache={...result,scope};
      if(action==='revoke')crewCache=null;
      return result;
    })();
    if(['status','session'].includes(action))crewFlights.set(key,pending);
    try{return await pending;}
    finally{if(crewFlights.get(key)===pending)crewFlights.delete(key);}
  }

  function showNote(message) {
    note.textContent = message || '';
    note.hidden = !message;
  }
  // Les droits restent gérés par chaque module. On ne regroupe que les liens autorisés.
  const tools = menu.querySelector('#site-account-tools');
  const home = menu.querySelector('#site-account-home');
  const sessionActions = menu.querySelector('#site-account-session');
  const manage = menu.querySelector('#site-account-manage');
  const back = menu.querySelector('#site-account-back');
  const crewLabel = crewLink.querySelector('[data-account-crew-label]');

  function renderTools(expanded = home?.hidden) {
    if (!tools) return;
    const active = document.activeElement;
    const links = tools.querySelectorAll('a:not([hidden])');
    for (const section of tools.querySelectorAll('section')) {
      section.hidden = !section.querySelector('a:not([hidden])');
    }
    // Un seul droit : conserver le raccourci direct et préciser son univers.
    const multiple = links.length > 1;
    const showTools = multiple && expanded;
    manage.hidden = !multiple;
    manage.setAttribute('aria-expanded', String(showTools));
    home.hidden = sessionActions.hidden = showTools;
    tools.hidden = !showTools && links.length !== 1;
    back.hidden = !showTools;
    tools.classList.toggle('is-direct', links.length === 1);
    if (menu.contains(active) && active.closest('[hidden]') && menuIsOpen()) {
      (showTools ? back : multiple ? manage : links[0] || toggle).focus();
    }
  }

  function switchPane(expanded) {
    clearTimeout(menuCloseTimer);
    menu.dataset.direction = expanded ? 'forward' : 'back';
    renderTools(expanded);
    menu.scrollTop = 0;
    (expanded ? back : manage).focus({preventScroll:true});
  }

  if (tools) {
    manage.addEventListener('click', () => switchPane(true));
    back.addEventListener('click', () => switchPane(false));
    window.addEventListener('site:support-access-change', ({detail}) => {
      // Même compteur que l’onglet Demandes, séparé des réponses personnelles.
      const count = detail.staff ? (detail.new_count || 0) + (detail.updates_count || 0) : 0;
      for (const badge of menu.querySelectorAll('[data-account-pending]')) {
        badge.textContent = count ? String(count) : '';
        badge.hidden = !count;
      }
      renderTools();
    });
  }

  let menuCloseTimer;
  function menuIsOpen() {
    return toggle.getAttribute('aria-expanded') === 'true';
  }
  function setOpen(open) {
    clearTimeout(menuCloseTimer);
    if (open === menuIsOpen()) return;
    toggle.setAttribute('aria-expanded', String(open));
    // Le panneau reste survolable pendant le fondu, mais ses liens ne sont plus activables.
    for (const child of menu.children) child.inert = !open;
    if (open) {
      delete menu.dataset.direction;
      renderTools(false);
      menu.scrollTop = 0;
      menu.classList.remove('is-closing');
      menu.hidden = false;
    } else {
      // Attendre la fin du fondu avant display:none, sauf si le menu a été rouvert.
      menu.classList.add('is-closing');
      const transitions = menu.getAnimations?.() || [];
      if (transitions.length) {
        Promise.allSettled(transitions.map(animation => animation.finished)).then(() => {
          if (!menuIsOpen() && !menu.getAnimations().length) menu.hidden = true;
        });
      } else {
        menu.hidden = true;
      }
    }
    scheduleDisplayExpiry();
  }

  let avatarKey = null;
  function paintAccountAvatar(button, profile, name, className) {
    const meta = profile?.user_metadata || {};
    const source = [meta.avatar_url, meta.picture, meta.profile_image_url].find(value => {
      try { return typeof value === 'string' && new URL(value).protocol === 'https:'; } catch { return false; }
    });
    const key = JSON.stringify([profile?.id, name, source]);
    if (avatarKey === key) return;
    avatarKey = key;
    const fallback = document.createElement('span');
    fallback.className = className + '-fallback';
    fallback.textContent = Array.from(name)[0]?.toLocaleUpperCase('fr-FR') || '?';
    fallback.setAttribute('aria-hidden', 'true');
    button.replaceChildren(fallback);
    if (source) {
      const image = document.createElement('img');
      image.className = className;
      image.alt = '';
      image.width = 38; image.height = 38;
      image.referrerPolicy = 'no-referrer';
      image.hidden = true;
      image.addEventListener('load', () => { image.hidden = false; fallback.hidden = true; });
      image.addEventListener('error', () => { image.hidden = true; fallback.hidden = false; });
      image.src = source;
      button.append(image);
    }
    window.TCGSupport?.watchAvatar(button);
    button.title = 'Mon compte · ' + name;
    button.setAttribute('aria-label', 'Ouvrir le menu de mon compte · ' + name);
  }

  const anonymousToggle = Array.from(toggle.childNodes).map(node => node.cloneNode(true));
  function resetAccountAvatar() {
    if (avatarKey === null) return;
    avatarKey = null;
    toggle.replaceChildren(...anonymousToggle.map(node => node.cloneNode(true)));
    toggle.classList.remove('has-account-avatar');
    toggle.setAttribute('aria-label', 'Mon compte');
  }
  function setAnonymous() {
    resetAccountAvatar();
    status.textContent = 'Non connecté';
    signin.hidden = false;
    signout.hidden = true;
    if (signoutAll) signoutAll.hidden = true;
    newsLink.hidden = true;
    journalLink.hidden = true;
    crewLink.hidden = true;
    renderTools(false);
    toggle.title = 'Compte · non connecté';
  }
  // Ne jamais annoncer une sortie sur un échec réseau. Les droits affichés
  // et les résultats encore en vol sont suspendus jusqu'au contrôle suivant.
  function pauseVerification() {
    clearTimeout(verificationTimer);
    ++authGeneration;
    verificationPending = true;
    crewCache = display = null;
    crewFlights.clear();
    clearTimeout(displayTimer); clearTimeout(crewTimer); clearTimeout(staleTimer);
    resetAccountAvatar();
    status.textContent = 'Vérification en attente';
    toggle.title = 'Compte · vérification en attente';
    signin.hidden = true;
    signout.hidden = !sessionKey;
    if (signoutAll) signoutAll.hidden = true;
    if (retryCheck) retryCheck.hidden = false;
    newsLink.hidden = journalLink.hidden = crewLink.hidden = true;
    renderTools(false);
    notifyPermissions();
    window.dispatchEvent(new CustomEvent('deadelustv:verification-pending'));
    const delay = [2000, 5000, 15000][verificationAttempt];
    showNote(delay ? 'Connexion momentanément indisponible. Nouvelle vérification automatique.'
      : 'Connexion indisponible. Réessaie quand le réseau est rétabli.');
    if (delay && document.visibilityState !== 'hidden' && window.navigator?.onLine !== false) {
      verificationAttempt++;
      verificationTimer = setTimeout(resumeVerification, delay);
    }
  }
  function resumeVerification() {
    if (verificationPending && !signingOut && document.visibilityState !== 'hidden' && window.navigator?.onLine !== false)
      void refresh();
  }
  function temporaryFailure(error) {
    const status = Number(error?.status);
    return error?.name !== 'AuthSessionMissingError' && error?.code !== 'session_not_found' &&
      error?.code !== 'refresh_token_not_found' && (!status || status >= 500 || status === 408 || status === 429);
  }
  function notifyAuth(userId, force = false) {
    if (lastIdentity === userId && !force) return;
    lastIdentity = userId;
    window.dispatchEvent(new CustomEvent('deadelustv:auth-change', {
      detail: { authenticated: Boolean(userId), userId }
    }));
  }
  function loadSdk() {
    if (window.supabase?.createClient) return Promise.resolve();
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.76.1';
      script.defer = true;
      script.onload = () => window.supabase?.createClient ? resolve() : reject(new Error('Bibliothèque absente'));
      script.onerror = () => reject(new Error('Bibliothèque indisponible'));
      document.head.append(script);
    }).catch(error => {
      sdkPromise = null;
      throw error;
    });
    return sdkPromise;
  }
  // Le cache HTTP peut sérialiser les GET identiques. Chaque vérification
  // garde sa requête et sa réponse, avec deux envois simultanés au maximum.
  const userChecks = [];
  let activeChecks = 0;
  async function fetchUser(input, init) {
    const generation = authGeneration;
    const signal = init.signal ?? input.signal ?? AbortSignal.timeout(CHECK_TIMEOUT);
    if (signal.aborted) throw signal.reason;
    if (activeChecks < 2) {
      activeChecks++;
    } else {
      await new Promise((resolve, reject) => {
        const resume = () => {
          signal.removeEventListener('abort', cancel);
          resolve();
        };
        const cancel = () => {
          userChecks.splice(userChecks.indexOf(resume), 1);
          reject(signal.reason);
        };
        userChecks.push(resume);
        signal.addEventListener('abort', cancel, {once:true});
      });
    }
    try {
      if (signingOut || generation !== authGeneration) throw Error('session_changed');
      const response = await fetch(input, {...init, signal, cache:'no-store'});
      if (signingOut || generation !== authGeneration) throw Error('session_changed');
      return response;
    } finally {
      if (userChecks.length) userChecks.shift()();
      else activeChecks--;
    }
  }
  async function siteFetch(input, init = {}) {
    const url = new URL(input.url ?? input, location.href);
    if (url.origin === PROJECT_URL && url.pathname === '/auth/v1/user' &&
        (init.method ?? input.method ?? 'GET').toUpperCase() === 'GET') {
      return fetchUser(input, init);
    }
    // Supabase peut reprendre la clé publique si la session disparaît après
    // le contrôle du compte. Vérifier l'envoi final sans relire la session.
    if (url.origin === PROJECT_URL && url.pathname === '/rest/v1/rpc/tcg_portal') {
      const headers = new Headers(init.headers ?? input.headers);
      const token = /^Bearer\s+(\S+)$/i.exec(headers.get('Authorization'))?.[1];
      if (!token || token === PUBLISHABLE_KEY) throw Error('Connexion Twitch requise.');
    }
    return fetch(input, init);
  }
  async function getClient() {
    if (client) return client;
    if (clientPromise) return clientPromise;
    clientPromise = (async () => {
      await loadSdk();
      const auth = window.supabase.createClient(PROJECT_URL, PUBLISHABLE_KEY, {
        global: { fetch: siteFetch },
        auth: {
          flowType: 'pkce',
          // Crew traite ses propres liens de récupération.
          detectSessionInUrl: new URLSearchParams(window.location.search).get('crew_auth') !== '1',
          persistSession: true,
          autoRefreshToken: true
        }
      });
      // Le callback est synchrone ; éviter les appels asynchrones Supabase dedans.
      auth.auth.onAuthStateChange((event, session) => {
        const sameSession = usableSession(session) && sessionScope(session) === sessionKey &&
          (session.access_token || '') === sessionAccessToken &&
          (!session.provider_token || session.provider_token === providerToken);
        captureSession(event, session);
        if (event === 'SIGNED_IN' && sameSession) {
          // Supabase peut réémettre SIGNED_IN au retour sur un onglet. Une
          // session inchangée n'impose pas de nouvelle vérification fermée.
          if (displayIsVisible()) setTimeout(() => ensureDisplayPermissions(), 0);
        } else if (['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) {
          setTimeout(() => refresh(), 0);
        } else if (event === 'INITIAL_SESSION' && session) {
          setTimeout(() => ensureDisplayPermissions(), 0);
        }
      });
      client = auth;
      return auth;
    })().catch(error => {
      clientPromise = null;
      throw error;
    });
    return clientPromise;
  }
  async function canManageNews(auth, userId) {
    // Affichage uniquement ; la protection réelle repose sur les RLS des News.
    const [editors, admins] = await Promise.all([
      auth.from('phasmo_news_editors').select('enabled').eq('user_id', userId).maybeSingle(),
      auth.from('phasmo_news_admins').select('enabled').eq('user_id', userId).maybeSingle()
    ]);
    if (editors.error) throw editors.error;
    if (editors.data?.enabled === true) return true;
    if (admins.error) throw admins.error;
    return admins.data?.enabled === true;
  }
  async function canManageJournal(auth, userId) {
    // Droits du carnet attribués individuellement, indépendants de Twitch/Crew/News.
    // Les RLS et le serveur gardent la publication réservée aux admins du carnet.
    const [admins, editors] = await Promise.all([
      auth.from('phasmo_journal_admins').select('enabled').eq('user_id',userId).maybeSingle(),
      auth.from('phasmo_journal_editors').select('enabled').eq('user_id',userId).maybeSingle()
    ]);
    if (admins.error || editors.error) return false;
    return admins.data?.enabled === true || editors.data?.enabled === true;
  }
  function granted(name, value) {
    return name === 'crew' ? ['admin', 'helper'].includes(value?.role) : value === true;
  }
  function expireStalePermissions() {
    if (!display) return;
    expireCrewStatus();
    for (const name of ['news', 'journal', 'crew']) {
      if (granted(name, display[name]) && (display.validUntil[name] || 0) + CHECK_TIMEOUT <= Date.now()) {
        display[name] = name === 'crew' ? null : false;
        display.validUntil[name] = 0;
      }
    }
  }
  function expireCrewStatus() {
    const expires = Date.parse(display?.crew?.expires_at);
    if (!Number.isFinite(expires) || expires > Date.now()) return false;
    // Marquer la revalidation AVANT tout rendu susceptible d'effacer le statut.
    display.crew = null; display.validUntil.crew = 0; display.expiresAt = 0;
    display.crewNeedsRefresh = true;
    crewCache = null;
    clearTimeout(crewTimer);
    return true;
  }
  function scheduleStaleExpiry() {
    clearTimeout(staleTimer);
    if (!display) return;
    const deadlines = Object.entries(display.validUntil)
      .filter(([name]) => granted(name, display[name]))
      .map(([, expires]) => expires + CHECK_TIMEOUT);
    if (!deadlines.length) return;
    staleTimer = setTimeout(() => {
      // Cette échéance ne dépend ni du nombre d'essais ni de la génération Auth.
      // Seule une réponse positive vérifiée peut la repousser.
      expireStalePermissions();
      paintPermissions();
      scheduleStaleExpiry();
    }, Math.max(0, Math.min(...deadlines) - Date.now()));
  }
  function paintPermissions() {
    if (!display || display.scope !== sessionKey) return;
    expireStalePermissions();
    newsLink.hidden = !display.news;
    journalLink.hidden = !display.journal;
    const crew = display.crew;
    crewLink.hidden = !['admin', 'helper'].includes(crew?.role);
    crewLink.href = crew?.role === 'admin' ? '#crewmongus/admin' : '#crewmongus/entry';
    if (crewLabel) crewLabel.textContent = crew?.role === 'admin' ? 'Gestion' : 'Saisie';
    renderTools();
    notifyPermissions();
  }
  function scheduleCrewExpiry() {
    clearTimeout(crewTimer);
    const expires = Date.parse(display?.crew?.expires_at);
    if (!Number.isFinite(expires)) return;
    const scope = sessionKey;
    crewTimer = setTimeout(() => {
      if (!display || scope !== sessionKey) return;
      expireCrewStatus();
      paintPermissions();
      if (displayIsVisible()) void ensureDisplayPermissions();
    }, Math.max(0, expires - Date.now()));
  }
  function scheduleDisplayExpiry() {
    clearTimeout(displayTimer);
    if (!display || !displayIsVisible()) return;
    const expires = display.expiresAt;
    if (!Number.isFinite(expires) || expires <= Date.now()) return;
    displayTimer = setTimeout(() => {
      if (display && displayIsVisible()) void ensureDisplayPermissions();
    }, Math.min(expires - Date.now(), 2147483647));
  }
  function displayIsVisible() {
    if (document.visibilityState === 'hidden') return false;
    const news = document.querySelector('#page-phasmophobia [data-phasma-section="news"]');
    const page = document.getElementById('page-phasmophobia');
    return menuIsOpen() || Boolean(news?.open && !page?.hidden);
  }
  function scheduleSessionExpiry() {
    clearTimeout(sessionTimer);
    const expires = sessionExpires;
    if (!Number.isFinite(expires) || expires <= Date.now()) return;
    sessionTimer = setTimeout(() => {
      if (sessionExpires <= Date.now()) invalidateSession();
      else scheduleSessionExpiry();
    }, Math.min(expires - Date.now(), 2147483647));
  }
  // Ce cache ne sert qu'aux raccourcis. Les consommateurs métier continuent
  // à vérifier leurs sessions, RLS et autorisations serveur.
  function ensureDisplayPermissions() {
    if (sessionKey && sessionExpires <= Date.now()) invalidateSession();
    expireCrewStatus();
    if (display) paintPermissions();
    if (displayFlight?.generation === authGeneration) return displayFlight.promise;
    if (display?.scope === sessionKey && display.expiresAt > Date.now())
      return Promise.resolve(displayPermissions());
    return refresh();
  }
  function refresh() {
    if (signingOut) return Promise.resolve(displayPermissions());
    if (displayFlight?.generation === authGeneration) return displayFlight.promise;
    clearTimeout(verificationTimer);
    const flight = {generation:authGeneration};
    displayFlight = flight;
    flight.promise = refreshDisplay(flight).finally(() => {
      if (displayFlight === flight) {
        displayFlight = null;
        // Crew peut expirer alors qu'un autre service retient encore le lot.
        // Reprendre une seule vérification ensuite, uniquement si elle est vue.
        if (display?.crewNeedsRefresh && displayIsVisible()) setTimeout(() => {
          if (display?.crewNeedsRefresh && displayIsVisible()) void ensureDisplayPermissions();
        }, 0);
      }
    });
    return flight.promise;
  }
  async function refreshDisplay(flight) {
    let request = ++requestNumber;
    const current = () => request === requestNumber && !signingOut;
    // Un budget commun borne aussi le maintien visuel pendant la revalidation.
    const deadline = Date.now() + CHECK_TIMEOUT;
    const wait = promise => bounded(promise, deadline - Date.now());
    if (!lastIdentity) status.textContent = 'Vérification de la connexion…';
    showNote('');
    try {
      const auth = await wait(getClient());
      if (!current()) return displayPermissions();
      const local = await wait(auth.auth.getSession());
      if (!current()) return displayPermissions();
      if (local.error) throw local.error;
      const session = captureSession('READ', local.data?.session);
      // Si getSession découvre un autre compte, les anciennes réponses sont
      // invalidées avant de reprendre cette vérification dans sa nouvelle portée.
      request = requestNumber; flight.generation = authGeneration;
      if (!session) { stopVerification(); setAnonymous(); notifyAuth(null); return displayPermissions(); }
      const {data, error} = await wait(auth.auth.getUser());
      if (!current()) return displayPermissions();
      if (error && temporaryFailure(error)) {
        pauseVerification();
        return displayPermissions();
      }
      if (error || !data?.user || data.user.id !== session.user.id) {
        invalidateSession();
        if (error) showNote('Vérifie ton compte en te reconnectant à Twitch.');
        return displayPermissions();
      }
      const user = data.user;
      const resumed = verificationPending;
      stopVerification();
      const username = String(user.user_metadata?.preferred_username ||
        user.user_metadata?.user_name || user.user_metadata?.name || '').slice(0, 60);
      status.textContent = username ? 'Connecté · ' + username : 'Compte Twitch connecté';
      signin.hidden = true;
      signout.hidden = false;
      if (signoutAll) signoutAll.hidden = false;
      paintAccountAvatar(toggle, user, username || 'Mon compte', 'site-account-avatar');
      toggle.classList.add('has-account-avatar');
      if (!display || display.scope !== sessionKey)
        display = {scope:sessionKey, userId:user.id, news:false, journal:false, crew:null, validUntil:{}, crewNeedsRefresh:false};
      display.expiresAt = Date.now() + DISPLAY_TTL;
      scheduleDisplayExpiry();
      notifyAuth(user.id, resumed);
      const failures = [];
      async function check(name, operation, fallback, message) {
        let value;
        try { value = await wait(operation()); }
        catch { value = fallback; if (message) failures.push(message); }
        if (!current()) return;
        display[name] = value;
        display.validUntil[name] = granted(name, value) ? Date.now() + DISPLAY_TTL : 0;
        scheduleStaleExpiry();
        if (name === 'crew') { display.crewNeedsRefresh = false; scheduleCrewExpiry(); }
        paintPermissions();
      }
      await Promise.all([
        check('news', () => canManageNews(auth, user.id), false, 'Vérification des droits News indisponible.'),
        check('journal', () => canManageJournal(auth, user.id), false),
        check('crew', () => getCrewAccess(), null, 'Vérification des droits Crew indisponible.')
      ]);
      if (!current()) return displayPermissions();
      if (display.crew?.notice === 'twitch_reconnect_required' && !display.crew.role)
        failures.push('Reconnecte Twitch pour vérifier ton accès Crew.');
      showNote(failures.join(' '));
    } catch (error) {
      if (current()) {
        if (temporaryFailure(error)) pauseVerification();
        else invalidateSession();
      }
    }
    return displayPermissions();
  }
  async function signIn({ target = window } = {}) {
    signin.disabled = true;
    showNote('');
    try {
      const auth = await getClient();
      try {
        const news = document.querySelector('#page-phasmophobia [data-phasma-section="news"]');
        target.sessionStorage.setItem(RETURN_KEY, JSON.stringify({
          hash: window.location.hash || '#accueil',
          reopenNews: Boolean(news?.open)
        }));
      } catch { /* Stockage de session facultatif. */ }
      const { data, error } = await auth.auth.signInWithOAuth({
        provider: 'twitch',
        options: { redirectTo: window.location.origin + window.location.pathname,
          scopes: 'user:read:email user:read:moderated_channels',
          ...(target === window ? {} : { skipBrowserRedirect: true }) }
      });
      if (error) throw error;
      if (target !== window) {
        const authorize = new URL(data?.url);
        if (authorize.origin !== PROJECT_URL || authorize.pathname !== '/auth/v1/authorize' || target.closed) {
          throw new Error('Autorisation Twitch indisponible.');
        }
        target.location.replace(authorize.href);
      }
    } catch {
      try { target.sessionStorage.removeItem(RETURN_KEY); } catch {}
      showNote('Connexion Twitch impossible. Vérifie les redirections OAuth.');
      return false;
    } finally {
      signin.disabled = false;
    }
  }
  async function signOut(scope = 'local') {
    if (signingOut) return;
    const everywhere = scope === 'global', expectedSession = sessionKey;
    if (everywhere && (!expectedSession || verificationPending || !lastIdentity)) return;
    if (everywhere && !window.confirm('Déconnecter ce compte du portail et du jeu sur tous les navigateurs et appareils ?')) return;
    signout.disabled = true;
    if (signoutAll) signoutAll.disabled = true;
    signingOut = true;
    invalidateSession(true);
    showNote('');
    try {
      const auth = await getClient();
      try { await getCrewAccess({action:'revoke',expectedSession}); } catch { /* Bail Crew borné à 5 minutes. */ }
      if (expectedSession) {
        const latest = await auth.auth.getSession();
        if (latest.error || sessionScope(latest.data?.session) !== expectedSession) throw Error('session_changed');
      }
      const { error } = await auth.auth.signOut({scope: everywhere ? 'global' : 'local'});
      invalidateSession();
      if (error) throw error;
      setAnonymous();
      notifyAuth(null);
      setOpen(false);
    } catch {
      signingOut=false;await refresh();
      showNote('Déconnexion impossible. Réessaie.');
    } finally {
      signingOut=false;signout.disabled = false;
      if (signoutAll) signoutAll.disabled = false;
    }
  }

  // Restaurer le parcours sur le portail après le retour OAuth, sans stocker de jeton.
  let returning = false;
  try {
    const saved = sessionStorage.getItem(RETURN_KEY);
    if (saved) {
      returning = true;
      sessionStorage.removeItem(RETURN_KEY);
      const details = JSON.parse(saved);
      if (typeof details.hash === 'string' && /^#[a-z0-9/_-]{1,160}$/i.test(details.hash)) {
        window.location.hash = details.hash;
      }
      if (details.reopenNews === true) {
        const news = document.querySelector('#page-phasmophobia [data-phasma-section="news"]');
        if (news) news.open = true;
      }
    }
  } catch { /* Navigateur ou stockage indisponible. */ }

  // Réutiliser le cache et sa requête en cours dès que le compte est ciblé.
  function warmAccountMenu() {
    if (sessionKey && !menuIsOpen() && document.visibilityState !== 'hidden')
      void ensureDisplayPermissions();
  }
  // Le bouton et le panneau sont séparés par un espace. Un seul délai couvre les deux.
  for (const area of [toggle, menu]) {
    area.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      clearTimeout(menuCloseTimer);
      if (area === toggle) warmAccountMenu();
    });
    area.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse' || !menuIsOpen()) return;
      clearTimeout(menuCloseTimer);
      menuCloseTimer = setTimeout(() => {
        if (!menu.querySelector(':focus-visible')) setOpen(false);
      }, 500);
    });
  }
  root.addEventListener('focusout', event => {
    if (event.relatedTarget && !root.contains(event.relatedTarget) && !root.matches(':hover')) setOpen(false);
  });
  toggle.addEventListener('focus', warmAccountMenu);
  toggle.addEventListener('click', () => {
    const next = !menuIsOpen();
    setOpen(next);
    if (next) void ensureDisplayPermissions();
  });
  menu.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    if (link.hasAttribute('data-contact-mine-open')) toggle.focus();
    setOpen(false);
  });
  signin.addEventListener('click', () => void signIn());
  signout.addEventListener('click', () => void signOut());
  signoutAll?.addEventListener('click', () => void signOut('global'));
  retryCheck?.addEventListener('click', () => { verificationAttempt = 0; void refresh(); });
  window.addEventListener?.('online', resumeVerification);
  document.addEventListener('click', event => {
    if (!root.contains(event.target)) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuIsOpen()) {
      if (home?.hidden) {
        switchPane(false);
        return;
      }
      setOpen(false);
      toggle.focus();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (sessionKey && sessionExpires <= Date.now()) invalidateSession();
    if (verificationPending) return resumeVerification();
    if (display) paintPermissions();
    scheduleDisplayExpiry();
    if (sessionKey && displayIsVisible()) void ensureDisplayPermissions();
  });
  setAnonymous();
  setOpen(false);
  // Une session locale existante est revérifiée dès l'arrivée sur le site.
  // Le visiteur anonyme conserve le chargement différé du fournisseur.
  const authQuery = new URLSearchParams(window.location.search);
  let savedSession = false;
  try { savedSession = Boolean(localStorage.getItem('sb-supabase-auth-token')); } catch { /* Stockage indisponible. */ }
  if (authQuery.get('crew_auth') !== '1' && (returning || authQuery.has('code') || savedSession)) refresh();
  window.DEADELUSTV_AUTH = Object.freeze({ get userId() { return verificationPending ? null : lastIdentity; }, get verificationPending() { return verificationPending; }, get signingOut() { return signingOut; }, get displayPermissions() { return displayPermissions(); }, getClient, refresh, ensureDisplayPermissions, updateDisplayVisibility: scheduleDisplayExpiry, signIn, signOut, getCrewAccess, canManageNews, canManageJournal });
})();



