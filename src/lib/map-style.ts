// Recolors an OpenFreeMap (OpenMapTiles schema) style with the PALESTILE palette and Arabic labels.
const PALETTE = {
  bg: '#e7e0d1', surface: '#f1ebdd', ink: '#15110d', inkSoft: '#4a4136',
  water: '#b9c9c6', road: '#f7f2e6', roadMajor: '#fbf8f0', building: '#d9d0bd', park: '#d8d9bd',
};

const FILL: Record<string, string> = {
  park: PALETTE.park, water: PALETTE.water, landuse_residential: PALETTE.bg,
  landcover_wood: PALETTE.park, building: PALETTE.building, aeroway: PALETTE.surface,
};

export function themeStyle(style: any): any {
  for (const l of style.layers) {
    l.paint ??= {};
    l.layout ??= {};
    if (l.type === 'background') l.paint['background-color'] = PALETTE.bg;
    else if (l.type === 'fill') {
      const key = Object.keys(FILL).find((k) => l.id.startsWith(k));
      if (key) l.paint['fill-color'] = FILL[key];
    } else if (l.type === 'line') {
      if (/^highway_(motorway|major)/.test(l.id)) l.paint['line-color'] = /casing/.test(l.id) ? '#cbbfa7' : PALETTE.roadMajor;
      else if (/^highway_/.test(l.id)) l.paint['line-color'] = PALETTE.road;
      else if (/^waterway/.test(l.id)) l.paint['line-color'] = PALETTE.water;
      else if (/^boundary/.test(l.id)) l.layout.visibility = 'none'; // heritage map: no political borders
    } else if (l.type === 'symbol') {
      if (/shield/.test(l.id)) { l.layout.visibility = 'none'; continue; }
      if (l.layout['text-field'] !== undefined) {
        l.layout['text-field'] = ['coalesce', ['get', 'name:ar'], ['get', 'name']];
        l.paint['text-color'] = PALETTE.ink;
        l.paint['text-halo-color'] = PALETTE.bg;
        l.paint['text-halo-width'] = 1.4;
      }
    }
  }
  return style;
}
