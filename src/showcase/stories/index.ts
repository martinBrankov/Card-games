import type { Story } from '../types';
import { buttonStatesStory } from './button-states.story';
import { buttonStory } from './button.story';
import { sliderStory } from './slider.story';
import { radioStory } from './radio.story';
import { toggleStory } from './toggle.story';
import { textInputStory } from './text-input.story';
import { dropdownStory } from './dropdown.story';
import { playingCardStory } from './playing-card.story';
import { connectionStory } from './connection.story';

/** Every component in the showcase. Add new stories here. */
export const stories: Story[] = [
    buttonStory,
    buttonStatesStory,
    sliderStory,
    radioStory,
    toggleStory,
    textInputStory,
    dropdownStory,
    playingCardStory,
    connectionStory,
];
