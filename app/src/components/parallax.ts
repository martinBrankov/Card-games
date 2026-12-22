import { MathUtils, type PerspectiveCamera, type Vector3 } from 'three';

/** Screen-space travel relative to the gameplay camera. A negative value
 * brings the scenery forward, a positive one sets it farther back. */
export function depthFactor(radius: number) {
    return MathUtils.lerp(-0.15, 0.14, MathUtils.smoothstep(radius, 85, 125));
}

/** Compute the lateral offset from a fixed world anchor. Only the camera's
 * right axis matters. No accumulated yaw, so a full turn always closes. */
export function parallaxOffset(camera: PerspectiveCamera, anchor: Vector3, factor: number, out: Vector3) {
    out.setFromMatrixColumn(camera.matrixWorld, 0);
    return out.multiplyScalar((out.dot(camera.position) - out.dot(anchor)) * factor);
}
