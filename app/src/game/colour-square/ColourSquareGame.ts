import type { Modal, Settings } from '../../components';
import type { GameHost, SceneSize } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ColourSquareFactory, type ColourSquareComponents } from './ColourSquareFactory';
import type { ColourSquareLogic } from './ColourSquareLogic';
import { DEFAULT_COLOUR_SQUARE_CONFIG, type ColourSquareConfig } from './config';
import { options, shape, colours } from './rules';
import { locked } from './moves';
import type { SquarePhase, SquareEvent } from './types';

export interface ColourSquareCommands {
    restart: void;
}
export interface ColourSquareOutput {
    phase: SquarePhase;
    moved: void;
    fitted: void;
    turned: void;
    won: void;
}

function first(level: string) {
    return level === 'hard' ? 80 : level === 'medium' ? 40 : 0;
}
function resume(level: string) {
    const base = first(level);
    try {
        const n = Number(globalThis.localStorage?.getItem('colour-square.' + level));
        if (Number.isInteger(n) && n >= base && n < base + 40) return n;
    } catch {
        /* storage unavailable */
    }
    return base;
}
function save(level: string, index: number) {
    try {
        globalThis.localStorage?.setItem('colour-square.' + level, String(index));
    } catch {
        /* session only */
    }
}

export class ColourSquareGame extends PuzzleGame<ColourSquareConfig, ColourSquareCommands, ColourSquareOutput> {
    private readonly factory: ColourSquareFactory;
    private logic!: ColourSquareLogic;
    constructor(settings: Settings<ColourSquareConfig> | undefined, host: GameHost) {
        super('ColourSquare', DEFAULT_COLOUR_SQUARE_CONFIG, settings, host);
        this.factory = new ColourSquareFactory(host, this.config);
    }
    protected get assetPack() {
        return this.factory.assetPack;
    }
    private get p() {
        return this.parts as ColourSquareComponents;
    }
    protected override layout(size: SceneSize) {
        super.layout(size);
        const { board, banner } = this.p;
        banner.y = board.y + board.scale.y * (board.layoutHeight - 71);
    }
    protected screen() {
        return this.factory.createComponents();
    }
    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }
    protected startLogic(level: string) {
        this.logic.start({ index: resume(level) });
    }
    protected newGame(level: string) {
        this.logic.send({ type: 'NEW_GAME', index: resume(level) });
    }
    protected stopLogic() {
        this.logic?.destroy();
    }
    private nextIndex(index: number) {
        return first(this.level) + ((index + 1) % 40);
    }
    protected wire() {
        const p = this.p;
        this.logic = this.factory.createLogic();
        const play = (event: SquareEvent) => {
            const before = this.logic.snapshot?.context;
            this.logic.send(event);
            if (this.logic.snapshot?.context.moves !== before?.moves)
                this.notify(
                    event.type === 'TURN' || event.type === 'FLIP' ? 'turned' : event.type === 'MOVE' && event.cells.length ? 'fitted' : 'moved',
                );
        };
        this.listen(p.board.output.on('move'), (data) => play({ type: 'MOVE', ...data }));
        this.listen(p.board.output.on('turn'), (id) => play({ type: 'TURN', id }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'NEW') {
                const index = this.nextIndex(this.logic.snapshot!.context.index);
                save(this.level, index);
                this.logic.send({ type: 'NEW_GAME', index });
            }
            if (id === 'HINT' || id === 'RESET' || id === 'FLIP') play({ type: id });
        });
        this.listen(this.logic.state$, () => this.refresh());
    }
    private refresh() {
        const c = this.logic.snapshot?.context;
        if (!c) return;
        const p = this.p,
            t = this.config.texts;
        const pieces = c.pieces.map(({ cells, face }, id) => ({
            cells,
            points: shape(id, face),
            colour: colours[id],
            locked: locked(c.index, id),
            targets: options[id]
                .filter((o) => o.face === face && !c.pieces.some((other, i) => i !== id && other.cells.some((k) => o.cells.includes(k))))
                .map((o) => o.cells),
        }));
        p.board.commands.emit('setState', { pieces, selected: c.selected, won: c.won });
        p.task.commands.emit('setText', t.task + ' ' + (c.index + 1) + '/120');
        p.placed.commands.emit('setText', t.placed + ' ' + pieces.filter((p) => p.cells.length).length + '/10');
        p.status.commands.emit('setText', c.won ? t.won : t.start);
        p.tools.commands.emit('showOnly', c.won ? ['NEW'] : ['FLIP', 'HINT', 'RESET', 'NEW']);
        this.notify('phase', c.won ? 'won' : 'playing');
        if (c.won) {
            save(this.level, this.nextIndex(c.index));
            this.showBanner({
                title: t.task + ' ' + (c.index + 1) + ' ✓',
                subtitle: t.moves + ' ' + c.moves + ' · ' + t.hints + ' ' + c.hints,
                tone: 'success',
            });
            this.notify('won');
        } else this.hideBanner();
    }
}
