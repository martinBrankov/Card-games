/** The simulation and both renderers measure the same plank tops in metres. */
export const BRIDGE = { first: 38, period: 120, ramp: 12, length: 48, height: 3 };
export function bridgeAt(at: number) {
    const index = Math.floor((at - BRIDGE.first) / BRIDGE.period);
    const along = at - BRIDGE.first - index * BRIDGE.period;
    if (index < 0 || along >= BRIDGE.length) return null;
    const rise = Math.min(along, BRIDGE.length - along, BRIDGE.ramp);
    const slope = along < BRIDGE.ramp ? 1 : along > BRIDGE.length - BRIDGE.ramp ? -1 : 0;
    return { lane: index % 2 ? -1 : 1, along, height: rise * BRIDGE.height / BRIDGE.ramp, slope: slope * BRIDGE.height / BRIDGE.ramp };
}

export function floorAt(at: number, x: number): number {
    const bridge = bridgeAt(at);
    return bridge && Math.abs(bridge.lane - x) <= 0.5 ? bridge.height : 0;
}
