import { projectSchema, type DrawingProject } from './model';
import { ownershipSchema, type DrawingOwnership } from './ownership';
export interface LocalDraft { project: DrawingProject; ownership?: DrawingOwnership }
let connection: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!connection) connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('map-embed-drawing', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('drafts'); };
    request.onsuccess = () => { const db = request.result; db.onversionchange = () => { db.close(); connection = undefined; }; resolve(db); };
    request.onerror = () => { connection = undefined; reject(new Error('Browser storage is unavailable. Download a project backup to keep your work.')); };
    request.onblocked = () => reject(new Error('Close other drawing tabs to update browser storage.'));
  });
  return connection;
}
export async function readDraft(key = 'current'): Promise<LocalDraft | undefined> {
  const db = await database();
  const value = await new Promise<unknown>((resolve, reject) => { const request = db.transaction('drafts').objectStore('drafts').get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  if (!value) return;
  const draft = value as LocalDraft;
  return { project: projectSchema.parse(draft.project), ownership: draft.ownership ? ownershipSchema.parse(draft.ownership) : undefined };
}
export async function writeDraft(draft: LocalDraft, key = 'current'): Promise<void> {
  const checked = { project: projectSchema.parse(draft.project), ownership: draft.ownership ? ownershipSchema.parse(draft.ownership) : undefined };
  const db = await database();
  await new Promise<void>((resolve, reject) => { const transaction = db.transaction('drafts', 'readwrite'); transaction.objectStore('drafts').put(checked, key); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); transaction.onabort = () => reject(transaction.error); });
}
export async function clearDrafts(): Promise<void> {
  const db = await database();
  await new Promise<void>((resolve, reject) => { const tx = db.transaction('drafts', 'readwrite'); tx.objectStore('drafts').clear(); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
}
