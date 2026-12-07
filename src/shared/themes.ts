// Theme identity only; no gameplay or event scheduling. IDs are stable.
export type Theme = {id:string; name:string; accent:string; description:string; collection:'core'|'world'|'seasonal'; status:'active'|'planned'; iconPath:string};
export const THEMES = [
  {
    "id": "midnight-express",
    "name": "Midnight Express",
    "accent": "#b8ff75",
    "description": "Night rail",
    "collection": "core",
    "status": "active",
    "iconPath": "M17 3a9 9 0 1 0 4 15A9 9 0 0 1 17 3Z M5 4v4 M3 6h4 M20 3v4 M18 5h4"
  },
  {
    "id": "desert-crossing",
    "name": "Desert Crossing",
    "accent": "#ffcb77",
    "description": "Desert rail",
    "collection": "core",
    "status": "active",
    "iconPath": "M2 19q5-10 11-3t9 2 M2 22h20 M15 8a4 4 0 1 0 8 0 M19 1v2 M12 4l2 2"
  },
  {
    "id": "arctic-line",
    "name": "Arctic Line",
    "accent": "#92d9ff",
    "description": "Polar rail",
    "collection": "core",
    "status": "active",
    "iconPath": "M12 2v20 M3.34 7l17.32 10 M3.34 17l17.32-10 M9 4l3 3 3-3 M9 20l3-3 3 3 M3 10l4-1-1-4 M21 14l-4 1 1 4 M3 14l4 1-1 4 M21 10l-4-1 1-4"
  },
  {
    "id": "forest-junction",
    "name": "Forest Junction",
    "accent": "#8de2a0",
    "description": "Woodland rail",
    "collection": "core",
    "status": "active",
    "iconPath": "M8 2 2 12h4l-4 6h12l-4-6h4Z M8 18v4 M18 5l-4 7h3l-3 5h8l-3-5h3Z M18 17v5"
  },
  {
    "id": "neon-metro",
    "name": "Neon Metro",
    "accent": "#e29aff",
    "description": "Future rail",
    "collection": "core",
    "status": "active",
    "iconPath": "M4 19V7l8-4 8 4v12 M2 22h20 M8 19v-7h8v7 M13 5l-4 5h4l-2 5"
  },
  {
    "id": "golden-valley",
    "name": "Golden Valley",
    "accent": "#ffda72",
    "description": "Mountain rail",
    "collection": "core",
    "status": "active",
    "iconPath": "M2 20l7-11 4 6 4-7 5 12Z M6 13l3 2 2-2 M15 11l2 2 2-2 M3 5h5 M5.5 2v6"
  },
  {
    "id": "ocean-link",
    "name": "Ocean Link",
    "accent": "#58e4da",
    "description": "Coastal rail",
    "collection": "core",
    "status": "active",
    "iconPath": "M2 6q2.5-3 5 0t5 0 5 0 5 0 M2 12q2.5-3 5 0t5 0 5 0 5 0 M2 18q2.5-3 5 0t5 0 5 0 5 0"
  },
  {
    "id": "christmas-express",
    "name": "Christmas Express",
    "accent": "#ffcf85",
    "description": "Festive winter",
    "collection": "seasonal",
    "status": "planned",
    "iconPath": "M12 2 5 11h4l-6 7h18l-6-7h4Z M12 18v4 M4 4v4 M2 6h4"
  },
  {
    "id": "lantern-express",
    "name": "Ramadan · Lantern Express",
    "accent": "#ffd782",
    "description": "Lantern-lit night",
    "collection": "seasonal",
    "status": "planned",
    "iconPath": "M9 2h6 M12 2v3 M8 5h8l3 4v8l-3 3H8l-3-3V9Z M9 9v7 M15 9v7 M12 20v2"
  },
  {
    "id": "western-frontier",
    "name": "Western Frontier",
    "accent": "#e8bc8c",
    "description": "Steam frontier",
    "collection": "world",
    "status": "planned",
    "iconPath": "M2 20h20 M9 20V4a2 2 0 0 1 4 0v16 M9 13H5V8 M13 11h5V6 M3 23h18"
  },
  {
    "id": "moroccan-express",
    "name": "Moroccan Express",
    "accent": "#80e1b4",
    "description": "Moroccan architecture",
    "collection": "world",
    "status": "planned",
    "iconPath": "M3 22V10l9-7 9 7v12 M8 22v-7a4 4 0 0 1 8 0v7 M3 10h18 M12 3v-2"
  },
  {
    "id": "savanna-express",
    "name": "Savanna Express",
    "accent": "#f0be77",
    "description": "East African landscapes",
    "collection": "world",
    "status": "planned",
    "iconPath": "M2 21h20 M12 21V11 M12 15l-5-4 M12 15l5-4 M2 11Q5 4 12 8q7-4 10 3Z M18 2a2 2 0 1 0 0 4 2 2 0 1 0 0-4"
  }
] as const satisfies readonly Theme[];
// Frozen historical rotation. Never derive this from the size or order of the catalogue.
export const CORE_THEME_IDS = ["midnight-express", "desert-crossing", "arctic-line", "forest-junction", "neon-metro", "golden-valley", "ocean-link"] as const;
export function themeById(id:string):Theme {return THEMES.find(theme=>theme.id===id)??THEMES[0];}
export function themeForUtcDay(day:string):Theme {
  const index=Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
  return themeById(CORE_THEME_IDS[((index%CORE_THEME_IDS.length)+CORE_THEME_IDS.length)%CORE_THEME_IDS.length]??CORE_THEME_IDS[0]);
}
