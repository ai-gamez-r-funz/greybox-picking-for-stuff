// Player settings: kept separately from the save so a reset doesn't wipe them.
const KEY = 'greybox-picker-settings-v1';
const DEFAULTS = { sens: 1, invertY: false, minimap: 'normal', highlightSpotted: true, findCounter: true, touch: true };
export const SET = { ...DEFAULTS };
try { Object.assign(SET, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
if (typeof SET.touch !== 'boolean') SET.touch = SET.touch !== 'off'; // older 'auto'/'on'/'off' values
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(SET)); } catch (e) { /* private mode */ } }
// Phones/tablets: no mouse to capture, so skip the click-to-capture hint there.
export const coarsePointer = () => matchMedia('(pointer: coarse)').matches;
