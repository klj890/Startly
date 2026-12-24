import type { AssetRecord } from '../types'

const DATABASE_NAME = 'startly-assets'
const STORE_NAME = 'assets'
let databasePromise: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'key' })
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error ?? new Error('无法打开本地图片数据库'))
    request.onblocked = () => reject(new Error('本地图片数据库正被其他页面占用'))
  })
  databasePromise.catch(() => { databasePromise = null })
  return databasePromise
}

async function runRequest<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode)
    const request = operation(transaction.objectStore(STORE_NAME))
    let result: T
    request.onsuccess = () => { result = request.result }
    transaction.oncomplete = () => resolve(result)
    transaction.onabort = () => reject(transaction.error ?? request.error ?? new Error('本地图片事务未完成'))
  })
}

export async function putAsset(record: AssetRecord): Promise<void> {
  await runRequest('readwrite', store => store.put(record))
}

export async function getAsset(key: string): Promise<AssetRecord | null> {
  const record = await runRequest('readonly', store => store.get(key)) as AssetRecord | undefined
  return record ?? null
}

export async function deleteAsset(key: string): Promise<void> {
  await runRequest('readwrite', store => store.delete(key))
}

export async function listAssetKeys(): Promise<string[]> {
  const keys = await runRequest('readonly', store => store.getAllKeys())
  return keys.filter((key): key is string => typeof key === 'string')
}
