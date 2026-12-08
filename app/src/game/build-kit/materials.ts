/** The building materials of Мостостроител, Земетресение and Рампа (pure data). */

export type MaterialId = 'road' | 'wood' | 'steel' | 'cable';

export interface Material {
    id: MaterialId;
    /** Price per px of length (лв). */
    cost: number;
    /** The longest beam, px. */
    maxLength: number;
    /** The pull it takes before breaking, and the push before buckling (force units: mass × px/s²). */
    strength: number;
    crush: number;
    /** Mass per px. */
    density: number;
    /** Pulls only (a rope). */
    cable: boolean;
    /** Wheels roll on it (the road deck). */
    solid: boolean;
    /** Drawn thickness, px. */
    thickness: number;
    /** Drawn colour without a picture, and its edge. */
    color: number;
    edge: number;
}

export const MATERIALS: Record<MaterialId, Material> = {
    road: { id: 'road', cost: 2.5, maxLength: 60, strength: 22000, crush: 19000, density: 0.03, cable: false, solid: true, thickness: 7, color: 0x5a5048, edge: 0x2a2420 },
    wood: { id: 'wood', cost: 1.2, maxLength: 80, strength: 17000, crush: 15000, density: 0.015, cable: false, solid: false, thickness: 6, color: 0xa8743a, edge: 0x5a3818 },
    steel: { id: 'steel', cost: 3.2, maxLength: 120, strength: 45000, crush: 40000, density: 0.025, cable: false, solid: false, thickness: 6, color: 0xb03a2a, edge: 0x5a1a10 },
    cable: { id: 'cable', cost: 0.9, maxLength: 160, strength: 30000, crush: Infinity, density: 0.005, cable: true, solid: false, thickness: 3, color: 0x2a2a2a, edge: 0x101010 },
};

/** The order of the material buttons. */
export const MATERIAL_ORDER: MaterialId[] = ['road', 'wood', 'steel', 'cable'];
