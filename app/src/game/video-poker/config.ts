import type { PuzzleConfig, PuzzleTexts } from '../puzzle-kit/PuzzleGame';
import type { HandKind } from './rules';

/** Input layer of „Видео покер“: texts (Bulgarian) and the asset pack. */
export interface VideoPokerConfig extends PuzzleConfig {
    texts: PuzzleTexts & {
        bank: string;
        win: string;
        bet: string;
        deal: string;
        draw: string;
        refill: string;
        kinds: Record<HandKind, string>;
        /** {cards} */
        holdHint: string;
        holdNothing: string;
        start: string;
        /** {kind} {win} */
        won: string;
        lost: string;
        denied: string;
        bigWin: string;
        broke: string;
        brokeDetails: string;
    };
}

export const DEFAULT_VIDEO_POKER_CONFIG: VideoPokerConfig = {
    level: 'one',
    assetPack: 'gold',
    texts: {
        title: 'ВИДЕО ПОКЕР',
        menu: { title: 'Видео покер', newGame: 'Нова игра', rules: 'Правила', back: 'Назад' },
        levels: {},
        rules: [
            '„Вале или по-добре“: залагаш и получаваш 5 карти.',
            'Докосни картите, които искаш да задържиш (повдигат се), и „Тегли“ – другите се сменят веднъж.',
            'Крайната ръка плаща залога по таблицата: роял флъш ×250, стрейт флъш ×50, каре ×25, фул ×9, флъш ×6, стрейт ×4, тройка ×3, две двойки ×2, чифт от валета нагоре ×1.',
            'Под картите има съвет кои да задържиш. Банката се пази на телефона; „Нови жетони“ я пълни, когато свърши.',
        ].join('\n'),
        bank: 'БАНКА',
        win: 'ПЕЧАЛБА',
        bet: 'Залог',
        deal: 'РАЗДАЙ',
        draw: 'ТЕГЛИ',
        refill: 'Нови жетони',
        kinds: {
            royalFlush: 'Роял флъш',
            straightFlush: 'Стрейт флъш',
            fourOfAKind: 'Каре',
            fullHouse: 'Фул',
            flush: 'Флъш',
            straight: 'Стрейт',
            threeOfAKind: 'Тройка',
            twoPair: 'Две двойки',
            jacksOrBetter: 'Чифт от вале нагоре',
            nothing: 'Нищо',
        },
        holdHint: 'Задръж (съвет): {cards}',
        holdNothing: 'Съвет: смени всичките',
        start: 'Избери залог и „Раздай“',
        won: '{kind} – печелиш {win}!',
        lost: 'Нищо този път',
        denied: 'Нямаш толкова жетони',
        bigWin: 'Голяма печалба!',
        broke: 'Жетоните свършиха',
        brokeDetails: '„Нови жетони“ – и пак',
    },
};
