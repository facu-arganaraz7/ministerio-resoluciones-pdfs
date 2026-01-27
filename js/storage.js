// ========================================
// MÓDULO DE STORAGE (SUPABASE STORAGE + PDF)
// ========================================

import { appState } from './state.js';
import { CONFIG, ENV } from './config.js';
import { errorHandler } from './errorHandler.js';
import { guardarPDFLocal, obtenerPDFLocal, eliminarPDFLocal } from './database.js';

/**
 * Sube PDF a Supabase Storage
 */
export async function subirPDFStorage(id, blob, sigla, numero, anio) {
    const fileName = `${sigla}-${numero}_${anio}_${id}.pdf`;
    const filePath = `pdfs/${fileName}`;
    
    try {
        const client = appState.getSupabaseClient();
        const { data, error } = await client.storage
            .from(CONFIG.STORAGE_BUCKET)
            .upload(filePath, blob, {
                contentType: 'application/pdf',
                upsert: false
            });
        
        if (error) throw error;
        return { success: true, path: filePath };
    } catch (err) {
        if (!ENV.IS_PRODUCTION) {
            console.error('Error subiendo a Storage:', err);
        }
        return { success: false, error: err.message };
    }
}

/**
 * Descarga PDF desde Supabase Storage
 */
export async function descargarPDFStorage(id) {
    try {
        const client = appState.getSupabaseClient();
        
        const { data: registro, error: errorRegistro } = await client
            .from('resoluciones')
            .select('sigla, numero, anio')
            .eq('id', id)
            .single();
        
        if (errorRegistro) throw errorRegistro;
        
        const fileName = `${registro.sigla}-${registro.numero}_${registro.anio}_${id}.pdf`;
        const filePath = `pdfs/${fileName}`;
        
        const { data, error } = await client.storage
            .from(CONFIG.STORAGE_BUCKET)
            .download(filePath);
        
        if (error) throw error;
        return data;
    } catch (err) {
        if (!ENV.IS_PRODUCTION) {
            console.error('Error descargando de Storage:', err);
        }
        return null;
    }
}

/**
 * Verifica si existe PDF en Storage
 */
export async function verificarPDFStorage(id) {
    try {
        const client = appState.getSupabaseClient();
        
        const { data: registro, error: errorRegistro } = await client
            .from('resoluciones')
            .select('sigla, numero, anio, tiene_pdf')
            .eq('id', id)
            .single();
        
        if (errorRegistro || !registro.tiene_pdf) return false;
        
        const fileName = `${registro.sigla}-${registro.numero}_${registro.anio}_${id}.pdf`;
        const filePath = `pdfs/${fileName}`;
        
        const { data, error } = await client.storage
            .from(CONFIG.STORAGE_BUCKET)
            .list('pdfs', {
                search: fileName
            });
        
        if (error) return false;
        return data && data.length > 0;
    } catch (err) {
        return false;
    }
}

/**
 * Elimina PDF de Storage
 */
export async function eliminarPDFStorage(id, sigla, numero, anio) {
    const fileName = `${sigla}-${numero}_${anio}_${id}.pdf`;
    const filePath = `pdfs/${fileName}`;
    
    try {
        const client = appState.getSupabaseClient();
        const { error } = await client.storage
            .from(CONFIG.STORAGE_BUCKET)
            .remove([filePath]);
        
        if (error) throw error;
        return { success: true };
    } catch (err) {
        if (!ENV.IS_PRODUCTION) {
            console.error('Error eliminando de Storage:', err);
        }
        return { success: false, error: err.message };
    }
}

/**
 * Obtiene PDF (caché local primero, luego nube)
 */
export async function obtenerPDF(id) {
    // Intentar desde caché local primero
    let pdfData = await obtenerPDFLocal(id);
    
    // Si no está local, descargar desde Storage
    if (!pdfData) {
        const blob = await descargarPDFStorage(id);
        if (!blob) return null;
        
        // Guardar en caché para próxima vez
        const arrayBuffer = await blob.arrayBuffer();
        await guardarPDFLocal(id, arrayBuffer);
        return arrayBuffer;
    }
    
    return pdfData;
}
