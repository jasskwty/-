import { SAVE_VERSION } from './engine';

export const SAVE_KEYS = { AUTO_KEY: 'kuwait-glory-autosave', SLOT_KEY: 'kuwait-glory-save' };

export function readSave(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.version !== SAVE_VERSION) return null;
    return { ...s, speed: 0, autosave: false };
  } catch {
    return null;
  }
}

export function writeSave(key, state) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...state, autosave: false }));
    return true;
  } catch {
    return false;
  }
}
