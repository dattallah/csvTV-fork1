// Fork: set by main.ts when the app runs without Dropbox. Tests and upstream behaviour leave it off.
export const forkMode = { localOnly: false };
export const keySavedLabel = () => forkMode.localOnly ? 'Saved on this device' : 'Saved in Dropbox';
