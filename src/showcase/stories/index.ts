import type { Story } from '../types';
import { buttonStory } from './button.story';
import { buttonStatesStory } from './button-states.story';
import { sliderStory } from './slider.story';
import { radioStory } from './radio.story';
import { toggleStory } from './toggle.story';
import { checkboxStepperStory } from './checkbox-stepper.story';
import { tabsStory } from './tabs.story';
import { dropdownStory } from './dropdown.story';
import { textInputStory } from './text-input.story';
import { avatarBadgeStory } from './avatar-badge.story';
import { progressStory } from './progress.story';
import { layoutStory } from './layout.story';
import { scrollStory } from './scroll.story';
import { modalToastStory } from './modal-toast.story';
import { playingCardStory } from './playing-card.story';
import { handStory } from './hand.story';
import { seatsStory } from './seats.story';
import { chipsStory } from './chips.story';
import { scoreBoardStory } from './scoreboard.story';
import { connectionStory } from './connection.story';
import { chatStory } from './chat.story';
import { lobbyStory } from './lobby.story';
import { effectsStory } from './effects.story';

/** Every component in the showcase, in menu order (grouped by `group`). Add new stories here. */
export const stories: Story[] = [
    // Контроли
    buttonStory,
    buttonStatesStory,
    sliderStory,
    radioStory,
    toggleStory,
    checkboxStepperStory,
    tabsStory,
    dropdownStory,
    textInputStory,
    // Показване
    avatarBadgeStory,
    progressStory,
    // Подреждане
    layoutStory,
    scrollStory,
    // Прозорци
    modalToastStory,
    // Карти
    handStory,
    seatsStory,
    chipsStory,
    scoreBoardStory,
    playingCardStory,
    // Мрежа
    lobbyStory,
    chatStory,
    connectionStory,
    // Ефекти
    effectsStory,
];
