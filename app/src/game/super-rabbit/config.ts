import type { RabbitTexts } from '../../components';

/** Every word of „Супер Заек“ (`{name}` places are filled in). */
export const RABBIT_TEXTS: RabbitTexts & { place: string; gems: string; result: string; pause: string; won: string; lost: string; resume: string; restart: string; again: string } = {
    keys: '← →  Тичане    ↑  Скок    ↓  Спускане    X  Удар',
    place: 'Слънчевата гора',
    gems: 'Кристали',
    result: 'Кристали {gems}/{allGems}  •  Врагове {kills}/{foes}',
    pause: 'Пауза',
    won: 'Гората е спасена!',
    lost: 'Опитай пак!',
    resume: 'Продължи',
    restart: 'Отначало',
    again: 'Играй отново',
};
