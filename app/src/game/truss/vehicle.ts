/**
 * Rigid bodies and vehicles made of truss nodes (pure): a frame is a few nodes held rigid by links between
 * every pair; a vehicle is a frame on round wheel nodes, each held to the frame by four soft links (the
 * springs); a crate is a rigid square whose edges are solid (other things rest on it) and whose corners
 * are round (it rests on things).
 */
import type { Vec } from '../physics/vec';
import type { Truss, TrussLink, TrussNode } from './Truss';

export interface RigidSpec {
    points: Vec[];
    /** Total mass, spread evenly over the points. */
    mass: number;
    group: number;
    /** Edges (index pairs) that others rest on (a truck's bed, a crate's sides). */
    solid?: [number, number][];
    /** Radius of the points for touching (corners of a crate); 0 = they pass through. */
    radius?: number;
    friction?: number;
    /** Touch masks of the points and of the solid edges (default 1). */
    mask?: number;
    edgeMask?: number;
    /** Friction of the solid edges (default 0.9). */
    edgeFriction?: number;
    tag?: string;
}

export interface Rigid {
    nodes: TrussNode[];
    links: TrussLink[];
}

/** A rigid piece: its points joined pair by pair (rigid, never breaking). */
export function addRigid(truss: Truss, spec: RigidSpec): Rigid {
    const mass = spec.mass / spec.points.length;
    const nodes = spec.points.map((p) => truss.addNode({ x: p.x, y: p.y, mass, group: spec.group, radius: spec.radius ?? 0, friction: spec.friction, mask: spec.mask, tag: spec.tag }));
    const solid = new Set((spec.solid ?? []).map(([i, j]) => `${Math.min(i, j)}:${Math.max(i, j)}`));
    const links: TrussLink[] = [];
    for (let i = 0; i < nodes.length; i++)
        for (let j = i + 1; j < nodes.length; j++) links.push(truss.addLink(nodes[i], nodes[j], { group: spec.group, solid: solid.has(`${i}:${j}`), thickness: 3, mask: spec.edgeMask, friction: spec.edgeFriction, tag: spec.tag }));
    return { nodes, links };
}

/** Where a frame is and how it is turned: the mean of its nodes, the angle from node `from` to node `to`. */
export function framePose(nodes: TrussNode[], from = 0, to = 1): { x: number; y: number; angle: number } {
    const x = nodes.reduce((s, n) => s + n.x, 0) / nodes.length;
    const y = nodes.reduce((s, n) => s + n.y, 0) / nodes.length;
    return { x, y, angle: Math.atan2(nodes[to].y - nodes[from].y, nodes[to].x - nodes[from].x) };
}

export interface VehicleSpec {
    /** The body (the box between the wheels' tops), px. */
    length: number;
    height: number;
    wheelRadius: number;
    /** Wheel centres from the rear of the body, px. */
    axles: number[];
    /** Wheel centres this far below the body's bottom (negative = in the wheel arches). */
    drop: number;
    mass: number;
    wheelMass: number;
    /** Softness of the springs (0 = rigid). */
    spring: number;
    /** Their dampers (default 100: they settle in about a third of a second). */
    damper?: number;
    /** Grip of the tyres. */
    grip?: number;
}

export interface Vehicle {
    spec: VehicleSpec;
    group: number;
    /** Rear-bottom, front-bottom, front-top, rear-top. */
    body: TrussNode[];
    wheels: TrussNode[];
    links: TrussLink[];
}

/**
 * A vehicle standing on level ground at `groundY` with the rear of its body at `x`, facing right
 * (mirrored: facing left).
 */
export function addVehicle(truss: Truss, spec: VehicleSpec, x: number, groundY: number, group: number, mirrored = false): Vehicle {
    const wheelY = groundY - spec.wheelRadius;
    const bottom = wheelY - spec.drop;
    const dir = mirrored ? -1 : 1;
    const corners = [
        { x, y: bottom },
        { x: x + dir * spec.length, y: bottom },
        { x: x + dir * spec.length, y: bottom - spec.height },
        { x, y: bottom - spec.height },
    ];
    const frame = addRigid(truss, { points: corners, mass: spec.mass, group, tag: 'vehicle' });
    const links = [...frame.links];
    const wheels = spec.axles.map((ax) => {
        const wheel = truss.addNode({ x: x + dir * ax, y: wheelY, mass: spec.wheelMass, radius: spec.wheelRadius, friction: spec.grip ?? 1, rolls: true, group, tag: 'wheel' });
        for (const corner of frame.nodes) links.push(truss.addLink(corner, wheel, { compliance: spec.spring, damper: spec.damper ?? 100, group, tag: 'spring' }));
        return wheel;
    });
    return { spec, group, body: frame.nodes, wheels, links };
}

/** All wheels driven at `speed` (px/s along the ground, + = forward), or rolling freely (null). */
export function drive(vehicle: Vehicle, speed: number | null): void {
    for (const wheel of vehicle.wheels) wheel.motor = speed;
}

/** The vehicle's body: centre and angle (0 = level). */
export function vehiclePose(vehicle: Vehicle): { x: number; y: number; angle: number } {
    return framePose(vehicle.body, 0, 1);
}

/** How far the body is turned from level, rad (0…π; > π/2 = on its roof). */
export function tilt(vehicle: Vehicle): number {
    const { angle } = vehiclePose(vehicle);
    return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
}

/** The vehicle's turning speed about its centre of mass, rad/s (+ = clockwise on screen). */
export function turning(vehicle: Vehicle): number {
    const nodes = [...vehicle.body, ...vehicle.wheels];
    const m = nodes.reduce((s, n) => s + n.mass, 0);
    const cx = nodes.reduce((s, n) => s + n.mass * n.x, 0) / m;
    const cy = nodes.reduce((s, n) => s + n.mass * n.y, 0) / m;
    const vx = nodes.reduce((s, n) => s + n.mass * n.vx, 0) / m;
    const vy = nodes.reduce((s, n) => s + n.mass * n.vy, 0) / m;
    let l = 0;
    let i = 0;
    for (const n of nodes) {
        const rx = n.x - cx;
        const ry = n.y - cy;
        l += n.mass * (rx * (n.vy - vy) - ry * (n.vx - vx));
        i += n.mass * (rx * rx + ry * ry);
    }
    return i > 0 ? l / i : 0;
}

/**
 * Turns a flying vehicle's speed of turning towards `target` (rad/s) by `share` (0…1) – the driver
 * keeping it steady in the air: the whole vehicle turns as one about its centre of mass.
 */
export function steer(vehicle: Vehicle, target: number, share: number): void {
    const nodes = [...vehicle.body, ...vehicle.wheels];
    const m = nodes.reduce((s, n) => s + n.mass, 0);
    const cx = nodes.reduce((s, n) => s + n.mass * n.x, 0) / m;
    const cy = nodes.reduce((s, n) => s + n.mass * n.y, 0) / m;
    const dw = (target - turning(vehicle)) * share;
    for (const n of nodes) {
        n.vx += -dw * (n.y - cy);
        n.vy += dw * (n.x - cx);
    }
}
