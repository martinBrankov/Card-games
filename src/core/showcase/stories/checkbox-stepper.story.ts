import { Container } from 'pixi.js';
import { Checkbox } from '../../../elements';
import { Stepper } from '../../../components';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

export const checkboxStepperStory: Story = {
    id: 'checkbox-stepper',
    name: 'Checkbox · Stepper',
    group: 'Контроли',
    create({ create, action }) {
        const view = new Container();
        const rules = [
            create(Checkbox, { id: 'rule-no-trumps', texts: { label: 'Без коз' } }),
            create(Checkbox, { id: 'rule-all-trumps', texts: { label: 'Всичко коз' }, checked: true }),
            create(Checkbox, { texts: { label: 'Белот (заключено)' }, disabled: true }),
            create(Checkbox, { texts: { label: 'Заключено и избрано' }, checked: true, disabled: true }),
        ];
        const rounds = create(Stepper, { id: 'rounds', min: 1, max: 15, value: 3 });
        const bet = create(Stepper, { id: 'bet', min: 0, max: 1000, step: 25, value: 100, valueWidth: 110, format: (v: number) => `${v} лв` });
        const off = create(Stepper, { value: 5, disabled: true });

        const height = column(view, [
            caption('Checkbox'), ...rules, 16,
            caption('Stepper – рундове 1–15 (задръж за бързо)'), rounds, 12,
            caption('Stepper – залог, стъпка 25'), bet, 12,
            caption('Disabled'), off,
        ]);

        let disabled = false;
        action('Вкл/изкл', () => {
            disabled = !disabled;
            rules.slice(0, 2).forEach((c) => c.commands.emit('setDisabled', disabled));
            rounds.commands.emit('setDisabled', disabled);
            bet.commands.emit('setDisabled', disabled);
        });

        return { view, layout: (w, h) => fit(view, w, h, 290, height) };
    },
};
