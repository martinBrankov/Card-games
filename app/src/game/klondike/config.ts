import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';

/** Input layer of „Клондайк“: texts (Bulgarian) and the asset pack. The menu's levels are one card or three a turn. */
export interface KlondikeConfig extends PuzzleConfig {
    /** While finishing, one card goes up this often, ms. */
    finishMs: number;
    texts: PuzzleTexts & {
        /** {n} */
        score: string;
        moves: string;
        /** {time} */
        time: string;
        hint: string;
        noMoves: string;
        /** The game is over: no move leads anywhere. */
        stuck: string;
        stuckDetails: string;
        drawHint: string;
        undo: string;
        hintButton: string;
        finish: string;
        won: string;
        /** {moves} {time} {score} {best} */
        wonDetails: string;
    };
}

export const DEFAULT_KLONDIKE_CONFIG: KlondikeConfig = {
    level: 'one',
    assetPack: 'gold',
    finishMs: 110,
    texts: {
        title: 'КЛОНДАЙК',
        menu: { title: 'Клондайк', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: { one: 'по 1 карта', three: 'по 3 карти' },
        rules: [
            'Подреди всичките 52 карти на четирите места горе вдясно – всяка боя от асо до поп.',
            'В колоните карта ляга върху една по-голяма от другия цвят (червена върху черна и обратно). Празна колона приема само поп.',
            'Местиш една карта или цяла подредена поредица: плъзни я с пръст или я докосни – тя отива където става.',
            'Тестето горе вляво обръща по една (или по три) карти; празното тесте взима обърнатите обратно.',
            'Обърнатата карта под преместена поредица се открива сама.',
            'Точки: на място горе 10, от тестето в колона 5, открита карта 5; връщане от място горе −15. При „по 1 карта“ всяко ново минаване през тестето струва 100.',
            '„Върни“ връща последния ход, „Подсказка“ показва ход. Когато всичко е открито, „Довърши“ качва картите сам.',
        ].join('\n'),
        score: 'ТОЧКИ {n}',
        moves: 'ХОДОВЕ {n}',
        time: 'ВРЕМЕ {time}',
        hint: 'Плъзни карта или я докосни – отива където става',
        noMoves: 'Няма полезен ход – „Върни“ или нова игра от менюто',
        stuck: 'Няма повече ходове',
        stuckDetails: '„Върни“ или нова игра',
        drawHint: 'Обърни карта от тестето',
        undo: '↶ ВЪРНИ',
        hintButton: 'ПОДСКАЗКА',
        finish: 'ДОВЪРШИ',
        won: 'Пасиансът е подреден!',
        wonDetails: '{moves} хода · {time} · {score} точки · рекорд {best}',
    },
};
