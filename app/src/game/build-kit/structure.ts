/** A design turned into a structure to test (pure): joints → nodes (anchors fixed), beams → links of their material. */
import { Truss, type TrussLink, type TrussNode } from '../truss';
import { beamLength, jointById, type Blueprint } from './blueprint';
import { MATERIALS } from './materials';

export interface Structure {
    /** Joint id → its node. */
    nodes: Map<number, TrussNode>;
    /** Beam id → its link. */
    links: Map<number, TrussLink>;
}

export interface StructureOptions {
    /** Joints this round touch the ground (a falling tower lands); 0 = they pass through. */
    jointRadius?: number;
    /** All strengths × this (a level with heavier loads). */
    strength?: number;
}

/** Adds the design to `truss`: every joint gets half the mass of each beam it holds. */
export function addStructure(truss: Truss, bp: Blueprint, options: StructureOptions = {}): Structure {
    const mass = new Map<number, number>();
    for (const beam of bp.beams) {
        const half = (beamLength(bp, beam) * MATERIALS[beam.material].density) / 2;
        mass.set(beam.a, (mass.get(beam.a) ?? 0) + half);
        mass.set(beam.b, (mass.get(beam.b) ?? 0) + half);
    }
    const nodes = new Map<number, TrussNode>();
    for (const j of bp.joints) {
        if (!j.anchor && !mass.has(j.id)) continue;
        const node = truss.addNode({ x: j.x, y: j.y, fixed: j.anchor, mass: Math.max(0.05, mass.get(j.id) ?? 0), radius: j.anchor ? 0 : (options.jointRadius ?? 0), tag: j.anchor ? 'anchor' : 'joint' });
        node.data = j.id;
        nodes.set(j.id, node);
    }
    const k = options.strength ?? 1;
    const links = new Map<number, TrussLink>();
    for (const beam of bp.beams) {
        const m = MATERIALS[beam.material];
        const a = nodes.get(jointById(bp, beam.a).id)!;
        const b = nodes.get(jointById(bp, beam.b).id)!;
        const link = truss.addLink(a, b, { strength: m.strength * k, crush: m.crush * k, cable: m.cable, solid: m.solid, thickness: m.thickness, tag: m.id });
        link.data = beam.id;
        links.set(beam.id, link);
    }
    return { nodes, links };
}

/** Breaks what is overloaded (each torn off one end); returns the beams that broke. */
export function breakOverloaded(truss: Truss, overloaded: TrussLink[]): TrussLink[] {
    const broken: TrussLink[] = [];
    for (const link of overloaded) {
        if (link.broken) continue;
        truss.detach(link);
        broken.push(link);
    }
    return broken;
}
