// ========================================
// UTILIDADES DE SEGURIDAD
// ========================================

/**
 * Escapa caracteres HTML para prevenir XSS
 * @param {string} str - String a escapar
 * @returns {string} - String escapado
 */
export function escapeHTML(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

/**
 * Sanitiza un string removiendo caracteres peligrosos
 * @param {string} str - String a sanitizar
 * @returns {string} - String sanitizado
 */
export function sanitizeString(str) {
    if (!str) return '';
    return str
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
        .replace(/javascript:/gi, '')
        .replace(/on\w+\s*=/gi, '');
}

/**
 * Valida formato de email
 * @param {string} email - Email a validar
 * @returns {boolean}
 */
export function validarEmail(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
}

/**
 * Valida datos de una resolución
 * @param {Object} data - Datos de la resolución
 * @returns {Object} - {valid: boolean, errores: string[]}
 */
export function validarResolucion(data) {
    const errores = [];
    
    // Validar sigla (solo letras mayúsculas y algunos caracteres especiales)
    if (!data.sigla || !/^[A-Z]{2,10}$/.test(data.sigla.trim())) {
        errores.push('Sigla inválida (2-10 letras mayúsculas)');
    }
    
    // Validar número (solo dígitos)
    if (!data.numero || !/^\d{1,10}$/.test(data.numero.trim())) {
        errores.push('Número inválido (solo dígitos, máximo 10)');
    }
    
    // Validar año
    const anio = parseInt(data.anio);
    const currentYear = new Date().getFullYear();
    if (isNaN(anio) || anio < 2000 || anio > currentYear + 1) {
        errores.push(`Año inválido (2000-${currentYear + 1})`);
    }
    
    // Validar expediente
    if (!data.expediente || data.expediente.trim().length === 0) {
        errores.push('Expediente es requerido');
    } else if (data.expediente.length > 50) {
        errores.push('Expediente muy largo (máximo 50 caracteres)');
    }
    
    // Validar tema
    if (!data.tema || data.tema.trim().length === 0) {
        errores.push('Tema es requerido');
    } else if (data.tema.length > 500) {
        errores.push('Tema muy largo (máximo 500 caracteres)');
    }
    
    // Validar observación (opcional pero con límite)
    if (data.observacion && data.observacion.length > 1000) {
        errores.push('Observación muy larga (máximo 1000 caracteres)');
    }
    
    // Validar encargado
    const encargadosValidos = ['SOL', 'KARINA', 'JEFA ANA'];
    if (!data.encargado || !encargadosValidos.includes(data.encargado)) {
        errores.push('Encargado inválido');
    }
    
    return {
        valid: errores.length === 0,
        errores
    };
}

/**
 * Valida tamaño y tipo de archivo PDF
 * @param {File} file - Archivo a validar
 * @returns {Object} - {valid: boolean, error: string}
 */
export function validarPDF(file) {
    const MAX_SIZE = 10 * 1024 * 1024; // 10MB
    
    if (!file) {
        return { valid: true, error: null }; // PDF es opcional
    }
    
    // Validar tipo MIME
    if (file.type !== 'application/pdf') {
        return { valid: false, error: 'El archivo debe ser un PDF' };
    }
    
    // Validar extensión
    const extension = file.name.split('.').pop().toLowerCase();
    if (extension !== 'pdf') {
        return { valid: false, error: 'El archivo debe tener extensión .pdf' };
    }
    
    // Validar tamaño
    if (file.size > MAX_SIZE) {
        return { valid: false, error: 'El PDF no debe superar los 10MB' };
    }
    
    // Validar que no esté vacío
    if (file.size === 0) {
        return { valid: false, error: 'El archivo PDF está vacío' };
    }
    
    return { valid: true, error: null };
}

/**
 * Throttle - Limita la frecuencia de ejecución de una función
 * @param {Function} func - Función a throttlear
 * @param {number} limit - Tiempo mínimo entre ejecuciones (ms)
 * @returns {Function}
 */
export function throttle(func, limit) {
    let inThrottle;
    return function(...args) {
        if (!inThrottle) {
            func.apply(this, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

/**
 * Valida que un string no contenga caracteres SQL peligrosos
 * (Aunque Supabase usa prepared statements, es buena práctica)
 * @param {string} str - String a validar
 * @returns {boolean}
 */
export function validarSQLSafe(str) {
    const sqlPatterns = [
        /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|EXECUTE)\b)/gi,
        /(--|\#|\/\*|\*\/)/gi,
        /('OR'|"OR"|'=|"=)/gi
    ];
    
    return !sqlPatterns.some(pattern => pattern.test(str));
}

/**
 * Sanitiza datos antes de enviar a Supabase
 * @param {Object} data - Objeto con datos
 * @returns {Object} - Objeto sanitizado
 */
export function sanitizeData(data) {
    const sanitized = {};
    
    for (const [key, value] of Object.entries(data)) {
        if (typeof value === 'string') {
            // Eliminar espacios en blanco extra
            sanitized[key] = value.trim();
            // Limitar longitud según el campo
            if (key === 'observacion') {
                sanitized[key] = sanitized[key].substring(0, 1000);
            } else if (key === 'tema') {
                sanitized[key] = sanitized[key].substring(0, 500);
            } else if (key === 'expediente') {
                sanitized[key] = sanitized[key].substring(0, 50);
            }
        } else {
            sanitized[key] = value;
        }
    }
    
    return sanitized;
}
