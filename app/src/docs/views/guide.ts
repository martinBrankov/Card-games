import { h } from '../dom';
import { renderMarkdown } from '../markdown';

/**
 * The written guide (docs/*.md): #/guide is docs/README.md, #/guide/<page> one chapter.
 * The pages come from `virtual:docs-guide`, loaded only when the guide is opened.
 */

interface GuidePage {
    slug: string;
    file: string;
    title: string;
    markdown: string;
}

const REPO_URL = 'https://github.com/martinBrankov/Card-games/blob/main/app/';

let pages: Promise<GuidePage[]> | null = null;

function loadPages(): Promise<GuidePage[]> {
    pages ??= import('virtual:docs-guide').then((m) => m.default.pages);
    return pages;
}

export async function guideView(slug = 'index'): Promise<HTMLElement> {
    const all = await loadPages();
    const page = all.find((p) => p.slug === slug) ?? all[0];
    if (!page) return h('div', { class: 'view' }, h('p', { class: 'muted' }, 'Няма документация (docs/*.md).'));
    const at = all.indexOf(page);
    const article = h('article', { class: 'md', html: renderMarkdown(page.markdown, (href) => linkTarget(href, all)) });
    return h(
        'div',
        { class: 'view guide' },
        h('nav', { class: 'chips guide-toc' }, ...all.map((p) => h('a', { class: `chip link${p === page ? ' active' : ''}`, href: `#/guide/${p.slug}` }, p.slug === 'index' ? 'Съдържание' : p.title))),
        article,
        h(
            'div',
            { class: 'guide-foot' },
            at > 0 ? h('a', { class: 'button', href: `#/guide/${all[at - 1].slug}` }, `‹ ${all[at - 1].title}`) : h('span', {}),
            h('a', { class: 'muted small', href: REPO_URL + page.file, target: '_blank', rel: 'noopener' }, page.file),
            at < all.length - 1 ? h('a', { class: 'button', href: `#/guide/${all[at + 1].slug}` }, `${all[at + 1].title} ›`) : h('span', {}),
        ),
    );
}

/** Other guide pages → #/guide/<page>; other files of the repo → GitHub; web links stay. */
function linkTarget(href: string, all: GuidePage[]): string {
    if (/^[a-z]+:/i.test(href) || href.startsWith('#')) return href;
    const page = all.find((p) => p.file === `docs/${href}` || p.file === href);
    if (page) return `#/guide/${page.slug}`;
    const path = new URL(href, `${REPO_URL}docs/`).href;
    return path;
}
