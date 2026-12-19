'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {fixture, tick, deferred} = require('./helpers/site-auth-fixture.cjs');
const all = {phasmo_news_editors:true, phasmo_journal_editors:true, crew:'admin', staff:true};
const origin = 'https://deadelustv.pages.dev';

function scenario(name, options, run) {
  test(name, async () => {
    const p = fixture({origin, contact:true, ...options});
    try {
      await p.api.refresh();
      await tick();
      p.click();
      await tick();
      await run(p);
      assert.equal(p.calls.some(call => call.name === 'tcg_is_admin'), false);
      assert.equal(p.$('site-account-menu').querySelector('[href*="admin-auth"]'), null);
      assert.equal(p.$('site-account-admin-login'), null);
      assert.equal(p.$('site-account-dcg-admin-link'), null);
    } finally { p.close(); }
  });
}
const shown = element => !element.closest('[hidden]');
const find = (p, selector) => p.$('site-account-menu').querySelector(selector);
const escape = p => p.w.document.dispatchEvent(new p.w.KeyboardEvent('keydown', {key:'Escape'}));

for (const user of [null, 'viewer']) {
  scenario('no management controls for ' + (user || 'guest'), {user, rights:{admin:true}}, async p => {
    assert.equal(shown(p.$('site-account-manage')), false);
    assert.equal(shown(p.$('site-account-tools')), false);
    assert.equal(shown(find(p, '[data-contact-mine-open]')), Boolean(user));
    assert.equal(shown(p.$('site-account-signin')), !user);
    assert.equal(shown(p.$('site-account-signout')), Boolean(user));
  });
}

for (const [rights, href] of [
  [{phasmo_news_admins:true}, 'modules/phasmophobia/editor-private.html'],
  [{phasmo_journal_editors:true}, 'modules/phasmophobia/journal-editor.html'],
  [{crew:'helper'}, '#crewmongus/entry'],
  [{crew:'admin'}, '#crewmongus/admin'],
  [{staff:true}, 'admin/access-center.html']
]) {
  scenario('one permission gives a direct link to ' + href, {rights}, async p => {
    const tools = p.$('site-account-tools');
    assert.equal(shown(p.$('site-account-manage')), false);
    assert.equal(shown(p.$('site-account-back')), false);
    assert.equal(tools.classList.contains('is-direct'), true);
    assert.deepEqual([...tools.querySelectorAll('a')].filter(shown).map(a => a.getAttribute('href')), [href]);
    if (rights.crew) assert.equal(find(p, '[data-account-crew-label]').textContent, rights.crew === 'helper' ? 'Saisie' : 'Gestion');
  });
}

scenario('all permissions, separate badges, keyboard return, reopening without extra calls', {rights:all}, async p => {
  const manage = p.$('site-account-manage'), back = p.$('site-account-back'), tools = p.$('site-account-tools');
  const doc = p.w.document, calls = p.calls.length;
  assert.equal(shown(manage), true);
  assert.equal(shown(tools), false);
  assert.equal(find(p, '[data-contact-unread]').textContent, '2');
  assert.equal(manage.querySelector('[data-account-pending]').textContent, '1');
  manage.focus();
  manage.click();
  assert.equal(doc.activeElement, back);
  assert.equal(manage.getAttribute('aria-expanded'), 'true');
  assert.equal(shown(find(p, '[data-contact-mine-open]')), false);
  assert.equal(shown(p.$('site-account-signout')), false);
  assert.deepEqual([...tools.querySelectorAll('h3')].filter(shown).map(h => h.textContent), ['Phasmophobia','Crew’mong Us','Site']);
  assert.equal([...tools.querySelectorAll('a')].filter(shown).length, 4);
  assert.equal(find(p, '[data-contact-admin-open] [data-account-pending]').textContent, '1');
  back.click();
  assert.equal(doc.activeElement, manage);
  manage.click();
  escape(p);
  assert.equal(doc.activeElement, manage);
  assert.equal(shown(tools), false);
  escape(p);
  assert.equal(doc.activeElement, p.$('site-account-toggle'));
  p.click();
  manage.click();
  doc.body.click();
  p.click();
  await tick();
  assert.equal(shown(manage), true);
  assert.equal(shown(tools), false);
  assert.equal(p.calls.length, calls);
});

scenario('empty sections stay hidden and a revoked permission returns to the remaining shortcut',
  {rights:{phasmo_news_editors:true, crew:'helper'}}, async p => {
    p.$('site-account-manage').click();
    assert.equal(shown(p.$('site-account-journal-link')), false);
    assert.equal(shown(find(p, '[data-contact-admin-open]').closest('section')), false);
    assert.equal(shown(p.$('site-account-crew-link')), true);
    p.rights({crew:'helper'});
    await p.api.refresh();
    assert.equal(shown(p.$('site-account-manage')), false);
    assert.equal(shown(p.$('site-account-back')), false);
    assert.equal(shown(p.$('site-account-crew-link')), true);
    assert.equal(shown(p.$('site-account-signout')), true);
    p.rights({});
    await p.api.refresh();
    assert.equal(shown(p.$('site-account-tools')), false);
  });

scenario('late staff access joins the drawer, then clears on signout', {rights:all, contact:true}, async p => {
  const wait = deferred();
  p.handlers.site_support_access = () => wait.promise;
  p.rights({crew:'helper'});
  p.change('bob');
  await p.advance(0);
  assert.equal(shown(p.$('site-account-manage')), false);
  assert.equal(shown(find(p, '[data-contact-admin-open]')), false);
  wait.resolve({data:{staff:true, new_count:2, updates_count:1, my_unread:0}});
  await tick();
  assert.equal(shown(p.$('site-account-manage')), true);
  assert.equal(find(p, '[data-account-pending]').textContent, '3');
  p.$('site-account-manage').click();
  assert.equal(shown(find(p, '[data-contact-admin-open]')), true);
  p.change(null);
  assert.equal(shown(p.$('site-account-tools')), false);
  assert.equal(find(p, '[data-account-pending]').hidden, true);
  assert.equal(shown(p.$('site-account-signin')), true);
});
