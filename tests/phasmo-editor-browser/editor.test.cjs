const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { before, after, test } = require('node:test');
const { chromium } = require('playwright');

const publicRoot = path.resolve(process.env.PHASMO_EDITOR_PUBLIC_ROOT || path.join(__dirname, '../../public'));
const editorPath = '/modules/phasmophobia/editor-private.html';
const storageKey = 'deadelustv.phasmo.editor.wysiwyg.v1';
let server, browser, origin;

before(async () => {
  // Serve the real editor UI and engine, with local drafts and no account/API.
  server = http.createServer(async (request, response) => {
    const file = path.resolve(publicRoot, '.' + new URL(request.url, 'http://localhost').pathname);
    if (!file.startsWith(publicRoot + path.sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      let body = await fs.readFile(file);
      if (file.endsWith('editor-private.html')) {
        body = body.toString().replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
          .replace('id="editor-private-content" hidden', 'id="editor-private-content"')
          .replace('id="editor-private-gate"', 'id="editor-private-gate" hidden')
          .replace('</body>', '<script src="editor-native.js"></script></body>');
      }
      response.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript',
        '.css': 'text/css' })[path.extname(file)] || 'application/octet-stream');
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ headless: true, channel: process.env.PHASMO_BROWSER_CHANNEL || undefined });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

function draft(content) {
  return { selectedId: 'regression', drafts: [{ id: 'regression', title: 'Recette éditeur',
    doc: { type: 'doc', content } }] };
}

async function openEditor(t, content, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no uncaught editor errors'); });
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(origin + '/')) return route.continue();
    if (url.startsWith('https://media.example.test/')) return route.fulfill({ contentType: 'image/gif',
      body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') });
    return route.abort();
  });
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
  }, { key: storageKey, value: draft(content) });
  await page.goto(origin + editorPath);
  await page.waitForSelector('#wys-editor[contenteditable="true"]');
  return page;
}

const paragraph = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });
function normalized(doc) {
  return JSON.parse(JSON.stringify(doc, (key, value) => key === 'marks'
    ? [...value].sort((a, b) => a.type.localeCompare(b.type)) : value));
}

async function selectText(page, index, start, end = start, backward = false) {
  await page.evaluate(({ index, start, end, backward }) => {
    const root = document.querySelector('#wys-editor');
    const node = root.children[index].firstChild;
    root.focus({ preventScroll: true });
    getSelection().setBaseAndExtent(node, backward ? end : start, node, backward ? start : end);
  }, { index, start, end, backward });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
}

async function format(page, name) {
  await page.locator(`[data-format="${name}"]`).click();
}

async function activeStyles(page) {
  return page.evaluate(() => Object.fromEntries(['bold', 'italic', 'underline'].map(name =>
    [name, { actual: document.queryCommandState(name),
      button: document.querySelector(`[data-format="${name}"]`).getAttribute('aria-pressed') === 'true' }])));
}

for (const order of [['bold', 'underline'], ['underline', 'bold'],
  ['bold', 'italic'], ['italic', 'bold'], ['italic', 'underline'], ['underline', 'italic']]) {
  test(`BUG 02: independent typing styles, disable ${order.join(' then ')}`, async t => {
    const page = await openEditor(t, [paragraph('Début : ')]);
    await selectText(page, 0, 8);
    for (const name of order) await format(page, name);
    await page.keyboard.type('STYLE');
    await format(page, order[0]);
    let states = await activeStyles(page);
    assert.deepEqual(states[order[0]], { actual: false, button: false });
    assert.deepEqual(states[order[1]], { actual: true, button: true });
    await format(page, order[1]);
    states = await activeStyles(page);
    for (const name of ['bold', 'italic', 'underline'])
      assert.deepEqual(states[name], { actual: false, button: false }, name);
    await page.keyboard.type('NORMAL');
    await page.locator('#editor-save-now').click();
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).drafts[0].doc, storageKey);
    const styled = saved.content[0].content.find(node => node.text.includes('STYLE'));
    const normal = saved.content[0].content.find(node => node.text.includes('NORMAL'));
    assert.deepEqual(styled.marks.map(mark => mark.type).sort(), [...order].sort());
    assert.equal(normal.marks, undefined);
    await page.reload();
    await page.waitForSelector('#wys-editor[contenteditable="true"]');
    await page.locator('#editor-save-now').click();
    assert.deepEqual(normalized(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).drafts[0].doc, storageKey)), normalized(saved));
  });
}

for (const backward of [false, true]) {
  test(`BUG 01: long article, style menu keeps ${backward ? 'backward selection' : 'caret'} and scroll`, async t => {
    const page = await openEditor(t, Array.from({ length: 100 }, (_, index) => paragraph(`Paragraphe ${index} : ligne à modifier dans un article long.`)));
    await page.evaluate(() => {
      const target = document.querySelector('#wys-editor').children[60];
      window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - 250, behavior: 'instant' });
    });
    await selectText(page, 60, 4, backward ? 18 : 4, backward);
    for (const [value, tag] of [['heading-2', 'H2'], ['heading-3', 'H3'], ['paragraph', 'P'], ['heading-2', 'H2'], ['paragraph', 'P']]) {
      const before = await page.evaluate(() => scrollY);
      // Real focus transfer, including the native select popup and keyboard choice.
      const box = await page.locator('#wys-block-style').boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.keyboard.press('Escape');
      assert.ok(Math.abs(await page.evaluate(() => scrollY) - before) <= 1, `opening the menu must not scroll: ${before} -> ${await page.evaluate(() => scrollY)}`);
      await page.locator('#wys-block-style').selectOption(value);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const state = await page.evaluate(() => {
        const selection = getSelection(), range = selection.getRangeAt(0);
        const target = document.querySelector('#wys-editor').children[60];
        const rect = range.getBoundingClientRect();
        return { y: scrollY, tag: target.tagName, anchor: selection.anchorOffset, focus: selection.focusOffset,
          start: range.startOffset, end: range.endOffset, text: selection.toString(),
          inTarget: target.contains(selection.anchorNode) && target.contains(selection.focusNode),
          visible: rect.top >= document.querySelector('#wys-toolbar').getBoundingClientRect().bottom && rect.bottom < innerHeight };
      });
      assert.equal(state.tag, tag);
      assert.ok(Math.abs(state.y - before) <= 1, `scroll changed from ${before} to ${state.y}`);
      assert.equal(state.start, 4);
      assert.equal(state.end, backward ? 18 : 4);
      assert.equal(state.anchor, backward ? 18 : 4);
      assert.equal(state.focus, 4);
      assert.equal(state.inTarget, true);
      assert.equal(state.visible, true);
    }
  });
}

test('BUG 01: restore a cleared selection after the style menu took focus', async t => {
  const page = await openEditor(t, Array.from({ length: 100 }, (_, index) => paragraph(`Ligne ${index} : conserver cette sélection.`)));
  await page.evaluate(() => {
    const target = document.querySelector('#wys-editor').children[70];
    window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - 250, behavior: 'instant' });
  });
  await selectText(page, 70, 5, 15, true);
  const before = await page.evaluate(() => scrollY);
  await page.locator('#wys-block-style').evaluate(select => select.focus({ preventScroll: true }));
  await page.evaluate(() => getSelection().removeAllRanges());
  await page.locator('#wys-block-style').selectOption('heading-3');
  const state = await page.evaluate(() => ({ y: scrollY, text: getSelection().toString(),
    anchor: getSelection().anchorOffset, focus: getSelection().focusOffset,
    tag: document.querySelector('#wys-editor').children[70].tagName }));
  assert.equal(state.y, before);
  assert.equal(state.text, ' 70 : cons');
  assert.equal(state.anchor, 15);
  assert.equal(state.focus, 5);
  assert.equal(state.tag, 'H3');
});

for (const [command, tag, type] of [['bullet-list', 'ul', 'bulletList'], ['ordered-list', 'ol', 'orderedList']]) {
  test(`non-regression: ${command}, nested list, preview and reopen`, async t => {
    const page = await openEditor(t, [paragraph('Premier'), paragraph('Second'), paragraph('Après')]);
    await page.evaluate(() => {
      const root = document.querySelector('#wys-editor');
      root.focus();
      getSelection().setBaseAndExtent(root.children[0].firstChild, 0, root.children[1].firstChild, 6);
    });
    await format(page, command);
    // Chromium may initially wrap the list in a paragraph; the saved document normalizes it.
    assert.equal(await page.locator(`#wys-editor ${tag} > li`).count(), 2);
    await page.locator(`#wys-editor ${tag} > li`).nth(1).click();
    await format(page, 'indent-list');
    assert.equal(await page.locator(`#wys-editor ${tag} ${tag} li`).count(), 1);
    await format(page, 'outdent-list');
    assert.equal(await page.locator(`#wys-editor ${tag} > li`).count(), 2);
    assert.equal(await page.locator(`#wys-editor ${tag} ${tag} li`).count(), 0);
    await page.locator('#editor-save-now').click();
    const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).drafts[0].doc, storageKey);
    assert.equal(saved.content[0].type, type);
    assert.equal(saved.content[0].content.length, 2);
    await page.locator('#editor-mode-preview').click();
    assert.equal(await page.locator(`#wys-preview-body ${tag} > li`).count(), 2);
    await page.reload();
    await page.waitForSelector('#wys-editor[contenteditable="true"]');
    assert.equal(await page.locator(`#wys-editor > ${tag} > li`).count(), 2);
    assert.match(await page.locator('#wys-editor').innerText(), /Après/);
  });
}

test('non-regression: links and all alignments survive save and reopen', async t => {
  const page = await openEditor(t, [paragraph('Lien utile'), paragraph('Texte restant')]);
  await selectText(page, 0, 0, 4);
  page.once('dialog', dialog => dialog.accept('https://www.kineticgames.co.uk/news'));
  await format(page, 'link');
  assert.equal(await page.locator('#wys-editor a').innerText(), 'Lien');
  for (const alignment of ['center', 'right', 'left']) {
    await format(page, 'align-' + alignment);
    assert.equal(await page.locator('#wys-editor > p').first().evaluate(node => node.style.textAlign), alignment);
  }
  await page.locator('#editor-save-now').click();
  await page.reload();
  await page.waitForSelector('#wys-editor[contenteditable="true"]');
  assert.equal(await page.locator('#wys-editor a').getAttribute('href'), 'https://www.kineticgames.co.uk/news');
  assert.equal(await page.locator('#wys-editor > p').last().innerText(), 'Texte restant');
});

test('non-regression: metadata, plain-text paste, draft switch and deletion stay isolated', async t => {
  const page = await openEditor(t, [paragraph('Original : ')]);
  await page.locator('[data-field="title"]').fill('Recette Phasmo décembre');
  assert.equal(await page.locator('[data-field="slug"]').inputValue(), 'recette-phasmo-decembre');
  await page.locator('[data-field="slug"]').fill('recette-privee');
  await page.locator('[data-field="title"]').fill('Titre modifié');
  assert.equal(await page.locator('[data-field="slug"]').inputValue(), 'recette-privee');
  for (const [field, value] of Object.entries({ excerpt: 'Résumé de recette', publishedAt: '2026-12-09',
    translator: 'Recette', sourceUrl: 'https://www.kineticgames.co.uk/news' }))
    await page.locator(`[data-field="${field}"]`).fill(value);
  await selectText(page, 0, 11);
  await page.evaluate(() => {
    const clipboard = new DataTransfer();
    clipboard.setData('text/plain', 'Collage sûr');
    clipboard.setData('text/html', '<b>HTML indésirable</b>');
    document.querySelector('#wys-editor').dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
  });
  assert.match(await page.locator('#wys-editor').innerText(), /Collage sûr/);
  assert.equal(await page.locator('#wys-editor b, #wys-editor strong').count(), 0);
  await page.locator('#editor-save-now').click();
  await page.locator('#editor-new').click();
  const secondId = await page.locator('[data-draft-id][aria-current="true"]').getAttribute('data-draft-id');
  await page.keyboard.type('Autre brouillon');
  await page.locator('#editor-save-now').click();
  await page.locator('[data-draft-id="regression"]').click();
  assert.match(await page.locator('#wys-editor').innerText(), /Original.*Collage sûr/);
  assert.equal(await page.locator('[data-field="title"]').inputValue(), 'Titre modifié');
  assert.equal(await page.locator('[data-field="translator"]').inputValue(), 'Recette');
  await page.locator(`[data-draft-id="${secondId}"]`).click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#editor-delete').click();
  assert.equal(await page.locator('[data-draft-id]').count(), 1);
  await page.reload();
  await page.waitForSelector('#wys-editor[contenteditable="true"]');
  assert.match(await page.locator('#wys-editor').innerText(), /Collage sûr/);
  assert.equal(await page.locator('[data-field="slug"]').inputValue(), 'recette-privee');
});

test('non-regression: cover, image URL and YouTube card survive preview and reopen', async t => {
  const page = await openEditor(t, [paragraph('Avant les médias')]);
  await page.locator('[data-field="cover"]').fill('https://media.example.test/couverture.gif');
  await page.locator('[data-field="cover"]').dispatchEvent('change');
  await selectText(page, 0, 16);
  page.once('dialog', dialog => dialog.accept('https://media.example.test/image.gif'));
  await page.locator('#wys-image-url').click();
  assert.equal(await page.locator('#wys-editor img').count(), 1);
  page.once('dialog', dialog => dialog.accept('https://youtu.be/abcdefghijk'));
  await page.locator('#wys-video-youtube').click();
  await page.keyboard.type('Après la vidéo');
  assert.equal(await page.locator('#wys-editor [data-youtube-id="abcdefghijk"]').count(), 1);
  await page.locator('#editor-save-now').click();
  await page.reload();
  await page.waitForSelector('#wys-editor[contenteditable="true"]');
  assert.equal(await page.locator('#wys-editor img[src="https://media.example.test/image.gif"]').count(), 1);
  assert.match(await page.locator('#wys-editor').innerText(), /Après la vidéo/);
  await page.locator('#editor-mode-preview').click();
  assert.equal(await page.locator('#wys-preview-heading img.phasma-news-article-cover').count(), 1);
  assert.equal(await page.locator('#wys-preview-body [data-youtube-id="abcdefghijk"]').count(), 1);
  assert.equal(await page.locator('#wys-preview-body iframe').count(), 0);
  await page.locator('#wys-preview-body .phasma-youtube-play').click();
  assert.match(await page.locator('#wys-preview-body iframe').getAttribute('src'), /youtube-nocookie\.com\/embed\/abcdefghijk/);
});

test('non-regression: JSON export/import creates a copy and rejects malformed input', async t => {
  const page = await openEditor(t, [paragraph('Contenu à exporter')]);
  await selectText(page, 0, 0, 7);
  await format(page, 'bold');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#editor-export').click();
  const download = await downloadPromise;
  const bytes = await fs.readFile(await download.path());
  const exported = JSON.parse(bytes.toString());
  assert.equal(exported.schemaVersion, 2);
  assert.equal(exported.status, 'draft');
  assert.equal(exported.article.document.content[0].content[0].marks[0].type, 'bold');
  await page.locator('#editor-import-file').setInputFiles({ name: 'recette.json', mimeType: 'application/json', buffer: bytes });
  await page.waitForFunction(() => document.querySelectorAll('[data-draft-id]').length === 2);
  assert.notEqual(await page.locator('[data-draft-id][aria-current="true"]').getAttribute('data-draft-id'), 'regression');
  assert.equal(await page.locator('#wys-editor strong').innerText(), 'Contenu');
  await page.locator('#editor-import-file').setInputFiles({ name: 'invalide.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await page.waitForFunction(() => !document.querySelector('#wys-editor-error').hidden);
  assert.match(await page.locator('#wys-editor-error').innerText(), /Format non reconnu/);
  assert.equal(await page.locator('[data-draft-id]').count(), 2);
});

test('real acceptance fixture imports as a separate private draft with all 100 markers', async t => {
  const page = await openEditor(t, [paragraph('Brouillon initial à conserver')]);
  await page.locator('#editor-import-file').setInputFiles(path.join(__dirname, 'fixtures/recette-reelle.json'));
  await page.waitForFunction(() => document.querySelectorAll('[data-draft-id]').length === 2);
  const content = await page.locator('#wys-editor').innerText();
  assert.equal((content.match(/REPÈRE \d{3}/g) || []).length, 100);
  assert.match(content, /REPÈRE 100/);
  assert.equal(await page.locator('[data-field="title"]').inputValue(), 'RECETTE PRIVÉE — Éditeur Phasmo — 2026-12-09');
  const selected = await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key));
    return data.drafts.find(draft => draft.id === data.selectedId);
  }, storageKey);
  assert.equal(selected.publishedId, null);
  await page.locator('[data-draft-id="regression"]').click();
  assert.equal(await page.locator('#wys-editor').innerText(), 'Brouillon initial à conserver');
});

test('BUG 02: existing selected text keeps independent bold, italic and underline', async t => {
  const page = await openEditor(t, [paragraph('AVANT TEXTE APRÈS')]);
  await selectText(page, 0, 6, 11, true);
  for (const name of ['bold', 'italic', 'underline']) await format(page, name);
  for (const name of ['bold', 'underline']) await format(page, name);
  const states = await activeStyles(page);
  assert.deepEqual(states.bold, { actual: false, button: false });
  assert.deepEqual(states.underline, { actual: false, button: false });
  assert.deepEqual(states.italic, { actual: true, button: true });
  assert.equal(await page.evaluate(() => getSelection().toString()), 'TEXTE');
  await page.locator('#editor-save-now').click();
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).drafts[0].doc, storageKey);
  assert.deepEqual(saved.content[0].content, [
    { type: 'text', text: 'AVANT ' },
    { type: 'text', text: 'TEXTE', marks: [{ type: 'italic' }] },
    { type: 'text', text: ' APRÈS' }
  ]);
});

test('keyboard toolbar activation and undo/redo retain native editing history', async t => {
  const page = await openEditor(t, [paragraph('Début : ')]);
  await selectText(page, 0, 8);
  for (const name of ['bold', 'underline']) {
    await page.locator(`[data-format="${name}"]`).focus();
    await page.keyboard.press('Space');
  }
  await page.keyboard.type('STYLE');
  for (const name of ['underline', 'bold']) {
    await page.locator(`[data-format="${name}"]`).focus();
    await page.keyboard.press('Space');
  }
  for (const state of Object.values(await activeStyles(page)))
    assert.deepEqual(state, { actual: false, button: false });
  await page.keyboard.type('NORMAL');
  const beforeUndo = await page.locator('#wys-editor').innerText();
  await format(page, 'undo');
  assert.notEqual(await page.locator('#wys-editor').innerText(), beforeUndo);
  await format(page, 'redo');
  assert.equal(await page.locator('#wys-editor').innerText(), beforeUndo);
});

test('BUG 01: keyboard changes all three block styles on a narrow viewport', async t => {
  const page = await openEditor(t, Array.from({ length: 60 }, (_, index) => paragraph(`Ligne ${index} de l’article long.`)), { width: 390, height: 844 });
  await page.evaluate(() => {
    const target = document.querySelector('#wys-editor').children[40];
    window.scrollTo({ top: target.getBoundingClientRect().top + scrollY - 500, behavior: 'instant' });
  });
  await selectText(page, 40, 4, 12);
  const before = await page.evaluate(() => scrollY);
  await page.locator('#wys-block-style').evaluate(select => select.focus({ preventScroll: true }));
  for (const [key, tag] of [['ArrowDown', 'H2'], ['ArrowDown', 'H3'], ['Home', 'P']]) {
    if (await page.evaluate(() => document.activeElement.id !== 'wys-block-style'))
      await page.locator('#wys-block-style').evaluate(select => select.focus({ preventScroll: true }));
    await page.keyboard.press(key);
    const state = await page.evaluate(() => ({ y: scrollY, text: getSelection().toString(),
      tag: document.querySelector('#wys-editor').children[40].tagName }));
    assert.equal(state.y, before);
    assert.equal(state.tag, tag);
    assert.equal(state.text, 'e 40 de ');
  }
  await page.locator('#wys-block-style').selectOption('heading-3');
  await page.locator('#editor-save-now').click();
  await page.reload();
  await page.waitForSelector('#wys-editor[contenteditable="true"]');
  assert.equal(await page.locator('#wys-editor > *').count(), 60);
  assert.equal(await page.locator('#wys-editor > *').nth(40).evaluate(node => node.tagName), 'H3');
  await page.locator('#editor-mode-preview').click();
  assert.equal(await page.locator('#wys-preview-body h3').innerText(), 'Ligne 40 de l’article long.');
});
