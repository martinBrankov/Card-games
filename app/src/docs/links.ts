/** URLs of the other pages of the site. */

export function playUrl(game: string, pack: string): string {
    return `play.html?game=${encodeURIComponent(game)}&pack=${encodeURIComponent(pack)}`;
}

export function showcaseUrl(story: string): string {
    return `showcase.html#story=${encodeURIComponent(story)}`;
}
