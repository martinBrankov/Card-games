/** What the components show of the logic's state (pure: the game passes the result on to the field and the menu). */

import type { BuildPadStatus, DefenseTowerView, TowerMenuAction, TowerMenuView } from '../../components';
import { facilityRefund, levelOf, maxLevel, orderCost, orderProblem, refundOf, soldiersIn, towerStats, type Tower, type TowerDefenseContext } from '../tower-defense';
import { TOWER_ACTIONS, TOWER_KINDS, type LaurelPassConfig } from './config';

export type Kind = (typeof TOWER_KINDS)[number];
export type Action = (typeof TOWER_ACTIONS)[number];

/** How a tower looks on the map: its level, who holds it, its building, its soldiers and an upgrade under way. */
export function towerView(ctx: TowerDefenseContext, tower: Tower): DefenseTowerView {
    const rules = ctx.rules;
    const stats = towerStats(rules, tower);
    const builder = ctx.units.find((u) => u.kind === 'builder' && u.pad === tower.pad && u.working && u.job === 'upgrade');
    return {
        pad: tower.pad,
        kind: tower.kind,
        level: tower.level,
        taken: tower.owner === 'enemy',
        building: stats.hp ? Math.round((tower.hp / stats.hp) * 50) / 50 : null,
        soldiers: stats.troops && rules.crew ? { now: soldiersIn(rules, tower), max: stats.troops } : null,
        work: builder && rules.crew ? Math.round((builder.workedMs / rules.crew.upgradeMs) * 40) / 40 : null,
    };
}

/** The menu of the tower on `pad`: its name and level, soldiers and building, and the four cards. */
export function menuView(ctx: TowerDefenseContext, tower: Tower, t: LaurelPassConfig['texts']): TowerMenuView {
    const rules = ctx.rules;
    const stats = towerStats(rules, tower);
    const taken = tower.owner === 'enemy';
    const card = (id: Action, label: string): TowerMenuAction => {
        if (id === 'sell') return { id, label, price: refundOf(rules, tower), gain: true, enabled: !taken, affordable: true, note: taken ? t.cardNotes.held : null };
        const problem = orderProblem(ctx, tower.pad, id);
        const working = ctx.units.some((u) => u.kind === 'builder' && u.pad === tower.pad && u.working);
        const note =
            problem === 'noForge' ? 'Ковачница' :
            problem === 'noBuilder' || problem === 'noSquad' ? t.empty :
            problem === 'busy'
                ? id !== 'reinforce' && working
                    ? t.cardNotes.working
                    : t.cardNotes.busy
                : problem === 'maxLevel'
                  ? t.cardNotes.top
                  : problem === 'enemyTower'
                    ? t.cardNotes.held
                    : problem === 'full'
                      ? id === 'repair'
                          ? t.cardNotes.whole
                          : t.cardNotes.full
                      : null;
        return { id, label, price: orderCost(ctx, tower.pad, id), enabled: problem === null || problem === 'funds', affordable: problem !== 'funds', note };
    };
    const next = tower.level < maxLevel(rules, tower.kind) && levelOf(rules, tower.kind, tower.level + 1) ? t.levels[tower.level] : null;
    return {
        title: `${t.towers[tower.kind as Kind] ?? tower.kind} · ${t.levels[tower.level - 1] ?? tower.level}`,
        soldiers: stats.troops && rules.crew ? { now: soldiersIn(rules, tower), max: stats.troops } : null,
        building: stats.hp ? { now: Math.ceil(tower.hp), max: stats.hp } : null,
        status: taken ? t.takenStatus : null,
        actions: TOWER_ACTIONS.map((id) => card(id, id === 'upgrade' && next ? `${t.actions.upgrade} ${next}` : t.actions[id])),
    };
}

/** A pad's look: taken, free, or open / blocked for the chosen tower (by the supplies). */
export function padStatus(ctx: TowerDefenseContext, pad: number, active: boolean): BuildPadStatus {
    if (ctx.towers.some((t) => t.pad === pad)) return 'taken';
    if (!active || ctx.selected === null) return 'free';
    return ctx.supplies >= ctx.rules.towers[ctx.selected].cost ? 'open' : 'blocked';
}

const villageNames: Record<string, string> = { hospital: 'Болница', barracks: 'Казарма', farm: 'Ферма', forge: 'Ковачница' };

export function buildMenu(ctx: TowerDefenseContext, pad: number, t: LaurelPassConfig['texts']): TowerMenuView {
    const village = pad >= ctx.rules.pads.length ? ctx.rules.village : undefined;
    const existing = ctx.facilities[pad];
    const common = { soldiers: null, building: null };
    if (existing && village) {
        const { upgrades, bonuses } = village.buildings[existing];
        const level = ctx.facilityLevels[pad];
        const price = upgrades[level - 1];
        const busy = existing === 'forge' && ctx.units.some(u => u.job === 'repair');
        const effect = (n: number) => existing === 'hospital' ? `${n}% от загиналите в резерв`
            : existing === 'barracks' ? `+${n}% войници в отряд`
            : existing === 'farm' ? `+${n}% запас от победи`
            : n ? `Ремонт +${n}% скорост` : 'Отключен ремонт';
        const actions: TowerMenuAction[] = [];
        if (price !== undefined) actions.push({ id: 'upgrade', label: `Ниво ${t.levels[level]} · ${bonuses[level]}%`,
            price, enabled: true, affordable: price <= ctx.supplies });
        actions.push({ id: 'sell', label: t.actions.sell, price: facilityRefund(ctx, pad), gain: true,
            enabled: !busy, affordable: true, note: busy ? 'Ремонт' : null });
        return { ...common, title: villageNames[existing] + ' · ' + t.levels[level - 1], status: effect(bonuses[level - 1]), actions };
    }
    const benefits: Record<string, string> = { hospital: 'Връща 50%', barracks: '+50% бойци', farm: '+50% запас', forge: 'Ремонт' };
    const ids = village ? Object.keys(village.buildings) : [...TOWER_KINDS];
    return { ...common, title: village ? 'Сгради на селото' : 'Защитни кули',
        status: village ? 'Избери сграда · до ниво III' : 'Избери кула за тази площадка',
        actions: ids.map(id => {
            const price = (village?.buildings ?? ctx.rules.towers)[id].cost;
            const built = village && Object.values(ctx.facilities).includes(id);
            return { id, benefit: benefits[id], note: built ? 'Построена' : null, label: village ? villageNames[id] : t.towers[id as Kind], price, enabled: !built, affordable: price <= ctx.supplies };
        }) };
}
