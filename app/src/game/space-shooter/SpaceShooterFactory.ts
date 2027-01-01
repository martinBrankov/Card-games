import { ActionBar, Modal, ShooterField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { SpaceShooterLogic } from './SpaceShooterLogic';
import type { SpaceShooterConfig } from './config';
import { FIELD, SECTORS, SHIP } from './rules';

export interface SpaceShooterComponents extends PuzzleScreen {
    space: ShooterField;
    score: TextPlate;
    wave: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** Pictures the field takes when the pack has them (ordered from GPT); without them it draws its own. */
const ART = {
    space: 'spaceShooterSpace',
    laser: 'spaceShooterLaser',
    plasma: 'spaceShooterPlasma',
    fire: 'spaceShooterFire',
    twin: 'spaceShooterTwin',
    shield: 'spaceShooterShield',
    life: 'spaceShooterLife',

    ship: 'spaceShooterShip',
    cannon: 'spaceShooterCannon',
    blast: 'spaceShooterBlast',
    probe: 'spaceShooterProbe',
    rock: 'spaceShooterRock',
    warden: 'spaceShooterWarden',
} as const;
const TITLE = 'spaceShooterTitle';
const BACKGROUND = GameFactory.backgroundRole('space-shooter');

/** Creates the „Космически стрелец“ screen in the gold skin: space with the ship and the waves, the score and wave, the line and the tools. */
export class SpaceShooterFactory extends GameFactory<SpaceShooterConfig, SpaceShooterComponents, SpaceShooterLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...Object.values(ART), ...SECTORS.map(s => 'spaceShooterSector' + s.id.slice(6))];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    cover(index: number) {
        return (index >= 0 && this.optionalAsset('spaceShooterSector' + (index + 1))) || this.optionalAsset(BACKGROUND);
    }

    createLogic(): SpaceShooterLogic {
        return new SpaceShooterLogic();
    }

    createComponents(): SpaceShooterComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = (name: keyof typeof ART) => this.optionalAsset(ART[name]);
        const space = this.create(ShooterField, {
            width: FIELD.width,
            height: FIELD.height,
            shipY: SHIP.y,
            shipR: SHIP.r,
            sceneBackdrop: !!this.optionalAsset(BACKGROUND),
            assets: {
                spaceShooterSpaceImage: art('space'),
                spaceShooterShipImage: art('ship'),
                spaceShooterCannonImage: art('cannon'),
                spaceShooterBlastImage: art('blast'),
                spaceShooterProbeImage: art('probe'),
                spaceShooterRockImage: art('rock'),
                spaceShooterWardenImage: art('warden'),
                spaceShooterLaserImage: art('laser'),
                spaceShooterPlasmaImage: art('plasma'),
                spaceShooterFireImage: art('fire'),
                spaceShooterTwinImage: art('twin'),
                spaceShooterShieldImage: art('shield'),
                spaceShooterLifeImage: art('life'),
            },
        });
        const score = kit.plate('', 170);
        const wave = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar([{ id: 'NEW', label: t.again, gold: true }, { id: 'NEXT', label: t.nextSector, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, space, score, wave, status, tools,
            plates: [score, wave],
            message: status,
            body: [space, tools],
            all: [backdrop, title, menu, score, wave, space, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
