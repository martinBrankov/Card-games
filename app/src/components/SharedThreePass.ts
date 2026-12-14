import { WebGLRenderer, type Scene, type Camera } from 'three';
import { type Renderer, type Matrix } from 'pixi.js';

/** Draw a Three scene between Pixi batches on the main framebuffer.
 * Pixi owns the canvas, pixel density, context lifetime and stencil buffer.
 * Use outside masks/filters, with an axis-aligned parent.
 */
export class SharedThreePass {
    private three?: WebGLRenderer;
    private failed = false;

    constructor(
        private scene: Scene,
        private camera: Camera,
    ) {}

    render(pixi: Renderer, transform: Matrix, width: number, height: number, anchor: number) {
        if (this.failed || !('gl' in pixi) || !pixi.renderTarget.renderingToScreen) return false;
        const gl = pixi.gl;
        if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext) || gl.isContextLost()) return false;
        const density = pixi.resolution;
        const w = Math.round(width * transform.a * density);
        const h = Math.round(height * transform.d * density);
        const x = Math.round(transform.tx * density - w * anchor);
        const y = gl.drawingBufferHeight - Math.round(transform.ty * density);
        if (w <= 0 || h <= 0) return false;
        try {
            gl.bindVertexArray(null);
            if (!this.three) {
                if (!gl.getContextAttributes()?.depth) return false;
                this.three = new WebGLRenderer({ canvas: gl.canvas, context: gl });
                this.three.autoClear = false;
            }
            const three = this.three;
            three.resetState();
            three.setViewport(x, y, w, h);
            three.setScissor(x, y, w, h);
            three.setScissorTest(true);
            three.clearDepth();
            three.render(this.scene, this.camera);
            return true;
        } catch (error) {
            this.failed = true;
            console.warn('Shared 3D pass unavailable', error);
            return false;
        } finally {
            this.three?.resetState();
            pixi.resetState();
        }
    }

    destroy() {
        this.three?.dispose();
        this.three = undefined;
    }
}
