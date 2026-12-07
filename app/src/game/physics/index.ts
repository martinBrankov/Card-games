/** The 2D physics of the games with physics (shared, pure: no Pixi, no XState). */
export { World, Body, type BodyKind, type BodyOptions, type WorldOptions, type StepEvents, type ContactBegan } from './World';
export { collide, boxCorners, capsuleEnds, containsPoint, CONTACT_MARGIN, type Shape, type Manifold, type ManifoldPoint, type Placed } from './collide';
export * from './vec';
