// Fork: local-only mode without Dropbox.
// Upstream csvTV keeps provider keys (TMDB, MDBList, OMDb, GitHub) in Dropbox's settings.csv and
// only accepts them while a Dropbox session is bound to this device. This module binds a permanent
// local session instead and keeps the keys in this browser's localStorage (plain text, like
// settings.csv in Dropbox). The watch record itself stays in IndexedDB on this device.
import type { DeviceStore, ExchangedSession } from './storage.ts';
import type { SettingRow } from './model.ts';
import { isProviderKey, type ProviderSession } from './provider-credentials.ts';

const accountId = 'local-device';
const keysName = 'csvTV-local-provider-keys';
// The furthest date a JavaScript Date can hold: the local binding never expires.
const forever = 8.64e15;

function readRows(): SettingRow[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(keysName) || '[]');
    return Array.isArray(parsed) ? parsed.filter((row: SettingRow) =>
      row && typeof row.setting === 'string' && typeof row.value === 'string' && isProviderKey(row.setting)) : [];
  } catch { return []; }
}
function writeRows(rows: readonly SettingRow[]): void {
  localStorage.setItem(keysName, JSON.stringify(rows));
}

/** Bind a permanent local session (once per device) and load the saved provider keys. */
export async function enableLocalKeys(store: DeviceStore, active: () => boolean): Promise<void> {
  const snapshot = await store.whenWriter();
  if (!active()) return;
  let session = snapshot.local.dropboxSession as ProviderSession | undefined;
  if (snapshot.local.syncAccountId !== accountId || !session || session.accountId !== accountId) {
    const grant: ExchangedSession = {
      accountId, instanceId: crypto.randomUUID(), signInDeadline: forever, providerExpiresAt: forever,
      accessToken: 'local', refreshToken: 'local', accessExpiresAt: forever,
    };
    await store.commit(snapshot.revision, { local: { syncAccountId: accountId, dropboxSession: grant } });
    session = { accountId, instanceId: grant.instanceId, signInDeadline: forever };
  }
  store.connectProviderKeys(async (key, expected, next, current) => {
    if (!current()) throw new Error('The key was not saved. Try again.');
    const rows = readRows();
    const previous = rows.find(row => row.setting === key)?.value ?? null;
    if (previous !== expected) throw new Error('This key changed in another tab. Reopen Settings and try again.');
    const updated = rows.filter(row => row.setting !== key);
    if (next !== null) updated.push({ setting: key, value: next });
    writeRows(updated);
    return updated;
  }, Date.now);
  await store.loadProviderKeys(session, readRows(), active);
}
