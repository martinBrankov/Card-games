import { Container } from 'pixi.js';
import { Button, Label, Panel, ScrollView, TextInput, ease, keepsFocus, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface ChatMessage {
    from: string;
    text: string;
    ts?: number;
}

export interface ChatPanelConfig {
    /** My name – my messages go on the right. */
    me: string;
    width: number;
    height: number;
    maxLength: number;
    texts: { placeholder: string; empty: string };
    assets: { sendIcon: string; mine: number | null; theirs: number | null };
}

export interface ChatPanelCommands {
    addMessage: ChatMessage;
    /** Centered grey line, e.g. "Иван влезе в стаята". */
    addSystem: string;
    setSize: { width: number; height: number };
    clear: void;
}

export interface ChatPanelOutput {
    /** The user wants to send this text. */
    send: string;
    /** A message from someone else arrived (for sounds / unread badges). */
    received: ChatMessage;
}

const DEFAULTS: ChatPanelConfig = {
    me: '',
    width: 360,
    height: 480,
    maxLength: 300,
    texts: { placeholder: 'Съобщение…', empty: 'Още няма съобщения' },
    assets: { sendIcon: 'send', mine: null, theirs: null },
};

const INPUT_H = 48;
const PAD = 10;

/**
 * Chat: message list + text field + send button.
 * Network-agnostic: sends `send`, shows whatever arrives as `addMessage`.
 */
export class ChatPanel extends Component<ChatPanelConfig, ChatPanelCommands, ChatPanelOutput> {
    private readonly messages: ChatMessage[] = [];
    private nextY = PAD;
    private lastFrom: string | null = null;

    private readonly bg: Panel;
    private readonly list: ScrollView;
    private readonly input: TextInput;
    private readonly sendButton: Button;
    private readonly emptyLabel: Label;

    constructor(settings?: Settings<ChatPanelConfig>, context?: ComponentContext) {
        super('ChatPanel', DEFAULTS, settings, context);
        this.bg = this.make(Panel, {});
        this.list = this.make(ScrollView, { paddingBottom: PAD });
        this.input = this.make(TextInput, { id: `${this.id}-input`, texts: { placeholder: this.config.texts.placeholder }, maxLength: this.config.maxLength, height: INPUT_H });
        this.sendButton = this.make(Button, { icon: this.config.assets.sendIcon, width: INPUT_H, height: INPUT_H });
        this.emptyLabel = this.make(Label, { texts: { text: this.config.texts.empty }, size: 14, color: this.context.theme.muted, anchorX: 0.5, anchorY: 0.5 });
        keepsFocus(this.sendButton); // tapping "send" keeps the keyboard open
        this.addChild(this.bg, this.list, this.emptyLabel, this.input, this.sendButton);

        this.listen(this.input.output.on('submit'), () => this.submit());
        this.listen(this.sendButton.output.on('press'), () => this.submit());
        this.registerCommands();
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    private registerCommands(): void {
        this.onCommand('addMessage', (m) => this.addMessage(m));
        this.onCommand('addSystem', (text) => this.addMessage({ from: '', text }));
        this.onCommand('setSize', (size) => this.configure(size));
        this.onCommand('clear', () => {
            this.messages.length = 0;
            this.reflow();
        });
    }

    private submit(): void {
        const text = this.input.text.trim();
        if (!text) return;
        this.notify('send', text);
        this.tell(this.input, 'setValue', '');
        // Enter blurs the field – take the focus back so you can keep typing
        queueMicrotask(() => this.tell(this.input, 'focus'));
    }

    private addMessage(msg: ChatMessage): void {
        this.messages.push(msg);
        const mine = msg.from === this.config.me;
        const stick = this.list.isAtBottom || mine;
        this.addBubble(msg, true);
        this.tell(this.list, 'refresh');
        if (stick) this.tell(this.list, 'scrollToBottom', { animate: true });
        if (!mine && msg.from) this.notify('received', msg);
    }

    // ---------------------------------------------------------------- drawing

    protected render(): void {
        const { width, height } = this.config;
        this.tell(this.bg, 'setSize', { width, height });
        this.tell(this.list, 'setSize', { width, height: height - INPUT_H - PAD * 2 });
        this.emptyLabel.position.set(width / 2, (height - INPUT_H) / 2);
        this.input.configure({ width: width - PAD * 3 - INPUT_H });
        this.input.position.set(PAD, height - INPUT_H - PAD);
        this.sendButton.position.set(width - PAD - INPUT_H, height - INPUT_H - PAD);
        this.reflow();
    }

    /** Rebuild all bubbles (after a resize). */
    private reflow(): void {
        for (const c of this.list.content.removeChildren()) c.destroy({ children: true });
        this.nextY = PAD;
        this.lastFrom = null;
        for (const m of this.messages) this.addBubble(m, false);
        this.tell(this.list, 'scrollToBottom', { animate: false });
    }

    private addBubble(msg: ChatMessage, animate: boolean): void {
        this.emptyLabel.visible = false;
        const row = msg.from ? this.chatBubble(msg) : this.systemLine(msg.text);
        this.list.content.addChild(row);
        if (!animate) return;
        const y = row.y;
        row.alpha = 0;
        row.y += 10;
        tween<Container>(row, { alpha: 1, y }, 200, ease.outQuad);
    }

    private systemLine(text: string): Container {
        const width = this.config.width;
        const row = new Container({ label: 'ChatSystem' });
        const label = this.make(Label, { texts: { text }, size: 13, color: this.context.theme.muted, align: 'center', wrapWidth: width - 40, anchorX: 0.5 });
        label.x = width / 2;
        row.addChild(label);
        row.y = this.nextY + 4;
        this.nextY += label.layoutHeight + 14;
        this.lastFrom = null;
        return row;
    }

    private chatBubble(msg: ChatMessage): Container {
        const theme = this.context.theme;
        const width = this.config.width;
        const mine = msg.from === this.config.me;
        const row = new Container({ label: 'ChatMessage' });
        let y = 0;

        if (!mine && this.lastFrom !== msg.from) {
            const name = this.make(Label, { texts: { text: msg.from }, size: 12, weight: '700', color: theme.accent });
            name.position.set(PAD + 12, 0);
            row.addChild(name);
            y = name.layoutHeight + 3;
        }
        const text = this.make(Label, { texts: { text: msg.text }, size: 16, color: mine ? theme.onAccent : theme.text, wrapWidth: Math.round(width * 0.74) - 24 });
        const bw = Math.ceil(text.layoutWidth + 24);
        const bh = Math.ceil(text.layoutHeight + 16);
        const x = mine ? width - PAD - bw : PAD;
        const fill = mine ? (this.config.assets.mine ?? theme.accent) : (this.config.assets.theirs ?? theme.panelHover);
        const bubble = this.make(Panel, { width: bw, height: bh, background: { fill, radius: 14 } });
        bubble.position.set(x, y);
        text.position.set(x + 12, y + 8);
        row.addChild(bubble, text);

        const gap = this.lastFrom === msg.from ? 4 : 10;
        row.y = this.nextY + (this.nextY === PAD ? 0 : gap - 4);
        this.nextY = row.y + y + bh + 4;
        this.lastFrom = msg.from;
        return row;
    }
}
