/**
 * A game's name cut in two for a banner where it does not fit on one line: the upper line is the shorter one
 * (Martin, 29.12.2026), as long as it can be. When no cut gives that („Праисторическата долина“) the first word
 * stands alone (he wants that one so). One word = one part.
 */
export function nameLines(name: string): string[] {
    const words = name.split(' ');
    if (words.length < 2) return [name];
    const cut = (at: number) => [words.slice(0, at).join(' '), words.slice(at).join(' ')];
    for (let at = words.length - 1; at > 1; at--) {
        const [upper, lower] = cut(at);
        if (upper.length < lower.length) return [upper, lower];
    }
    return cut(1);
}
