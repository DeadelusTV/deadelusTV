/* Le panneau hors live remplace entièrement le lecteur ; aucun décor sur le live. */
(() => {
  'use strict';
  let sdkPromise;
  function loadSDK() {
    if (window.Twitch?.Player) return Promise.resolve(window.Twitch);
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://player.twitch.tv/js/embed/v1.js';
      script.async = true;
      const timeout = setTimeout(failed, 20000);
      function failed() {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('Lecteur Twitch indisponible'));
      }
      script.onerror = failed;
      script.onload = () => {
        clearTimeout(timeout);
        if (window.Twitch?.Player) resolve(window.Twitch);
        else failed();
      };
      document.head.append(script);
    }).catch(error => { sdkPromise = null; throw error; });
    return sdkPromise;
  }

  class ChannelPlayer {
    constructor(root, config) {
      this.root = root;
      this.config = config;
      this.generation = 0;
      this.active = false;
      this.state = 'loading';
      root.replaceChildren();
      const panel = document.createElement('div');
      panel.className = 'twitch-offline-panel';
      const image = document.createElement('img');
      this.offlineImage = image;
      image.alt = '';
      image.width = 853;
      image.height = 480;
      image.className = 'twitch-offline-image';
      // Texte néon indépendant du bandeau, pour modifier l'horaire sans refaire l'image.
      const neon = document.createElement('div');
      neon.className = 'twitch-neon-message';
      neon.setAttribute('aria-label', 'Écran hors ligne');
      const neonTitle = document.createElement('strong');
      neonTitle.className = 'twitch-neon-title';
      const neonText = String(config.offlineTitle || 'HORS LIGNE');
      neonTitle.setAttribute('aria-label', neonText);
      neonTitle.dataset.text = neonText; // double de halo bleu derrière les lettres
      for (const character of neonText) {
        const letter = document.createElement('span');
        letter.className = 'letter';
        letter.textContent = character === ' ' ? '\u00a0' : character;
        letter.setAttribute('aria-hidden', 'true');
        neonTitle.append(letter);
      }
      const neonSubtitle = document.createElement('span');
      neonSubtitle.className = 'twitch-neon-subtitle';
      neonSubtitle.textContent = String(config.offlineSubtitle || 'Rendez-vous à 21h en live');
      neon.append(neonTitle, neonSubtitle);
      const copy = document.createElement('div');
      copy.className = 'twitch-offline-copy';
      const badge = document.createElement('span');
      badge.className = 'twitch-offline-badge';
      const title = document.createElement('strong');
      title.className = 'twitch-offline-title';
      const description = document.createElement('p');
      const link = document.createElement('a');
      link.className = 'btn btn-gold';
      link.href = config.twitch;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Voir la chaîne Twitch ↗';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'twitch-check-button';
      retry.textContent = 'Vérifier le live';
      retry.addEventListener('click', () => this.check());
      const actions = document.createElement('div');
      actions.className = 'twitch-offline-actions';
      actions.append(link, retry);
      copy.append(badge, title, description, actions);
      panel.append(image, neon, copy);
      const mount = document.createElement('div');
      mount.id = 'twitch-live-mount';
      mount.className = 'twitch-live-mount';
      mount.hidden = true;
      const controls = document.createElement('div');
      controls.className = 'twitch-playback-help';
      controls.hidden = true;
      const play = document.createElement('button');
      play.type = 'button';
      play.textContent = 'Démarrer le live';
      play.className = 'btn btn-gold';
      play.addEventListener('click', () => {
        try { this.instance?.play(); } catch { /* Le lien Twitch reste disponible. */ }
      });
      controls.append(play);
      root.append(panel, mount);
      root.after(controls);
      Object.assign(this, {panel, mount, controls, badge, title, description, retry, neon, copy, link});
      // Retirer immédiatement toute iframe si le visiteur retire son accord.
      this.onConsentChange = event => {
        if (!this.active) return;
        // Changer YouTube ne doit pas couper le direct Twitch.
        const changed = event.detail?.changedServices;
        if (Array.isArray(changed) && !changed.includes('twitch')) return;
        this.check();
      };
      window.addEventListener('deadelustv:consent-change', this.onConsentChange);
      // Preparer l'ancre et le conteneur persistant AVANT toute creation d'iframe.
      window.DEADELUSTV_TWITCH_FLOAT?.setup(root, controls, this);
      this.setState('loading');
      this.onVisibility = () => {
        this.updateFlicker();
        if (!document.hidden && this.active && this.state !== 'live') this.check();
      };
      document.addEventListener('visibilitychange', this.onVisibility);
      window.addEventListener('online', this.onVisibility);
    }

    setState(state) {
      this.state = state;
      this.root.dataset.mode = state;
      const live = state === 'live';
      this.mount.hidden = !live;
      this.panel.hidden = live;
      this.neon.hidden = state !== 'offline';
      // Pendant le chargement, seul le bandeau reste visible (sans texte ni bouton).
      this.copy.hidden = state === 'offline' || state === 'loading';
      this.updateFlicker();
      if (!live) this.controls.hidden = true;
      const messages = {
        loading: ['TWITCH', 'Le live DeadelusTV', 'Vérification du direct…'],
        offline: ['HORS LIVE', 'On se retrouve au prochain live.', 'Le direct démarrera ici dès son retour.'],
        unknown: ['TWITCH', 'Retrouvons-nous sur Twitch.', 'Le statut du direct est momentanément indisponible.'],
        small: ['TWITCH', 'Le live vous attend sur Twitch.', 'Ouvre la chaîne pour regarder le direct ou les rediffusions.'],
        blocked: ['EN DIRECT', 'Regarde le live sur Twitch.', 'Le lecteur intégré reste désactivé puisque tu as refusé ses cookies.']
      };
      if (messages[state]) {
        [this.badge.textContent, this.title.textContent, this.description.textContent] = messages[state];
      }
      this.retry.hidden = ['loading', 'small', 'blocked'].includes(state);
      const linkLabel = state === 'blocked' ? 'Regarder sur Twitch' : 'Voir la chaîne Twitch';
      this.link.textContent = linkLabel + ' ↗';
      this.link.setAttribute('aria-label', linkLabel + ' (nouvel onglet)');
      window.DEADELUSTV_TWITCH_FLOAT?.onState(state);
    }

    updateFlicker() {
      clearTimeout(this.flickerTimer);
      this.neon.querySelectorAll('.letter.flicker').forEach(letter => letter.classList.remove('flicker'));
      if (this.state !== 'offline' || document.hidden ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const loop = () => {
        this.flickerTimer = setTimeout(() => {
          if (this.state !== 'offline' || document.hidden) return;
          const letters = [...this.neon.querySelectorAll('.letter')]
            .filter(letter => letter.textContent.trim());
          const count = Math.random() < .23 ? 2 : 1;
          for (let i = 0; i < count && letters.length; i++) {
            const index = Math.floor(Math.random() * letters.length);
            const letter = letters.splice(index, 1)[0];
            letter.classList.remove('flicker');
            void letter.offsetWidth;
            letter.classList.add('flicker');
            letter.addEventListener('animationend',
              () => letter.classList.remove('flicker'), {once: true});
          }
          loop();
        }, 2100 + Math.random() * 4100);
      };
      loop();
    }

    stop() {
      this.generation++;
      clearTimeout(this.watchdog);
      clearTimeout(this.poll);
      clearTimeout(this.startupTimer);
      cancelAnimationFrame(this.startupFrame);
      try { this.instance?.destroy(); } catch { /* Supprimer l'iframe suffit au repli. */ }
      this.instance = null;
      this.mount.replaceChildren();
      this.mount.hidden = true;
      this.controls.hidden = true;
    }

    scheduleCheck() {
      clearTimeout(this.poll);
      this.poll = setTimeout(() => {
        if (this.active && !document.hidden && this.state !== 'live') this.check();
        else if (this.active && this.state !== 'live') this.scheduleCheck();
      }, 60000);
    }

    async check(showLive = false) {
      if (!this.active) return;
      this.stop();
      const generation = this.generation;
      const current = () => this.active && generation === this.generation;
      if (this.state === 'live') {
        this.setState(window.DEADELUSTV_CONSENT?.hasTwitchConsent() ? 'loading' : 'blocked');
      }
      try {
        // Aucune ressource Twitch ne doit être chargée pour interroger le statut.
        // L'endpoint même origine est fourni par le serveur OVH, avec clé API secrète.
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), 8000);
        let status;
        try {
          const response = await fetch(this.config.twitchStatusUrl || '/api/twitch-status', {
            method: 'GET', credentials: 'same-origin',
            cache: 'no-store', signal: abort.signal
          });
          if (!response.ok) throw new Error('Statut Twitch indisponible');
          status = await response.json();
        } finally {
          clearTimeout(timer);
        }
        if (!current()) return;
        if (!status || typeof status.live !== 'boolean') throw new Error('Statut Twitch invalide');
        // Conserver le panneau si le statut confirmé est identique.
        if (!status.live || !window.DEADELUSTV_CONSENT?.hasTwitchConsent()) {
          const state = status.live ? 'blocked' : 'offline';
          if (state !== this.state) this.setState(state);
          this.scheduleCheck();
          return;
        }
        showLive = true;
        this.setState('live');
        const Twitch = await loadSDK();
        if (!current() || !window.DEADELUSTV_CONSENT?.hasTwitchConsent()) return;
        if (showLive) {
          // Twitch vérifie la visibilité au chargement de l'iframe : créer un
          // nouveau lecteur après affichage du cadre, plutôt que réutiliser la sonde masquée.
          await new Promise(resolve => requestAnimationFrame(resolve));
          if (!current()) return;
        }
        const parents = [location.hostname, ...(this.config.twitchExtraParents || [])];
        this.instance = new Twitch.Player(this.mount.id, {
          channel: this.config.channel,
          width: '100%', height: '100%',
          parent: [...new Set(parents)], autoplay: showLive, muted: true
        });
        const instance = this.instance;
        const listen = (event, callback) => instance.addEventListener(event, () => {
          if (current()) callback();
        });
        let ready = false;
        let online = false;
        let startupQueued = false;
        const beginPlayback = () => {
          if (!showLive || !ready || !online || startupQueued) return;
          startupQueued = true;
          this.startupFrame = requestAnimationFrame(() => {
            if (!current() || this.state !== 'live') return;
            this.startupTimer = setTimeout(() => {
              if (current() && this.state === 'live') this.controls.hidden = false;
            }, 8000);
            try {
              instance.setMuted(true);
              instance.play();
            } catch {
              clearTimeout(this.startupTimer);
              this.controls.hidden = false;
            }
          });
        };
        listen(Twitch.Player.READY, () => {
          ready = true;
          instance.setMuted(true);
          beginPlayback();
        });
        listen(Twitch.Player.OFFLINE, () => {
          online = false;
          this.stop();
          this.setState('offline');
          this.scheduleCheck();
        });
        listen(Twitch.Player.ONLINE, () => {
          if (!showLive || this.state !== 'live') {
            this.check(true);
            return;
          }
          clearTimeout(this.watchdog);
          clearTimeout(this.poll);
          online = true;
          beginPlayback();
        });
        // PLAYING peut également concerner une rediffusion : seul ONLINE confirme le direct.
        listen(Twitch.Player.PLAYING, () => {
          if (this.state === 'live') {
            clearTimeout(this.startupTimer);
            this.controls.hidden = true;
          }
        });
        listen(Twitch.Player.PLAYBACK_BLOCKED, () => {
          if (this.state === 'live') {
            clearTimeout(this.startupTimer);
            this.controls.hidden = false;
          }
        });
        // Une fin de lecture ne prouve pas que la chaîne est hors ligne.
        listen(Twitch.Player.ENDED, () => {
          clearTimeout(this.startupTimer);
          cancelAnimationFrame(this.startupFrame);
          if (this.state === 'live') this.setState('unknown');
          this.scheduleCheck();
        });
        this.watchdog = setTimeout(() => {
          if (current() && this.state === 'loading') {
            this.setState('unknown');
            this.scheduleCheck();
          } else if (current() && showLive && this.state === 'live') {
            this.controls.hidden = false;
          }
        }, 20000);
      } catch {
        if (!current()) return;
        if (!['offline', 'blocked', 'unknown'].includes(this.state)) this.setState('unknown');
        this.scheduleCheck();
      }
    }

    sync() {
      const float = window.DEADELUSTV_TWITCH_FLOAT;
      // La section Accueil peut etre masquee mais le lecteur rester flottant.
      const visible = float ? float.isHomeVisible() : !this.root.closest('[data-page]').hidden;
      if (visible && !this.offlineImage.src) this.offlineImage.src = 'assets/twitch-offline.jpg';
      const persist = !visible && float?.shouldPersist(this);
      float?.refresh();
      const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
      // Un dock volontairement masque mesure 0px pendant une reprise sur un autre onglet.
      const largeEnough = persist || this.root.clientWidth >= 400;
      if ((!visible && !persist) || !secure || !largeEnough) {
        this.active = false;
        this.stop();
        this.setState(!visible ? 'loading' : !largeEnough ? 'small' : 'unknown');
        this.retry.hidden = true;
        return;
      }
      if (this.active) { float?.refresh(); return; }
      this.active = true;
      this.check();
    }
  }

  let controller;
  window.DEADELUSTV_TWITCH = {
    sync(root, config) {
      if (!controller) controller = new ChannelPlayer(root, config);
      controller.sync();
    }
  };
})();
