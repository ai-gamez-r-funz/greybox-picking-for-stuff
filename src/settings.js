// Player settings: kept separately from the save so a reset doesn't wipe them.
const KEY = 'greybox-picker-settings-v1';
const DEFAULTS = { sens: 1, invertY: false, minimap: 'normal', highlightSpotted: true, findCounter: true, touch: 'auto' };
export const SET = { ...DEFAULTS };
try { Object.assign(SET, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(SET)); } catch (e) { /* private mode */ } }
export const touchWanted = () => SET.touch === 'on' || (SET.touch === 'auto' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window));
