import type { ExpeditionTexts } from '../../components/expeditions/interface';
import type { Mode, Objective, State } from '../../components/expeditions/world';

/** The name of each mission and what its counter counts. */
export const MISSION_NAMES: Record<Mode, { title: string; label: string }> = {
    dragon: { title: 'Небесни крепости', label: 'Крепости' },
    dino: { title: 'Земя на гиганти', label: 'Победи' },
    shark: { title: 'Коралов риф', label: 'Риби' },
    island: { title: 'Преди залез', label: 'Материали' },
    pirate: { title: 'Три съкровища', label: 'Маршрут' },
    kingdom: { title: 'Долината на короната', label: 'Строежи' },
    jeep: { title: 'Рали по билото', label: 'Врати' },
    eagle: { title: 'Над езерото', label: 'Доставки' },
    city: { title: 'Последна светлина', label: 'Спасени' },
    space: { title: 'Нови светове', label: 'Етапи' },
    west: { title: 'Ранчото', label: 'Коне' },
    lion: { title: 'При водопоя', label: 'Етапи' },
};

/** The task on screen and the word of the action button, by the mission and how far it went. */
export function objective(s: State): Objective {
    const hauling = s.carried >= 0;
    switch (s.mode) {
        case 'dragon':
            return ['Завладей крепостта', 'Огън'];
        case 'dino':
            return s.score < 4 ? ['Настигни малък динозавър', 'Хапка'] : ['Прогони големия хищник', 'Рев'];
        case 'shark':
            return ['Преследвай рибите', 'Скок'];
        case 'island':
            return s.score < 5 ? ['Събери дърво и камък', 'Вземи'] : ['Вдигни заслон до огъня', 'Строй'];
        case 'pirate':
            return s.score < 3 ? ['Вземи съкровището', 'Котва'] : ['Върни се в пристанището', 'Котва'];
        case 'kingdom':
            return s.score < 5 ? ['Застрой парцел · 3 монети', 'Строй'] : ['Събери стражата', 'Призив'];
        case 'jeep':
            return ['Мини през врата ' + Math.min(8, s.score + 1), 'Турбо'];
        case 'eagle':
            return hauling ? ['Нахрани орлетата', 'Дай'] : ['Спусни се към рибата', 'Гмурни'];
        case 'city':
            return [hauling ? 'Води до убежището' : 'Доближи оцелял', 'Импулс'];
        case 'space':
            return s.score < 4 ? ['Сканирай планетата', 'Скенер'] : ['Установи станцията', 'Свържи'];
        case 'west':
            return hauling ? ['Води коня до ранчото', 'Ходом'] : ['Укроти див кон', 'Ласо'];
        case 'lion':
            return s.score === 4 ? ['Защити водопоя', 'Рев'] : s.score % 2 ? ['Призови лъвица на хълма', 'Рев'] : ['Хвани антилопа', 'Лов'];
    }
}

/** Every word of an expedition's screen (`{name}` places are filled in by the view). */
export const EXPEDITION_TEXTS: ExpeditionTexts = {
    missions: MISSION_NAMES,
    noWebgl: 'Необходим е браузър с WebGL 2',
    loading: 'Зареждане…',
    metres: '{n} м',
    metresUp: '{n} м ↑',
    coins: '{n} монети',
    materials: '{wood}/3 дърво · {stone}/2 камък',
    speed: '{n} км/ч',
    hold: 'Задръж „{action}“',
    tapArrow: 'Докосни стрелката за посока',
    helpTouch: 'Движение вляво · оглед вдясно',
    helpKeys: 'WASD · действие с интервал · F за посока',
    pause: 'Пауза',
    won: 'Мисията е успешна!',
    spent: 'Силите свършиха',
    timeUp: 'Времето изтече',
    progress: '{label}  {score} / {total}    ·    {time} сек.',
    resume: 'Продължи',
    again: 'Играй отново',
    restart: 'Започни отначало',
};
