import { Container } from 'pixi.js';
import { Checkbox } from '../../components/Checkbox';
import { Stepper } from '../../components/Stepper';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

export const checkboxStepperStory: Story = {
    id: 'checkbox-stepper',
    name: 'Checkbox · Stepper',
    group: 'Контроли',
    create({ log, action }) {
        const view = new Container();

        const rules = [
            new Checkbox({ label: 'Без коз', onChange: (v) => log(`без коз: ${v}`) }),
            new Checkbox({ label: 'Всичко коз', checked: true, onChange: (v) => log(`всичко коз: ${v}`) }),
            new Checkbox({ label: 'Белот (заключено)', disabled: true }),
            new Checkbox({ label: 'Заключено и избрано', checked: true, disabled: true }),
        ];

        const rounds = new Stepper({ min: 1, max: 15, value: 3, onChange: (v) => log(`рундове: ${v}`) });
        const bet = new Stepper({ min: 0, max: 1000, step: 25, value: 100, valueWidth: 110, format: (v) => `${v} лв`, onChange: (v) => log(`залог: ${v}`) });
        const off = new Stepper({ value: 5, disabled: true });

        const height = column(view, [
            caption('Checkbox'),
            ...rules,
            16,
            caption('Stepper – рундове 1–15 (задръж за бързо)'),
            rounds,
            12,
            caption('Stepper – залог, стъпка 25'),
            bet,
            12,
            caption('Disabled'),
            off,
        ]);

        action('Вкл/изкл', () => {
            for (const c of rules.slice(0, 2)) c.disabled = !c.disabled;
            rounds.disabled = !rounds.disabled;
            bet.disabled = !bet.disabled;
        });

        return { view, layout: (w, h) => fit(view, w, h, 290, height) };
    },
};
