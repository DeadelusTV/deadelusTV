'use strict';
/* Liens publics. Ne jamais ajouter de secret dans ce fichier.
   Ajouter les éventuels domaines parents Twitch ici si le portail est intégré ailleurs. */
window.DEADELUSTV_CONFIG = Object.freeze({
  channel:'deadelustv',
  twitchBroadcasterId:'99977368',
  twitchStatusUrl:'/api/twitch-status', // Endpoint même origine hébergé sur OVH (pas de secret côté client).
  twitch:'https://www.twitch.tv/deadelustv',
  youtube:'https://www.youtube.com/@deadelustv',
  youtubeVideos:'https://www.youtube.com/@deadelustv/videos',
  youtubeShorts:'https://www.youtube.com/@deadelustv/shorts',
  phasmoShortsPlaylist:'https://www.youtube.com/playlist?list=PL-fyrrZ6KfGkn4a2bt07-HqyjIncP_X7g',
  tiktok:'https://www.tiktok.com/@deadelustv',
  discord:'https://discord.gg/eMhE3uSHQS',
  crewmongus:'#crewmongus',
  pavillonNoir:'#pavillon-noir',
  phasmoVideos:'https://www.youtube.com/@deadelustv/search?query=phasmophobia',
  offlineTitle:'HORS LIGNE',
  offlineSubtitle:'Rendez-vous à 21h en live',
  twitchExtraParents:[] // Si le portail est lui-même dans une iframe.
});
