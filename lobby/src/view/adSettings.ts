/** Google's consent message (AdSense „Privacy & messaging“), present once its ad script has loaded. */
interface Consent {
    callbackQueue: object[];
    showRevocationMessage?: () => void;
}
type Tcf = (command: string, version: number, answer: (data: { gdprApplies?: boolean } | null, ok: boolean) => void) => void;

/**
 * „Настройки за реклами“ (`a[data-ad-settings]` in `root`) opens Google's consent message again, so the player can
 * change the choice. Without a message for this visitor (outside Europe, no ads, Google's script blocked) the link
 * leads to its own address: the ads part of the privacy page.
 */
export function mountAdSettings(root: HTMLElement): void {
    const page = window as unknown as { googlefc?: Partial<Consent>; __tcfapi?: Tcf };
    let applies = false;
    const consent = (page.googlefc ??= {}) as Consent;
    (consent.callbackQueue ??= []).push({
        CONSENT_API_READY: () => page.__tcfapi?.('addEventListener', 0, (data, ok) => { applies = ok && data?.gdprApplies === true; }),
    });
    root.addEventListener('click', (event) => {
        if (!(event.target as Element).closest('a[data-ad-settings]') || !applies || !page.googlefc?.showRevocationMessage) return;
        event.preventDefault();
        page.googlefc.showRevocationMessage();
    });
}
