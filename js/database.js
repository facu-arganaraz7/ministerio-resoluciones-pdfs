// ========================================
// MÓDULO DE BASE DE DATOS (INDEXEDDB)
// ========================================

import { appState } from './state.js';
import { CONFIG } from './config.js';
import { errorHandler } from './errorHandler.js';

/**
 * Inicializa IndexedDB para caché local de PDFs
 */
export async function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(CONFIG.DB_NAME, CONFIG.DB_VERSION);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            appState.setDB(request.result);
            resolve(request.result);
        };

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(CONFIG.STORE_NAME)) {
                db.createObjectStore(CONFIG.STORE_NAME, { keyPath: 'id' });
            }
        };
    });
}

/**
 * Guarda PDF en caché local (IndexedDB)
 */
export async function guardarPDFLocal(id, blob) {
    return new Promise((resolve, reject) => {
        const db = appState.getDB();
        const transaction = db.transaction([CONFIG.STORE_NAME], 'readwrite');
        const store = transaction.objectStore(CONFIG.STORE_NAME);
        const request = store.put({ id: id, pdfData: blob });
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

/**
 * Verifica si existe PDF en caché local
 */
export async function verificarPDFLocal(id) {
    return new Promise((resolve) => {
        const db = appState.getDB();
        const transaction = db.transaction([CONFIG.STORE_NAME], 'readonly');
        const store = transaction.objectStore(CONFIG.STORE_NAME);
        const request = store.count(id);
        request.onsuccess = () => resolve(request.result > 0);
        request.onerror = () => resolve(false);
    });
}

/**
 * Obtiene PDF desde caché local
 */
export async function obtenerPDFLocal(id) {
    return new Promise((resolve, reject) => {
        const db = appState.getDB();
        const transaction = db.transaction([CONFIG.STORE_NAME], 'readonly');
        const store = transaction.objectStore(CONFIG.STORE_NAME);
        const request = store.get(id);
        request.onsuccess = () => resolve(request.result ? request.result.pdfData : null);
        request.onerror = () => reject(request.error);
    });
}

/**
 * Elimina PDF de caché local
 */
export async function eliminarPDFLocal(id) {
    return new Promise((resolve, reject) => {
        const db = appState.getDB();
        const transaction = db.transaction([CONFIG.STORE_NAME], 'readwrite');
        const store = transaction.objectStore(CONFIG.STORE_NAME);
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}
