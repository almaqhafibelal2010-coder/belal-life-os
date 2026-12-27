/**
 * Project Infinity — Phase 6 local-first sync foundation.
 * No network requests are made here. A remote adapter must be explicitly configured
 * and must enforce per-user access on the server before sync can be enabled.
 */
export const SYNC_SCHEMA_VERSION = 1;

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function validateLifeOSBackup(value) {
  if (!isPlainObject(value)) return { valid:false, reason:'Die Datei enthält kein JSON-Objekt.' };
  if (!Array.isArray(value.tasks) || !Array.isArray(value.recurring) || !isPlainObject(value.settings)) {
    return { valid:false, reason:'Das Backup entspricht nicht dem Life-OS-Datenformat.' };
  }
  if (value.version !== undefined && (!Number.isInteger(value.version) || value.version < 1)) {
    return { valid:false, reason:'Die Datenversion ist ungültig.' };
  }
  return { valid:true, reason:'Backup-Struktur erkannt.' };
}

export function summarizeLocalData(data = {}) {
  const collections = [
    'tasks','recurring','customEvents','goals','subjects','grades','assessments',
    'studySessions','workoutSessions','exerciseLogs','sleepEntries','nutritionEntries',
    'financeEntries','huaweiHealthEntries','journal','reminders','drinkEntries','customFoods'
  ];
  const counts = Object.fromEntries(collections.map(key => [key, Array.isArray(data[key]) ? data[key].length : 0]));
  const totalRecords = Object.values(counts).reduce((sum, count) => sum + count, 0)
    + Object.keys(isPlainObject(data.daily) ? data.daily : {}).length;
  let approximateBytes = 0;
  try { approximateBytes = new TextEncoder().encode(JSON.stringify(data)).length; } catch { /* estimate unavailable */ }
  return { counts, totalRecords, approximateBytes };
}

export function createSyncEnvelope(data, metadata = {}) {
  const validation = validateLifeOSBackup(data);
  if (!validation.valid) throw new TypeError(validation.reason);
  return {
    schemaVersion: SYNC_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    source: 'belal-life-os',
    deviceId: typeof metadata.deviceId === 'string' ? metadata.deviceId : null,
    revision: Number.isInteger(metadata.revision) ? metadata.revision : 0,
    payload: structuredClone(data),
  };
}

export function inspectSyncConfiguration(config = {}) {
  const url = String(config.url || '').trim();
  const publicKey = String(config.publicKey || '').trim();
  const urlValid = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(url);
  let tokenRole = '';
  try {
    const part = publicKey.split('.')[1];
    if (part) {
      const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
      const decoded = typeof atob === 'function' ? atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')) : '';
      tokenRole = String(JSON.parse(decoded).role || '');
    }
  } catch { /* opaque publishable keys do not contain a JWT role */ }
  const keyLooksSecret = /service[_ -]?role|secret|private/i.test(publicKey) || tokenRole === 'service_role';
  const keyValid = publicKey.length > 20 && !keyLooksSecret;
  return {
    configured: urlValid && keyValid,
    urlValid,
    keyValid,
    safeToExpose: !keyLooksSecret,
    status: urlValid && keyValid ? 'configured-not-connected' : 'local-only',
    message: urlValid && keyValid
      ? 'Konfiguration erkannt. Verbindung und Zugriffsregeln wurden noch nicht serverseitig geprüft.'
      : 'Kein Cloud-Backend konfiguriert. Alle Daten bleiben lokal.',
  };
}

/** Deliberately no implicit sync: conflicts need a reviewed merge policy. */
export function planSync(localEnvelope, remoteEnvelope) {
  if (!localEnvelope || !remoteEnvelope) return { action:'manual-review', reason:'Eine Seite enthält noch keinen Datenstand.' };
  if (localEnvelope.schemaVersion !== remoteEnvelope.schemaVersion) {
    return { action:'migration-required', reason:'Die Datenmodell-Versionen unterscheiden sich.' };
  }
  if (localEnvelope.revision === remoteEnvelope.revision) {
    return { action:'in-sync', reason:'Beide Revisionen stimmen überein.' };
  }
  return { action:'manual-review', reason:'Unterschiedliche Datenstände: vor dem Zusammenführen muss ein Backup erstellt und der Konflikt geprüft werden.' };
}
