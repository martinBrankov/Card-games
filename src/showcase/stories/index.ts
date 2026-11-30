import type { Story } from '../types';
import { buttonStatesStory } from './button-states.story';
import { buttonStory } from './button.story';
import { playingCardStory } from './playing-card.story';
import { connectionStory } from './connection.story';

/** Every component in the showcase. Add new stories here. */
export const stories: Story[] = [buttonStory, buttonStatesStory, playingCardStory, connectionStory];
