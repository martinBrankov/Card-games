import type { Container } from 'pixi.js';
import { Avatar } from '../../elements';
import type { WireMessage } from '../../game/base/GameNetwork';
import type { Stage } from '../Stage';
import { api, popup } from '../../../../shared/social';

let opponents: string[] = [];
let redraw: (() => void) | undefined;

/** Only the server's match roster is used. Local placeholders are never sent as requests. */
export function roster({ type, payload }: WireMessage) {
    const previous = opponents;
    const data = payload as { players?: {name:string; bot:boolean}[]; opponentName?:string; names?:Record<string,string>; seat?:number };
    if (type === 'table:start') opponents = data.players?.slice(1).filter(p => !p.bot).map(p=>p.name) ?? [];
    if (type === 'table:left' && payload) opponents = opponents.filter(n=>n !== (payload as {name:string}).name);
    if (type === 'chess:view') opponents = data.opponentName ? [data.opponentName] : [];
    if (type === 'belot:view') opponents = Object.values(data.names ?? {}).filter(Boolean);
    if (['table:waiting','belot:waiting','chess:waiting','table:closed'].includes(type)) opponents = [];
    if (previous.join(' ') !== opponents.join(' ')) redraw?.();
}

export function inviteOpponent(name: string) {
    if (!opponents.length) return;
    if (!opponents.includes(name)) {
        if (opponents.length === 1) return inviteOpponent(opponents[0]);
        const {dialog, content, button} = popup('Играчи на масата');
        for (const player of opponents) content.append(button(player,()=>{dialog.close(); inviteOpponent(player);}));
        content.append(button('Назад',()=>dialog.close()));
        return;
    }
    const { dialog, content, button, note } = popup(name);
    const send = button('Предложи приятелство',async () => {
        await api('request',{name});
        send.remove();
        note.textContent = 'Поканата за приятелство е изпратена.';
    },true);
    content.append(send,button('Затвори',()=>dialog.close()));
}

/** The active skin may hide its Pixi nameplate. Hit-test even portraits whose parent ignores Pixi events. */
export function bindOpponents(stage: Stage) {
    // Some boards draw names only. Give those players a tappable initial as well.
    const strip = document.createElement('div');
    strip.className = 'table-contacts';
    document.body.append(strip);
    function hasPortrait(node: Container): boolean {
        return node instanceof Avatar || node.children.some(hasPortrait);
    }
    redraw = () => {
        strip.replaceChildren();
        if (hasPortrait(stage.root)) return;
        for (const name of opponents) {
            const avatar = document.createElement('button');
            avatar.textContent = name.slice(0,1).toUpperCase();
            avatar.setAttribute('aria-label',name);
            avatar.title = name;
            avatar.onclick = () => inviteOpponent(name);
            strip.append(avatar);
        }
    };
    redraw();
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
