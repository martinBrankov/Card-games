export function tablaPreview() {
    const board = document.createElement('div');
    board.className = 'preview-board';
    const stacks = [[24,2],[13,5],[8,3],[6,5]];
    for (const [point,n] of stacks.flatMap(([p,count]) => [[p,count],[25-p,-count]])) {
        const column = point > 12 ? point-13 : 12-point;
        for (let i=0;i<Math.abs(n);i++) {
            const checker = document.createElement('i');
            checker.className = n>0 ? 'light' : 'dark';
            checker.style.left = ((column < 6 ? 9.7 : 59.5) + column%6*6.66) + '%';
            checker.style[point>12?'top':'bottom'] = (5.5+i*4.4) + '%';
            board.append(checker);
        }
    }
    return board;
}
