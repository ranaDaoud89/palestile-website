import type { Marker } from './markers';

export type Cluster = { key: string; lng: number; lat: number; members: Marker[] };

const TILE = 256;

function project(lng: number, lat: number, zoom: number) {
  const scale = TILE * 2 ** zoom;
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * scale, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * scale };
}

/** Groups markers whose screen positions fall in the same radiusPx grid cell. At or above maxClusterZoom every marker stands alone. */
export function clusterMarkers(markers: Marker[], zoom: number, radiusPx = 56, maxClusterZoom = 15): Cluster[] {
  if (zoom >= maxClusterZoom) {
    return markers.map((m) => ({ key: `m${m.id}`, lng: m.lng, lat: m.lat, members: [m] }));
  }
  const cells = new Map<string, Marker[]>();
  for (const m of markers) {
    const p = project(m.lng, m.lat, zoom);
    const cell = `${Math.floor(p.x / radiusPx)}:${Math.floor(p.y / radiusPx)}`;
    (cells.get(cell) ?? cells.set(cell, []).get(cell)!).push(m);
  }
  return [...cells.values()].map((members) => {
    const ids = members.map((m) => m.id).sort();
    return {
      key: members.length === 1 ? `m${ids[0]}` : `c${ids.join('-')}`,
      lng: members.reduce((s, m) => s + m.lng, 0) / members.length,
      lat: members.reduce((s, m) => s + m.lat, 0) / members.length,
      members,
    };
  });
}
