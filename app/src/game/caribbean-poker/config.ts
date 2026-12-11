import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import type { Category, Outcome } from './rules';

/** Input layer of „Карибски покер“: texts (Bulgarian) and the asset pack. */
export interface CaribbeanConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        ante: string;
        deal: string;
        /** {n} */
        raise: string;
        fold: string;
        refill: string;
        dealer: string;
        you: string;
        categories: Record<Category, string>;
        start: string;
        /** {hand} – what you hold; the hint says raise / fold. */
        hintRaise: string;
        hintFold: string;
        outcomes: Record<Outcome, string>;
        /** {n} */
        net: string;
        denied: string;
        bigWin: string;
        broke: string;
        brokeDetails: string;
    };
}

export const DEFAULT_CARIBBEAN_CONFIG: CaribbeanConfig = {
    level: 'one',
    assetPack: 'gold',
    texts: {
        title: 'КАРИБСКИ ПОКЕР',
        menu: { title: 'Карибски покер', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            'Залагаш анте и получаваш 5 карти; крупието също, като една негова е открита.',
            'Решаваш: „Откажи се“ (губиш антето) или „Вдигни“ – залагаш още два пъти по антето.',
            'Крупието играе само с А и K или по-добро. Ако не може – антето ти се плаща 1:1, а вдигането се връща.',
            'Ако може – по-добрата ръка печели. Печелиш ли, антето се плаща 1:1, а вдигането по таблицата: чифт 1:1, две двойки 2:1, тройка 3:1, стрейт 4:1, флъш 5:1, фул 7:1, каре 20:1, стрейт флъш 50:1, роял флъш 100:1.',
            'Съвет: вдигай с чифт или по-добро и с А и K; иначе се откажи.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        ante: 'Анте',
        deal: 'РАЗДАЙ',
        raise: 'ВДИГНИ {n}',
        fold: 'ОТКАЖИ СЕ',
        refill: 'Нови жетони',
        dealer: 'Крупието',
        you: 'Ти',
        categories: {
            highCard: 'висока карта',
            pair: 'чифт',
            twoPair: 'две двойки',
            threeOfAKind: 'тройка',
            straight: 'стрейт',
            flush: 'флъш',
            fullHouse: 'фул',
            fourOfAKind: 'каре',
            straightFlush: 'стрейт флъш',
            royalFlush: 'роял флъш',
        },
        start: 'Избери анте и „Раздай“',
        hintRaise: 'Имаш {hand} – съвет: вдигни',
        hintFold: 'Имаш {hand} – съвет: откажи се',
        outcomes: {
            fold: 'Отказа се',
            noQualify: 'Крупието не играе (няма А-K)',
            win: 'Печелиш!',
            lose: 'Крупието печели',
            push: 'Равенство – залозите се връщат',
        },
        net: '{n}',
        denied: 'Трябват ти три антета в банката',
        bigWin: 'Голяма печалба!',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ – и пак',
    },
};
