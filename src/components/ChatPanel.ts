import { Container, Graphics, Text } from 'pixi.js';
import type { Core } from '../core/Core';
import { ScrollContainer } from './ScrollContainer';
import { TextInput } from './input/TextInput';
import type { VirtualKeyboard } from './input/VirtualKeyboard';
import { Button } from './button/Button';
import { sendIcon } from './icons';
import { theme } from './theme';
import { ease, tween } from '../utils/tween';

export interface ChatMessageData {
    from: string;
    text: string;
    ts?: number;
}

export interface ChatPanelOptions {
    core: Core;
    /** My name – my messages go on the right. */
    me: string;
    width: number;
    height: number;
    keyboard?: VirtualKeyboard;
    /** Message types. Default 'chat:send' / 'chat:message'. */
    sendType?: string;
    receiveType?: string;
    /** Called for every incoming message (e.g. sound / unread badge). */
    onMessage?: (msg: ChatMessageData, mine: boolean) => void;
}

const INPUT_H = 48;
const PAD = 10;

/**
 * Chat: message list + text field + send button, connected through Core (WebSocket).
 * Sends `{ from, text }` as `chat:send`; shows every `chat:message` push.
 */
export class ChatPanel extends Container {
    onMessage?: ChatPanelOptions['onMessage'];

    private readonly core: Core;
    private readonly me: string;
    private w: number;
    private h: number;
    private readonly sendType: string;
    private readonly bg = new Graphics();
    private readonly scroll: ScrollContainer;
    private readonly input: TextInput;
    private readonly send: Button;
    private readonly empty: Text;
    private nextY = PAD;
    private lastFrom: string | null = null;
    private readonly unsubscribe: () => void;

    constructor(options: ChatPanelOptions) {
        super({ label: 'ChatPanel' });
        this.core = options.core;
        this.me = options.me;
        this.w = options.width;
        this.h = options.height;
        this.sendType = options.sendType ?? 'chat:send';
        this.onMessage = options.onMessage;

        this.scroll = new ScrollContainer({ width: this.w, height: this.h - INPUT_H - PAD * 2, paddingBottom: PAD });
        this.input = new TextInput({
            keyboard: options.keyboard,
            width: this.w - PAD * 3 - INPUT_H,
            height: INPUT_H,
            placeholder: 'Съобщение…',
            maxLength: 300,
            onSubmit: () => this.submit(),
        });
        this.send = new Button({ width: INPUT_H, height: INPUT_H, content: sendIcon(20), onPress: () => this.submit(true) });
        this.send.label = 'ChatSend';
        this.input.focusGroup = [this.send]; // tapping "send" keeps the keyboard open
        this.empty = new Text({ text: 'Още няма съобщения', style: { fontFamily: theme.font, fontSize: 14, fill: theme.muted } });
        this.empty.anchor.set(0.5);

        this.addChild(this.bg, this.scroll, this.empty, this.input, this.send);
        this.layoutParts();

        this.unsubscribe = this.core.subscribe<ChatMessageData>(options.receiveType ?? 'chat:message', (m) => this.addMessage(m));
    }

    get layoutWidth(): number {
        return this.w;
    }

    get layoutHeight(): number {
        return this.h;
    }

    setSize(width: number, height: number): void {
        this.w = width;
        this.h = height;
        this.layoutParts();
        // re-flow existing messages for the new width
        const msgs = this.scroll.content.children.map((c) => (c as Container & { msg?: ChatMessageData }).msg).filter(Boolean) as ChatMessageData[];
        for (const c of this.scroll.content.removeChildren()) c.destroy({ children: true });
        this.nextY = PAD;
        this.lastFrom = null;
        for (const m of msgs) this.addBubble(m, false);
        this.scroll.scrollToBottom(false);
    }

    /** Show a message (incoming messages arrive here automatically). */
    addMessage(msg: ChatMessageData): void {
        const mine = msg.from === this.me;
        const stick = this.scroll.isAtBottom || mine;
        this.addBubble(msg, true);
        if (stick) this.scroll.scrollToBottom();
        this.onMessage?.(msg, mine);
    }

    /** A centered grey line, e.g. "Иван влезе в стаята". */
    addSystem(text: string): void {
        this.addMessage({ from: '', text });
    }

    override destroy(options?: Parameters<Container['destroy']>[0]): void {
        this.unsubscribe();
        super.destroy(options);
    }

    private submit(keepFocus = false): void {
        const text = this.input.value.trim();
        if (!text) return;
        this.core.send(this.sendType, { from: this.me, text });
        this.input.value = '';
        // Enter blurs the field (default TextInput behaviour) – focus again to keep typing
        if (keepFocus) this.input.focus();
        else queueMicrotask(() => this.input.focus());
    }

    private addBubble(msg: ChatMessageData, animate: boolean): void {
        this.empty.visible = false;
        const mine = msg.from === this.me;
        const system = !msg.from;
        const maxW = Math.round(this.w * 0.74);
        const row = new Container({ label: 'ChatMessage' }) as Container & { msg?: ChatMessageData };
        row.msg = msg;

        if (system) {
            const t = new Text({ text: msg.text, style: { fontFamily: theme.font, fontSize: 13, fill: theme.muted, align: 'center', wordWrap: true, wordWrapWidth: this.w - 40 } });
            t.anchor.set(0.5, 0);
            t.position.set(this.w / 2, 0);
            row.addChild(t);
            row.y = this.nextY + 4;
            this.nextY += t.height + 14;
            this.lastFrom = null;
        } else {
            const showName = !mine && this.lastFrom !== msg.from;
            let y = 0;
            if (showName) {
                const name = new Text({ text: msg.from, style: { fontFamily: theme.font, fontSize: 12, fontWeight: '700', fill: theme.accent } });
                name.position.set(PAD + 12, 0);
                row.addChild(name);
                y = name.height + 3;
            }
            const text = new Text({
                text: msg.text,
                style: { fontFamily: theme.font, fontSize: 16, fill: mine ? theme.onAccent : theme.text, wordWrap: true, wordWrapWidth: maxW - 24, breakWords: true },
            });
            const bw = Math.ceil(text.width + 24);
            const bh = Math.ceil(text.height + 16);
            const x = mine ? this.w - PAD - bw : PAD;
            const bubble = new Graphics().roundRect(0, 0, bw, bh, 14).fill(mine ? theme.accent : theme.panelHover);
            bubble.position.set(x, y);
            text.position.set(x + 12, y + 8);
            row.addChild(bubble, text);
            const gap = this.lastFrom === msg.from ? 4 : 10;
            row.y = this.nextY + (this.nextY === PAD ? 0 : gap - 4);
            this.nextY = row.y + y + bh + 4;
            this.lastFrom = msg.from;
        }

        this.scroll.content.addChild(row);
        this.scroll.refresh();
        if (animate) {
            row.alpha = 0;
            const targetY = row.y;
            row.y += 10;
            tween(row, { alpha: 1, y: targetY }, 200, ease.outQuad);
        }
    }

    private layoutParts(): void {
        this.bg.clear().roundRect(0, 0, this.w, this.h, 14).fill(theme.panel).stroke({ width: 1.5, color: theme.border, alignment: 1 });
        this.scroll.setSize(this.w, this.h - INPUT_H - PAD * 2);
        this.empty.position.set(this.w / 2, (this.h - INPUT_H) / 2);
        this.input.setSize(this.w - PAD * 3 - INPUT_H, INPUT_H);
        this.input.position.set(PAD, this.h - INPUT_H - PAD);
        this.send.position.set(this.w - PAD - INPUT_H, this.h - INPUT_H - PAD);
    }
}
