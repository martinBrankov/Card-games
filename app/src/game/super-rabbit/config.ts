import type { RabbitTexts } from '../../components';

/** Every word of „Супер Заек“ (`{name}` places are filled in). */
export const STAGES = ['Слънчевата гора', 'Кехлибарената гора', 'Ледените върхове', 'Кораловият бряг', 'Буреносната крепост'];
export const RABBIT_TEXTS: RabbitTexts & { place: string; gems: string; result: string; pause: string; won: string; lost: string; resume: string; restart: string; again: string; next: string } = {
    stages: STAGES,
    keys: '← →  Тичане    ↑  Скок    ↓  Пълзене    X  Действие / Вход    B  Чанта',
    enter: 'X  •  Влез през вратата',
    missing: 'Намери останалите врати  ←',
    open: 'Събуди древния дъб  →',
    level: 'Ниво',
    rooms: ['Лавова кула', 'Гъбена гора', 'Леден връх', 'Лунни руини', 'Храм на Ра', 'Коралова пещера'],
    next: 'Към картата',
    place: 'Слънчевата гора',
    gems: 'Кристали',
    result: 'Реликви {relics}/5  •  Диаманти {gems}  •  Врагове {kills}/{foes}',
    pause: 'Пауза',
    won: 'Клонът оживя!',
    lost: 'Опитай пак!',
    resume: 'Продължи',
    restart: 'Отначало',
    again: 'Играй отново',
};
