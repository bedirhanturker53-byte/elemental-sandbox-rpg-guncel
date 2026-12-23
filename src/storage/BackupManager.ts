import type { SaveData } from '../data/types';
import { EQUIPMENT_SLOT_KEYS, HOTBAR_SIZE, MAIN_INVENTORY_SIZE } from '../systems/InventorySystem';
import { MAX_MAIN_INVENTORY_SIZE } from '../systems/bagStorageLogic';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  migrationManager,
  type MigrationManager,
} from './MigrationManager';

export type ParseSaveJsonResult =
  | {
      readonly ok: true;
      readonly data: SaveData;
      readonly migratedFromVersion: number;
      readonly stepsApplied: number;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateMigratedSaveData(data: unknown): string | null {
  if (!isObject(data)) {
    return 'Kayıt kök nesnesi geçersiz.';
  }
  if (!isObject(data.metadata)) {
    return 'Kayıt metadata alanı eksik.';
  }
  const meta = data.metadata;
  if (meta.saveSchemaVersion !== CURRENT_SAVE_SCHEMA_VERSION) {
    return `Beklenen şema sürümü v${CURRENT_SAVE_SCHEMA_VERSION}, ancak v${String(meta.saveSchemaVersion)} bulundu.`;
  }
  if (typeof meta.worldSeed !== 'number' || !Number.isFinite(meta.worldSeed)) {
    return 'Geçersiz worldSeed değeri.';
  }
  if (meta.worldSize !== 'small' && meta.worldSize !== 'medium' && meta.worldSize !== 'large') {
    return 'Geçersiz worldSize değeri.';
  }
  if (!isObject(data.player) || typeof data.player.x !== 'number' || typeof data.player.y !== 'number') {
    return 'Oyuncu konum verisi eksik veya geçersiz.';
  }
  if (!isObject(data.gameTime) || typeof data.gameTime.minuteOfDay !== 'number') {
    return 'Oyun saati verisi eksik veya geçersiz.';
  }
  if (!isObject(data.inventory)) {
    return 'Envanter verisi eksik.';
  }
  const inv = data.inventory;
  if (!Array.isArray(inv.hotbar) || inv.hotbar.length !== HOTBAR_SIZE) {
    return `Hotbar ${HOTBAR_SIZE} yuva içermelidir.`;
  }
  if (
    !Array.isArray(inv.main) ||
    inv.main.length < MAIN_INVENTORY_SIZE ||
    inv.main.length > MAX_MAIN_INVENTORY_SIZE
  ) {
    return `Ana envanter ${MAIN_INVENTORY_SIZE} ile ${MAX_MAIN_INVENTORY_SIZE} arasında yuva içermelidir.`;
  }
  if (!isObject(inv.equipment)) {
    return 'Ekipman verisi eksik.';
  }
  for (const eqKey of EQUIPMENT_SLOT_KEYS) {
    if (!(eqKey in inv.equipment)) {
      return `Ekipman yuvası eksik: ${eqKey}`;
    }
  }
  if (!Array.isArray(data.chests)) {
    return 'Sandık verisi dizi olmalıdır.';
  }
  if (!Array.isArray(data.worldDelta)) {
    return 'worldDelta verisi dizi olmalıdır.';
  }
  return null;
}

export function serializeSaveData(data: SaveData): string {
  return JSON.stringify(data, null, 2);
}

export function measureSaveDataBytes(data: SaveData): number {
  const json = JSON.stringify(data);
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(json).byteLength;
  }
  return json.length;
}

export function parseAndValidateSaveJson(
  jsonText: string,
  migrator: MigrationManager = migrationManager
): ParseSaveJsonResult {
  if (typeof jsonText !== 'string' || jsonText.trim().length === 0) {
    return { ok: false, error: 'Boş JSON dosyası yüklenemez.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Bilinmeyen JSON sözdizimi hatası';
    return { ok: false, error: `Bozuk JSON formatı: ${msg}` };
  }

  try {
    const migrated = migrator.migrate(parsed);
    const validationError = validateMigratedSaveData(migrated.data);
    if (validationError !== null) {
      return { ok: false, error: `Kayıt doğrulama hatası: ${validationError}` };
    }
    return {
      ok: true,
      data: migrated.data,
      migratedFromVersion: migrated.migratedFromVersion,
      stepsApplied: migrated.stepsApplied,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Kayıt göçü başarısız oldu.';
    return { ok: false, error: msg };
  }
}

export function downloadSaveJsonFile(data: SaveData, customFilename?: string): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const timestamp = data.metadata.savedAtIso.replace(/[:.]/g, '-').slice(0, 19);
  const filename =
    customFilename ?? `elemental-sandbox-seed-${data.metadata.worldSeed}-${timestamp}.json`;
  const json = serializeSaveData(data);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

export function readJsonFile(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Dosya metin olarak okunamadı.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Dosya okuma hatası.'));
    };
    reader.readAsText(file, 'utf-8');
  });
}

export type PrepareImportedSaveResult =
  | {
      readonly ok: true;
      readonly data: SaveData;
      readonly assignedId: string;
      readonly idRenamed: boolean;
      readonly migratedFromVersion: number;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

/**
 * Validates and migrates an imported JSON save string while guaranteeing existing worlds
 * are never overwritten on slot ID collisions.
 */
export function validateAndPrepareImportedSave(
  jsonText: string,
  existingWorldIds: ReadonlySet<string> | readonly string[],
  migrator: MigrationManager = migrationManager
): PrepareImportedSaveResult {
  const parsed = parseAndValidateSaveJson(jsonText, migrator);
  if (!parsed.ok) {
    return parsed;
  }

  const existingSet =
    existingWorldIds instanceof Set ? existingWorldIds : new Set(existingWorldIds);
  const originalId =
    typeof parsed.data.id === 'string' && parsed.data.id.trim().length > 0
      ? parsed.data.id.trim()
      : 'imported_world';

  let assignedId = originalId;
  let idRenamed = false;
  if (existingSet.has(assignedId)) {
    idRenamed = true;
    const suffixBase = Date.now().toString(36);
    let attempt = 0;
    do {
      assignedId =
        attempt === 0
          ? `imported_${suffixBase}`
          : `imported_${suffixBase}_${attempt.toString(36)}`;
      attempt += 1;
    } while (existingSet.has(assignedId));
  }

  return {
    ok: true,
    data: {
      ...parsed.data,
      id: assignedId,
    },
    assignedId,
    idRenamed,
    migratedFromVersion: parsed.migratedFromVersion,
  };
}

export function buildSaveExportFilename(worldName: string, version: string = '3.8.0'): string {
  const slug = worldName
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `elemental-sandbox-${slug || 'dunya'}-v${version}.json`;
}

