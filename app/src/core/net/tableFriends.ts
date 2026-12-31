import type { Container } from 'pixi.js';
import { Avatar } from '../../elements';
import type { WireMessage } from '../../game/base/GameNetwork';
import type { Stage } from '../Stage';
import { api, popup } from '../../../../shared/social';

interface Opponent { name: string; /** The id on the site; none: cannot be asked for friendship. */ contact?: string }
/** Everybody else at the table who is not a plain bot. */
let opponents: Opponent[] = [];
/** The page is one of a signed-in player at an open table: they may ask the others for friendship. */
let bound = false;

/** Only the server's match roster is used. Local placeholders are never sent as requests. */
export function roster({ type, payload }: WireMessage) {
    const data = payload as { players?: {name:string; bot:boolean; contact?:string; empty?:boolean}[]; opponentName?:string; opponentContact?:string; names?:Record<string,string>; contacts?:Record<string,string> };
    if (type === 'table:start') opponents = data.players?.slice(1).filter(p => !p.bot && !p.empty) ?? [];
    if (type === 'table:left' && payload) opponents = opponents.filter(o=>o.name !== (payload as {name:string}).name);
    if (type === 'chess:view') opponents = data.opponentName ? [{ name: data.opponentName, contact: data.opponentContact }] : [];
    if (type === 'belot:view') opponents = Object.entries(data.names ?? {}).filter(([,name])=>name).map(([seat,name])=>({ name, contact: data.contacts?.[seat] }));
    if (['table:waiting','belot:waiting','chess:waiting','table:closed'].includes(type)) opponents = [];
}

export function inviteOpponent(name: string) {
    if (!bound) return;
    // A portrait may show more than the name (a rating): one opponent is meant anyway, of several the player chooses.
    const opponent = opponents.find(o => o.name === name) ?? (opponents.length === 1 ? opponents[0] : undefined);
    if (!opponent) {
        const people = opponents.filter(o => o.contact);
        if (!people.length) return;
        const {dialog, content, button} = popup('Играчи на масата');
        for (const player of people) content.append(button(player.name,()=>{dialog.close(); ask(player);}));
        content.append(button('Назад',()=>dialog.close()));
        return;
    }
    if (opponent.contact) ask(opponent);
}

function ask({ name, contact }: Opponent) {
    const { dialog, content, button, note } = popup(name);
    const send = button('Предложи приятелство',async () => {
        await api('request',{player:contact});
        send.remove();
        note.textContent = 'Поканата за приятелство е изпратена.';
    },true);
    content.append(send,button('Затвори',()=>dialog.close()));
}

/** The active skin may hide its Pixi nameplate. Hit-test even portraits whose parent ignores Pixi events. */
export function bindOpponents(stage: Stage) {
    bound = true;
    stage.canvas.addEventListener('click',e=>{
        if (!opponents.length) return;
        const bounds = stage.canvas.getBoundingClientRect();
        const x = (e.clientX-bounds.left)*stage.width/bounds.width;
        const y = (e.clientY-bounds.top)*stage.height/bounds.height;
        function hit(node:Container):boolean {
            if (!node.visible || !node.renderable || !node.alpha) return false;
            if (node instanceof Avatar && node.getBounds().containsPoint(x,y)) {
                if (['Ти','Вие'].includes(node.displayName)) return false;
                inviteOpponent(node.displayName);
                return true;
            }
            return node.children.some(hit);
        }
        hit(stage.root);
    });
}
