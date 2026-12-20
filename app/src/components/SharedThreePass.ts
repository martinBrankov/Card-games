import {
    WebGLRenderer, WebGLRenderTarget, Mesh, MeshBasicMaterial, PlaneGeometry, OrthographicCamera,
    CustomBlending, OneFactor, OneMinusSrcAlphaFactor, SRGBColorSpace, type Scene, type Camera,
} from 'three';
import { type Renderer, type Matrix } from 'pixi.js';

/** Draw a Three scene between Pixi batches on the active framebuffer.
 * Pixi owns the canvas, pixel density, context lifetime and stencil buffer.
 * Use with an axis-aligned parent.
 */
export class SharedThreePass {
    private three?: WebGLRenderer;
    private failed = false;
    private composite?: ActorLayer;

    constructor(
        private scene: Scene,
        private camera: Camera,
    ) {}

    render(pixi: Renderer, transform: Matrix, width: number, height: number, anchor: number) {
        if (this.failed || !('gl' in pixi)) return false;
        const targets = pixi.renderTarget;
        // Both the glass back buffer and a temporary modal blur are texture
        // targets. Their origin and resolution can differ from the screen.
        const buffered = !targets.renderTarget.isRoot;
        const offset = pixi.globalUniforms.globalUniformData.offset;
        const saved = targets.getBindState();
        const gl = pixi.gl;
        if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext) || gl.isContextLost()) return false;
        const density = targets.renderTarget.colorTexture.source.resolution;
        const w = Math.round(width * transform.a * density);
        const h = Math.round(height * transform.d * density);
        const x = Math.round((transform.tx - offset.x) * density - w * anchor);
        const bottom = Math.round((transform.ty - offset.y) * density);
        const y = buffered ? bottom - h : gl.drawingBufferHeight - bottom;
        if (w <= 0 || h <= 0) return false;
        try {
            gl.bindVertexArray(null);
            if (!this.three) {
                if (!buffered && !gl.getContextAttributes()?.depth) return false;
                gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
                this.three = new WebGLRenderer({ canvas: gl.canvas, context: gl });
                this.three.autoClear = false;
            }
            const three = this.three;
            three.resetState();
            if (buffered) {
                const framebuffer = targets.getGpuRenderTarget(targets.renderTarget).framebuffer;
                if (!framebuffer) return false;
                const layer = this.composite ??= new ActorLayer();
                layer.target.setSize(w, h);
                three.setRenderTarget(layer.target);
                three.setClearColor(0, 0);
                three.clear();
                three.render(this.scene, this.camera);
                three.setRenderTarget(null);
                three.state.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
                three.setViewport(x, y, w, h);
                three.render(layer.quad, layer.camera);
                return true;
            }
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
            targets.bind(saved);
        }
    }

    destroy() {
        this.composite?.destroy();
        this.composite = undefined;
        this.three?.dispose();
        this.three = undefined;
    }
}

// Keep Three's depth and face winding intact. Pixi textures use the opposite
// vertical axis, so flip only the final, premultiplied layer on the GPU.
class ActorLayer {
    readonly target = new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace, samples: 2 });
    readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
    readonly quad = new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({
        map: this.target.texture, depthTest: false, depthWrite: false, transparent: true,
        blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));

    constructor() {
        this.camera.position.z = 1;
        this.target.texture.repeat.y = -1;
        this.target.texture.offset.y = 1;
    }

    destroy() {
        this.target.dispose();
        this.quad.geometry.dispose();
        this.quad.material.dispose();
    }
}
