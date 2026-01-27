// ========================================
// CONFIGURACIÓN Y CONSTANTES
// ========================================

// Configuración de entorno
export const ENV = {
    IS_PRODUCTION: window.location.hostname !== 'localhost' && !window.location.hostname.startsWith('127.0.0.1'),
    VERSION: '2.0.0',
    BUILD_DATE: '2026-01-27'
};

export const CONFIG = {
    SUPABASE_URL: 'https://mkbqdpeitewvwusvxuyr.supabase.co', // AQUI VA LA URL DE SUPABASE
    SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rYnFkcGVpdGV3dnd1c3Z4dXlyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk1MDE4MzksImV4cCI6MjA4NTA3NzgzOX0.vy7wCPkGwTAP-ctHBwW-qi0-UJKFqwgZ0x3pX7nBMNc', // AQUI VA LA KEY ANONIMA DE SUPABASE
    STORAGE_BUCKET: 'resoluciones-pdfs',
    DB_NAME: 'ResolucionesDB',
    DB_VERSION: 2,
    STORE_NAME: 'pdfs_locales',
    EMPLEADOS: ['SOL', 'KARINA', 'JEFA ANA']
};

export const MENSAJES = {
    ERROR: {
        SUPABASE_INIT: 'No se pudo conectar con el servidor. Intente nuevamente.',
        LOGIN_REQUERIDO: 'Debe iniciar sesión para realizar esta acción.',
        ELIMINAR_FALLIDO: 'No se pudo eliminar la resolución.',
        GUARDAR_FALLIDO: 'No se pudo guardar la resolución.',
        PDF_NO_DISPONIBLE: 'El archivo PDF no está disponible.',
        CARGA_DATOS: 'Error al cargar los datos.'
    },
    EXITO: {
        GUARDADO: 'Resolución guardada exitosamente',
        ELIMINADO: 'Resolución eliminada exitosamente',
        ACTUALIZADO: 'Resolución actualizada exitosamente'
    },
    CONFIRMACION: {
        ELIMINAR: '¿Está seguro que desea eliminar esta resolución?',
        ELIMINAR_TODO: 'BORRAR TODO'
    }
};
