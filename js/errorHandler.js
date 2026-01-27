// ========================================
// MANEJO CENTRALIZADO DE ERRORES
// ========================================

import { notify } from './notifications.js';
import { MENSAJES, ENV } from './config.js';

class ErrorHandler {
    constructor() {
        this.logErrors = !ENV.IS_PRODUCTION; // Solo logs en desarrollo
    }

    /**
     * Maneja errores de forma centralizada
     * @param {Error} error - El objeto de error
     * @param {string} userMessage - Mensaje amigable para el usuario
     * @param {string} context - Contexto donde ocurrió el error
     */
    handle(error, userMessage = null, context = '') {
        // Log estructurado del error (solo en desarrollo)
        if (this.logErrors) {
            console.group(`❌ Error${context ? ` en ${context}` : ''}`);
            console.error('Mensaje:', error.message);
            console.error('Stack:', error.stack);
            console.error('Tipo:', error.name);
            if (error.code) console.error('Código:', error.code);
            console.groupEnd();
        } else {
            // En producción, solo log básico
            console.error(`[Error] ${context}: ${error.message || error}`);
        }

        // Mostrar mensaje al usuario
        const mensaje = userMessage || this.getUserFriendlyMessage(error);
        notify.error(mensaje);

        return { error: true, message: error.message };
    }

    /**
     * Convierte errores técnicos en mensajes amigables
     */
    getUserFriendlyMessage(error) {
        const message = error.message.toLowerCase();

        // Errores de red
        if (message.includes('network') || message.includes('fetch')) {
            return 'Problema de conexión. Verifique su internet.';
        }

        // Errores de autenticación
        if (message.includes('auth') || message.includes('unauthorized')) {
            return 'Su sesión expiró. Por favor inicie sesión nuevamente.';
        }

        // Errores de Supabase
        if (message.includes('unique constraint') || message.includes('duplicate')) {
            return 'Este registro ya existe en el sistema.';
        }

        if (message.includes('foreign key')) {
            return 'No se puede completar la operación por dependencias.';
        }

        // Errores de validación
        if (message.includes('required') || message.includes('null')) {
            return 'Faltan campos obligatorios en el formulario.';
        }

        // Mensaje genérico
        return 'Ocurrió un error inesperado. Intente nuevamente.';
    }

    /**
     * Wrapper para ejecutar funciones async con manejo de errores
     * @param {Function} fn - Función async a ejecutar
     * @param {string} context - Contexto de ejecución
     * @param {string} userMessage - Mensaje personalizado de error
     */
    async safely(fn, context = '', userMessage = null) {
        try {
            return await fn();
        } catch (error) {
            return this.handle(error, userMessage, context);
        }
    }

    /**
     * Valida que los datos requeridos estén presentes
     * @param {Object} data - Objeto con los datos
     * @param {Array} requiredFields - Array de campos requeridos
     * @throws {Error} Si falta algún campo
     */
    validateRequired(data, requiredFields) {
        const missing = requiredFields.filter(field => !data[field] && data[field] !== 0);
        
        if (missing.length > 0) {
            throw new Error(`Campos requeridos faltantes: ${missing.join(', ')}`);
        }
    }
}

// Singleton instance
export const errorHandler = new ErrorHandler();
