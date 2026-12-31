/** Header glyphs on the same 100-unit grid as the card suits in table.html.
 * Keep negative spaces wide enough to survive a 20px mobile header. */
const marks: Record<string, string> = {
    cards: '<use href="#mark"/>',
    solitaire: `<rect x="10" y="20" width="43" height="67" rx="7" transform="rotate(-17 32 54)"/>
        <rect x="47" y="20" width="43" height="67" rx="7" transform="rotate(17 68 54)"/>
        <rect x="25" y="9" width="50" height="77" rx="7" stroke="#392009" stroke-width="5"/>
        <path fill="#392009" d="M50 68C45 62 32 52 32 42C32 31 44 28 50 37C56 28 68 31 68 42C68 52 55 62 50 68Z"/>`,
    casino: `<g transform="rotate(-12 50 50)">
        <rect x="11" y="11" width="78" height="78" rx="16"/>
        <path fill="#392009" d="M22 30a8 8 0 1 0 16 0a8 8 0 1 0-16 0M62 30a8 8 0 1 0 16 0a8 8 0 1 0-16 0M42 50a8 8 0 1 0 16 0a8 8 0 1 0-16 0M22 70a8 8 0 1 0 16 0a8 8 0 1 0-16 0M62 70a8 8 0 1 0 16 0a8 8 0 1 0-16 0"/>
    </g>`,
    puzzles: `<path d="M12 19H37C24-5 75-5 62 19H85V42C109 29 109 79 85 66V90H60C75 61 24 61 38 90H12V67C40 81 40 30 12 43Z"/>`,
    board: `<path d="M36 35A19 19 0 1 1 64 35H70Q79 41 70 46H30Q21 41 30 35ZM36 51H64Q64 65 79 76H21Q36 65 36 51M19 81H81L89 94H11Z"/>`,
    adventures: `<circle cx="50" cy="50" r="39" fill="none" stroke="url(#gold)" stroke-width="8"/>
        <path d="M50 0L60 40 100 50 60 60 50 100 40 60 0 50 40 40Z"/>
        <path fill="#392009" d="M50 38L62 50 50 62 38 50Z"/>`,
    physics: `<circle cx="50" cy="50" r="10"/>
        <g fill="none" stroke="url(#gold)" stroke-width="7">
            <ellipse cx="50" cy="50" rx="46" ry="18"/>
            <ellipse cx="50" cy="50" rx="46" ry="18" transform="rotate(60 50 50)"/>
            <ellipse cx="50" cy="50" rx="46" ry="18" transform="rotate(-60 50 50)"/>
        </g>`,
    build: `<g transform="rotate(40 50 50)"><path d="M40 43H60V93Q50 102 40 93ZM5 16H21V20H29V15H57Q78 15 92 40Q72 29 59 37H29V32H21V37H5Z"/></g>`,
    kids: `<path d="M50 2L64 32 98 37 73 60 79 94 50 78 21 94 27 60 2 37 36 32Z"/>
        <path fill="#502809" d="M34 43a5 6 0 1 0 10 0a5 6 0 1 0-10 0M56 43a5 6 0 1 0 10 0a5 6 0 1 0-10 0M35 55Q50 65 65 55Q50 81 35 55Z"/>`,
    more: `<path d="M5 56Q9 18 29 18L41 22H59L71 18Q91 18 95 56C105 96 84 92 68 70H32C16 92-5 96 5 56Z"/>
        <path fill="#392009" d="M23 32H33V41H42V51H33V60H23V51H14V41H23ZM57 52a6 6 0 1 0 12 0a6 6 0 1 0-12 0M71 39a6 6 0 1 0 12 0a6 6 0 1 0-12 0"/>`,
};

export function categoryMark(category: string): string {
    return `<g fill="url(#gold)">${Object.hasOwn(marks, category) ? marks[category] : marks.more}</g>`;
}
