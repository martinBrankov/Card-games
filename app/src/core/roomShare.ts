import qrcode from 'qrcode-generator';
import { isGameServer } from '../../../shared/gameServers';

/** Keep the invitation out of HTTP request URLs and generate the code entirely on device. */
export function sharePanel(game: string, code: string, watch = false): HTMLElement {
    const link = new URL('./play.html',location.href);
    link.searchParams.set('game',game);
    // who watches goes to the server where the table is
    const server = watch ? new URLSearchParams(location.search).get('server') : null;
    link.hash = (watch ? 'watch=' : 'join=') + encodeURIComponent(code) + (server && isGameServer(server, game) ? '&on=' + encodeURIComponent(server) : '');
    const qr = qrcode(0,'M');
    qr.addData(link.href);
    qr.make();
    const image = new Image();
    image.src = qr.createDataURL(6);
    image.alt = watch ? 'QR код за гледане' : 'QR код за присъединяване към масата';
    const panel = document.createElement('div');
    panel.className = 'room-share';
    const hint = document.createElement('p');
    hint.textContent = watch ? 'Зрителите гледат масата на живо. Не виждат картите в ръцете и не могат да играят.' : 'Сканирай или отвори линка. Може и без профил.';
    const field = document.createElement('input');
    field.readOnly = true;
    field.value = link.href;
    field.setAttribute('aria-label',watch ? 'Линк за гледане' : 'Линк за покана');
    field.onclick = () => field.select();
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'gold';
    copy.textContent = 'Копирай линка';
    copy.setAttribute('aria-live','polite');
    copy.onclick = async () => {
        try {
            await navigator.clipboard.writeText(link.href);
            copy.textContent = 'Линкът е копиран ✓';
        } catch {
            field.focus();
            field.select();
            copy.textContent = 'Копирай маркирания текст';
        }
        setTimeout(()=>copy.textContent = 'Копирай линка',2400);
    };
    panel.append(image,hint,field,copy);
    return panel;
}
