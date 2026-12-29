/** The static pages of the site. Run: node --test site/tests/site.test.mjs */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import test from 'node:test';
import { lobbyAbout, pages, robots, sitemap } from '../build.mjs';
import { readSite, ROOT, shorten, slugOf } from '../model.mjs';

const model = readSite();
const list = pages(model);
const paths = new Set(list.map((p) => p.path));
const pick = (html, re) => re.exec(html)?.[1];

test('every game outside the excluded kinds has a page, the excluded ones have none', () => {
    assert.ok(model.games.length > 100);
    for (const game of model.games) assert.ok(paths.has(`igri/${game.slug}/`), game.id);
    assert.ok(!model.kinds.some((k) => model.site.exclude.includes(k.id)));
    for (const id of ['slots', 'roulette', 'holdem']) assert.ok(!list.some((p) => p.html.includes(`game=${id}"`)), id);
});

test('addresses, titles and descriptions are unique and of a length Google shows', () => {
    const seen = new Map();
    for (const { path, html } of list) {
        assert.match(path, /^[a-z0-9/-]+\/$/);
        const title = pick(html, /<title>(.*?)<\/title>/);
        const description = pick(html, /<meta name="description" content="(.*?)">/);
        for (const key of [`path ${path}`, `title ${title}`, `description ${description}`]) {
            assert.ok(!seen.has(key), `${path} and ${seen.get(key)}: the same ${key}`);
            seen.set(key, path);
        }
        assert.ok(title.length <= 75, `${path}: title of ${title.length}`);
        assert.ok(description.replaceAll('&quot;', '"').length <= 170 && description.length >= 70, `${path}: description of ${description.length}`);
        assert.equal(html.match(/<h1>/g).length, 1, path);
        assert.ok(html.includes(`<link rel="canonical" href="${model.site.origin}/${path}">`), path);
        assert.doesNotMatch(html, /undefined|\[object|GPT/, path);
        for (const [, data] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)) JSON.parse(data);
    }
});

test('every link leads to a page and every picture exists', () => {
    const external = new Set(['lobby/', 'lobby/privacy.html', 'play.html', 'igri/site.css']);
    for (const { path, html } of list)
        for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
            if (/^(https?:|data:|mailto:)/.test(href)) continue;
            const target = posix.join(path, href.split('?')[0]);
            if (target.startsWith('lobby/banners/')) assert.ok(existsSync(join(ROOT, target)), `${path} → ${href}`);
            else assert.ok(paths.has(target) || external.has(target), `${path} → ${href}`);
        }
});

test('the lobby holds description, rules and history of every game in its HTML', () => {
    const html = lobbyAbout(model);
    for (const game of model.games) {
        const text = html.split(`data-about="${game.id}"`)[1]?.split('</article>')[0] ?? '';
        for (const part of ['За играта', ...(game.rules.length ? ['Правила'] : []), ...(game.history ? ['История'] : [])]) assert.ok(text.includes(`<h4>${part}</h4>`), `${game.id}: ${part}`);
    }
});

test('the contact page shows the address, every page and the privacy page lead to it', () => {
    const { email } = model.site;
    assert.ok(list.find((p) => p.path === 'kontakti/').html.includes(`<a class="play" href="mailto:${email}">${email}</a>`));
    for (const { path, html } of list) assert.match(html, /href="(\.\.\/)+kontakti\/"/, path);
    assert.ok(readFileSync(join(ROOT, 'lobby/privacy.html'), 'utf8').includes(`mailto:${email}`));
});

test('the sitemap lists every page, robots.txt names it', () => {
    const xml = sitemap('https://example.com', [...paths]);
    for (const path of paths) assert.ok(xml.includes(`<loc>https://example.com/${path}</loc>`));
    assert.match(robots('https://example.com'), /Sitemap: https:\/\/example\.com\/sitemap\.xml/);
});

test('texts: address from a name, shortening at a word', () => {
    assert.equal(slugOf('Морски шах'), 'morski-shah');
    assert.equal(slugOf('Блоков пъзел 10 × 10'), 'blokov-pazel-10-10');
    assert.equal(shorten('едно две три', 10), 'едно две…');
    assert.equal(shorten('кратко', 20), 'кратко');
});

test('games still without their own text (a note, not an error)', (t) => {
    const missing = model.games.filter((g) => !g.complete).map((g) => g.id);
    if (missing.length) t.diagnostic(`add slug, about, tip and history in site/data/games.json: ${missing.join(', ')}`);
});
