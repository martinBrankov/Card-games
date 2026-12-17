/** Soften the HUD already painted on the canvas before painting the dialog. */
export function blurHud(ctx: CanvasRenderingContext2D) {
    ctx.save();
    const scale = ctx.getTransform().a;
    ctx.resetTransform();
    ctx.globalCompositeOperation = 'copy';
    ctx.filter = 'blur(' + 4 * scale + 'px)';
    ctx.drawImage(ctx.canvas, 0, 0);
    ctx.restore();
}
