import type { Story } from '../types';
import { gamePartsStory } from './game-parts.story';
import { powerMeterStory } from './power-meter.story';
import { spinPickerStory } from './spin-picker.story';
import { gameStories } from './games.story';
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
import { towerDefenseStory } from './tower-defense.story';
import { layoutStory } from './layout.story';
import { scrollStory } from './scroll.story';
import { modalToastStory } from './modal-toast.story';
import { handStory } from './hand.story';
import { seatsStory } from './seats.story';
import { chipsStory } from './chips.story';
import { communityCardsStory } from './community-cards.story';
import { scoreBoardStory } from './scoreboard.story';
import { playingCardStory } from './playing-card.story';
import { lobbyStory } from './lobby.story';
import { chatStory } from './chat.story';
import { connectionStory } from './connection.story';
import { effectsStory } from './effects.story';
import { associationGridStory } from './association-grid.story';

/** Every story in menu order (grouped by `group`). Add new stories here. */
export const stories: Story[] = [
    ...gameStories, gamePartsStory, powerMeterStory, spinPickerStory,
    buttonStory, buttonStatesStory, sliderStory, radioStory, toggleStory, checkboxStepperStory, tabsStory, dropdownStory, textInputStory,
    avatarBadgeStory, progressStory, towerDefenseStory,
    layoutStory, scrollStory,
    modalToastStory,
    handStory, seatsStory, chipsStory, communityCardsStory, scoreBoardStory, playingCardStory, associationGridStory,
    lobbyStory, chatStory, connectionStory,
    effectsStory,
];
