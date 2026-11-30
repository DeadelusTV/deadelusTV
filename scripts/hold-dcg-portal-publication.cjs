'use strict';
// Guard the official OVH publication of this branch's portal sources.
if (process.argv.includes('--publication')) {
  console.error('DCG_PORTAL_PUBLICATION_HOLD: publication du portail sur OVH interdite depuis ces sources TEST.');
  process.exitCode = 1;
}
