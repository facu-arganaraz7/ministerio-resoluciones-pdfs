// ========================================
// APLICACIÓN PRINCIPAL - VERSIÓN MODULAR COMPLETA
// ========================================

import { CONFIG, MENSAJES, ENV } from './config.js';
import { appState } from './state.js';
import { notify } from './notifications.js';
import { errorHandler } from './errorHandler.js';
import { initAuth, login, logout, updateAuthUI } from './auth.js';
import { initDB, verificarPDFLocal, guardarPDFLocal, eliminarPDFLocal } from './database.js';
import { subirPDFStorage, eliminarPDFStorage, obtenerPDF } from './storage.js';
import { escapeHTML, validarResolucion, validarPDF, sanitizeData, throttle } from './security.js';

// ========================================
// INICIALIZACIÓN
// ========================================

function initSupabase() {
    try {
        if (window.supabase && window.supabase.createClient) {
            const client = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
            appState.setSupabaseClient(client);
            
            if (!ENV.IS_PRODUCTION) {
                console.log('✅ Supabase inicializado correctamente');
                console.log(`📦 Versión: ${ENV.VERSION} | Entorno: ${ENV.IS_PRODUCTION ? 'PRODUCCIÓN' : 'DESARROLLO'}`);
            }
            return true;
        } else {
            if (!ENV.IS_PRODUCTION) {
                console.error('❌ Librería Supabase no encontrada');
            }
            return false;
        }
    } catch (e) {
        if (!ENV.IS_PRODUCTION) {
            console.error('❌ Error inicializando Supabase:', e);
        }
        return false;
    }
}

// ========================================
// OPERACIONES CRUD
// ========================================

async function procesarFormularioCarga(event) {
    event.preventDefault();
    
    if (!appState.isAuthenticated()) {
        notify.warning(MENSAJES.ERROR.LOGIN_REQUERIDO);
        return;
    }

    actualizarStatusPill('guardando');

    return errorHandler.safely(async () => {
        const pdfInput = document.getElementById('inputPDF');
        const pdfFile = pdfInput.files[0];

        // Validar PDF si existe
        if (pdfFile) {
            const pdfValidation = validarPDF(pdfFile);
            if (!pdfValidation.valid) {
                notify.error(pdfValidation.error);
                actualizarStatusPill('listo');
                return;
            }
        }

        const rawPayload = {
            sigla: document.getElementById('inputSigla').value,
            numero: document.getElementById('inputNumero').value,
            anio: document.getElementById('inputAnio').value,
            expediente: document.getElementById('inputExpediente').value,
            tema: document.getElementById('inputTema').value,
            encargado: document.getElementById('inputEncargado').value,
            observacion: document.getElementById('inputObservacion').value,
        };

        // Validar datos
        const validation = validarResolucion(rawPayload);
        if (!validation.valid) {
            notify.error(`Errores de validación:\n${validation.errores.join('\n')}`);
            actualizarStatusPill('listo');
            return;
        }

        // Sanitizar datos
        const payload = sanitizeData({
            ...rawPayload,
            anio: parseInt(rawPayload.anio),
            fecha_guardado: new Date().toISOString(),
            tiene_pdf: !!pdfFile
        });

        const client = appState.getSupabaseClient();
        const { data, error } = await client
            .from('resoluciones')
            .insert([payload])
            .select()
            .single();

        if (error) throw error;

        const nuevoId = data.id;

        if (pdfFile) {
            const arrayBuffer = await pdfFile.arrayBuffer();
            const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
            
            const resStorage = await subirPDFStorage(nuevoId, blob, payload.sigla, payload.numero, payload.anio);
            if (!resStorage.success) {
                throw new Error(`Error subiendo PDF: ${resStorage.error}`);
            }
            
            await guardarPDFLocal(nuevoId, arrayBuffer);
        }

        actualizarStatusPill('guardado');
        document.getElementById('formCargar').reset();
        cerrarPrevisualizacionPDF();
        notify.success(MENSAJES.EXITO.GUARDADO);
        
        setTimeout(() => cambiarVista('buscar'), 1500);
    }, 'Guardar resolución', MENSAJES.ERROR.GUARDAR_FALLIDO);
}

async function buscarResoluciones() {
    const tbody = document.getElementById('tablaBody');
    tbody.innerHTML = '<tr><td colspan="8" class="loading-spinner">Cargando...</td></tr>';

    return errorHandler.safely(async () => {
        const client = appState.getSupabaseClient();
        let query = client
            .from('resoluciones')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false });

        // Aplicar filtros
        query = aplicarFiltros(query);

        // Paginación
        const desde = (appState.paginaActual - 1) * appState.registrosPorPagina;
        const hasta = desde + appState.registrosPorPagina - 1;
        query = query.range(desde, hasta);

        const { data, error, count } = await query;

        if (error) throw error;

        appState.setTotalRegistros(count || 0);

        const registrosConEstado = await Promise.all(data.map(async (reg) => {
            const pdfDisponible = await verificarPDFLocal(reg.id);
            return { ...reg, pdfDisponible };
        }));

        mostrarResultados(registrosConEstado);
        actualizarPaginacion();
    }, 'Búsqueda', MENSAJES.ERROR.CARGA_DATOS);
}

function aplicarFiltros(query) {
    const filterSigla = document.getElementById('filterSigla').value.trim();
    const filterNumero = document.getElementById('filterNumero').value.trim();
    const filterExpediente = document.getElementById('filterExpediente').value.trim();
    const filterAnio = document.getElementById('filterAnio').value;
    const filterEncargado = document.getElementById('filterEncargado').value;
    const filterFechaDesde = document.getElementById('filterFechaDesde').value;
    const filterFechaHasta = document.getElementById('filterFechaHasta').value;
    const searchRapida = document.getElementById('searchRapida').value.trim();
    const filterEstadoPDF = document.getElementById('filterEstadoPDF').value;

    if (filterSigla) query = query.ilike('sigla', `%${filterSigla}%`);
    if (filterNumero) query = query.ilike('numero', `%${filterNumero}%`);
    if (filterExpediente) query = query.ilike('expediente', `%${filterExpediente}%`);
    if (filterAnio) query = query.eq('anio', filterAnio);
    if (filterEncargado) query = query.eq('encargado', filterEncargado);
    if (filterFechaDesde) query = query.gte('fecha_guardado', filterFechaDesde);
    if (filterFechaHasta) query = query.lte('fecha_guardado', filterFechaHasta);
    
    if (filterEstadoPDF === 'sin_pdf') query = query.eq('tiene_pdf', false);
    if (filterEstadoPDF === 'con_pdf') query = query.eq('tiene_pdf', true);

    if (searchRapida) {
        const orClause = `sigla.ilike.%${searchRapida}%,numero.ilike.%${searchRapida}%,expediente.ilike.%${searchRapida}%,tema.ilike.%${searchRapida}%,observacion.ilike.%${searchRapida}%`;
        query = query.or(orClause);
    }

    return query;
}

function mostrarResultados(resultados) {
    const tbody = document.getElementById('tablaBody');
    const resultCount = document.getElementById('resultCount');
    
    resultCount.textContent = `${resultados.length} registro${resultados.length !== 1 ? 's' : ''}`;

    if (resultados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-message">No hay registros para mostrar</td></tr>';
        return;
    }

    tbody.innerHTML = resultados.map(res => {
        const fecha = new Date(res.fecha_guardado || res.created_at).toLocaleDateString();
        
        let pdfStatusIcon = '';
        let btnVerPDF = '';
        
        if (res.tiene_pdf) {
            if (res.pdfDisponible) {
                pdfStatusIcon = '<span title="PDF en caché local" style="color:green">✓ Caché Local</span>';
            } else {
                pdfStatusIcon = '<span title="PDF disponible en la nube" style="color:#4a90e2">☁ Disponible</span>';
            }
            btnVerPDF = `<button class="btn-action" onclick="window.verPDF('${res.id}')">Ver PDF</button>`;
        } else {
            pdfStatusIcon = '<span style="color:grey">Sin PDF</span>';
        }

        const disabledAttr = !appState.isAuthenticated() ? 'disabled title="Requiere inicio de sesión"' : '';

        // Escapar HTML para prevenir XSS
        const siglaEsc = escapeHTML(res.sigla);
        const numeroEsc = escapeHTML(res.numero);
        const anioEsc = escapeHTML(res.anio);
        const expedienteEsc = escapeHTML(res.expediente);
        const temaEsc = escapeHTML(res.tema);
        const encargadoEsc = escapeHTML(res.encargado);
        const observacionEsc = escapeHTML(res.observacion) || '-';

        return `
        <tr>
            <td>
                <strong>${siglaEsc}-${numeroEsc}/${anioEsc}</strong>
                <div style="font-size:0.8em; margin-top:2px;">${pdfStatusIcon}</div>
            </td>
            <td>${expedienteEsc}</td>
            <td>${temaEsc}</td>
            <td>${encargadoEsc}</td>
            <td>${fecha}</td>
            <td>${observacionEsc}</td>
            <td>
                <div class="action-buttons">
                    ${btnVerPDF}
                    <button class="btn-action" onclick="window.editarResolucion('${res.id}')" ${disabledAttr}>Editar</button>
                    <button class="btn-action" onclick="window.eliminarResolucionUI('${res.id}')" ${disabledAttr}>Eliminar</button>
                </div>
            </td>
        </tr>
    `}).join('');
}

async function editarResolucion(id) {
    if (!appState.isAuthenticated()) {
        notify.warning(MENSAJES.ERROR.LOGIN_REQUERIDO);
        return;
    }

    return errorHandler.safely(async () => {
        const client = appState.getSupabaseClient();
        const { data, error } = await client
            .from('resoluciones')
            .select('*')
            .eq('id', id)
            .single();

        if (error) throw error;

        document.getElementById('editId').value = data.id;
        document.getElementById('editSigla').value = data.sigla;
        document.getElementById('editNumero').value = data.numero;
        document.getElementById('editAnio').value = data.anio;
        document.getElementById('editExpediente').value = data.expediente;
        document.getElementById('editTema').value = data.tema;
        document.getElementById('editEncargado').value = data.encargado;
        document.getElementById('editObservacion').value = data.observacion || '';

        const pdfStatus = document.getElementById('editPDFStatus');
        if (data.tiene_pdf) {
            pdfStatus.textContent = '✓ Este registro ya tiene un PDF. Puedes reemplazarlo subiendo uno nuevo.';
            pdfStatus.style.color = '#4a90e2';
        } else {
            pdfStatus.textContent = 'Sin PDF. Puedes agregar uno.';
            pdfStatus.style.color = '#666';
        }

        document.getElementById('modalEditar').showModal();
    }, 'Cargar registro para edición', 'Error al cargar el registro');
}

async function procesarEdicion(event) {
    event.preventDefault();

    if (!appState.isAuthenticated()) {
        notify.warning(MENSAJES.ERROR.LOGIN_REQUERIDO);
        return;
    }

    actualizarStatusPill('guardando', 'Guardando cambios...');

    return errorHandler.safely(async () => {
        const id = document.getElementById('editId').value;
        const pdfInput = document.getElementById('editPDF');
        const pdfFile = pdfInput.files[0];
        const client = appState.getSupabaseClient();

        // Validar PDF si se está subiendo uno nuevo
        if (pdfFile) {
            const pdfValidation = validarPDF(pdfFile);
            if (!pdfValidation.valido) {
                notify.error(pdfValidation.errores.join(', '));
                actualizarStatusPill('error');
                return;
            }
        }

        const { data: datosAnteriores, error: errorGet } = await client
            .from('resoluciones')
            .select('sigla, numero, anio, tiene_pdf')
            .eq('id', id)
            .single();

        if (errorGet) throw errorGet;

        const rawPayload = {
            sigla: document.getElementById('editSigla').value.trim(),
            numero: document.getElementById('editNumero').value.trim(),
            anio: parseInt(document.getElementById('editAnio').value),
            expediente: document.getElementById('editExpediente').value.trim(),
            tema: document.getElementById('editTema').value.trim(),
            encargado: document.getElementById('editEncargado').value,
            observacion: document.getElementById('editObservacion').value.trim(),
            tiene_pdf: pdfFile ? true : datosAnteriores.tiene_pdf
        };

        // Validar datos
        const validation = validarResolucion(rawPayload);
        if (!validation.valido) {
            notify.error(validation.errores.join(', '));
            actualizarStatusPill('error');
            return;
        }

        // Sanitizar datos
        const payload = sanitizeData(rawPayload);

        const { error } = await client
            .from('resoluciones')
            .update(payload)
            .eq('id', id);

        if (error) throw error;

        if (pdfFile) {
            const arrayBuffer = await pdfFile.arrayBuffer();
            const blob = new Blob([arrayBuffer], { type: 'application/pdf' });

            if (datosAnteriores.tiene_pdf) {
                await eliminarPDFStorage(id, datosAnteriores.sigla, datosAnteriores.numero, datosAnteriores.anio);
            }

            const resStorage = await subirPDFStorage(id, blob, payload.sigla, payload.numero, payload.anio);
            if (!resStorage.success) {
                throw new Error(`Error subiendo PDF: ${resStorage.error}`);
            }

            await eliminarPDFLocal(id);
            await guardarPDFLocal(id, arrayBuffer);

            await client
                .from('resoluciones')
                .update({ tiene_pdf: true })
                .eq('id', id);
        }

        document.getElementById('modalEditar').close();
        document.getElementById('formEditar').reset();
        buscarResoluciones();
        actualizarStatusPill('guardado');
        notify.success(MENSAJES.EXITO.ACTUALIZADO);
    }, 'Editar resolución', 'Error al guardar cambios');
}

async function borrarTodo() {
    if (!appState.isAuthenticated()) {
        notify.warning(MENSAJES.ERROR.LOGIN_REQUERIDO);
        return;
    }

    const confirmacion = prompt(
        '⚠️ ADVERTENCIA: Esto eliminará TODOS los registros y PDFs.\n\n' +
        'Escribe "BORRAR TODO" para confirmar:'
    );

    if (confirmacion !== MENSAJES.CONFIRMACION.ELIMINAR_TODO) {
        notify.info('Operación cancelada');
        return;
    }

    actualizarStatusPill('guardando', 'Eliminando todo...');

    return errorHandler.safely(async () => {
        const client = appState.getSupabaseClient();
        
        const { data: registros, error: errorGet } = await client
            .from('resoluciones')
            .select('id, sigla, numero, anio, tiene_pdf');

        if (errorGet) throw errorGet;

        for (const registro of registros) {
            if (registro.tiene_pdf) {
                await eliminarPDFStorage(registro.id, registro.sigla, registro.numero, registro.anio);
                await eliminarPDFLocal(registro.id);
            }
        }

        const { error: errorDelete } = await client
            .from('resoluciones')
            .delete()
            .neq('id', 0);

        if (errorDelete) throw errorDelete;

        buscarResoluciones();
        actualizarStatusPill('guardado');
        notify.success('Todos los registros han sido eliminados');
    }, 'Borrar todo', 'Error al eliminar todos los registros');
}

// ========================================
// UTILIDADES UI
// ========================================

function limpiarFormulario() {
    document.getElementById('formCargar').reset();
    cerrarPrevisualizacionPDF();
}

function limpiarFiltros() {
    document.querySelectorAll('.filters input, .filters select').forEach(i => i.value = '');
    document.getElementById('btnFilterSinPDF').classList.remove('active');
    document.getElementById('btnFilterConPDF').classList.remove('active');
    appState.resetPaginacion();
    buscarResoluciones();
}

function togglePdfFilter(estado) {
    const input = document.getElementById('filterEstadoPDF');
    const btnSin = document.getElementById('btnFilterSinPDF');
    const btnCon = document.getElementById('btnFilterConPDF');

    if (input.value === estado) {
        input.value = '';
        btnSin.classList.remove('active');
        btnCon.classList.remove('active');
    } else {
        input.value = estado;
        if (estado === 'sin_pdf') {
            btnSin.classList.add('active');
            btnCon.classList.remove('active');
        } else {
            btnSin.classList.remove('active');
            btnCon.classList.add('active');
        }
    }
    buscarResoluciones();
}

function mostrarPrevisualizacionPDF(event) {
    const file = event.target.files[0];
    const previewContainer = document.getElementById('previewContainer');
    const iframe = document.getElementById('pdfPreviewFrame');
    const fileInfo = document.getElementById('pdfFileInfo');

    if (file && file.type === 'application/pdf') {
        const fileURL = URL.createObjectURL(file);
        iframe.src = fileURL;
        previewContainer.style.display = 'flex';
        
        // Mostrar información del archivo
        const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
        fileInfo.textContent = `📄 ${file.name} (${sizeMB} MB)`;
        fileInfo.style.color = file.size > 10 * 1024 * 1024 ? '#e74c3c' : '#27ae60';
    } else {
        cerrarPrevisualizacionPDF();
        fileInfo.textContent = '';
    }
}

function cerrarPrevisualizacionPDF() {
    const previewContainer = document.getElementById('previewContainer');
    const iframe = document.getElementById('pdfPreviewFrame');
    previewContainer.style.display = 'none';
    if (iframe.src) {
        const url = iframe.src;
        iframe.src = '';
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
}

function actualizarPaginacion() {
    const totalPaginas = Math.ceil(appState.totalRegistros / appState.registrosPorPagina);
    
    const desde = appState.totalRegistros === 0 ? 0 : (appState.paginaActual - 1) * appState.registrosPorPagina + 1;
    const hasta = Math.min(appState.paginaActual * appState.registrosPorPagina, appState.totalRegistros);
    document.getElementById('paginationInfo').textContent = 
        `Mostrando ${desde}-${hasta} de ${appState.totalRegistros} registros (Página ${appState.paginaActual} de ${totalPaginas || 1})`;
    
    document.getElementById('btnPaginaPrimera').disabled = appState.paginaActual === 1;
    document.getElementById('btnPaginaAnterior').disabled = appState.paginaActual === 1;
    document.getElementById('btnPaginaSiguiente').disabled = appState.paginaActual >= totalPaginas;
    document.getElementById('btnPaginaUltima').disabled = appState.paginaActual >= totalPaginas;
    
    generarNumerosPagina(totalPaginas);
}

function generarNumerosPagina(totalPaginas) {
    const container = document.getElementById('pageNumbers');
    container.innerHTML = '';
    
    if (totalPaginas <= 1) return;
    
    let inicio = Math.max(1, appState.paginaActual - 2);
    let fin = Math.min(totalPaginas, inicio + 4);
    
    if (fin - inicio < 4) {
        inicio = Math.max(1, fin - 4);
    }
    
    for (let i = inicio; i <= fin; i++) {
        const btn = document.createElement('button');
        btn.className = 'btn-page-number';
        btn.textContent = i;
        if (i === appState.paginaActual) btn.classList.add('active');
        btn.onclick = () => irAPagina(i);
        container.appendChild(btn);
    }
}

function irAPagina(pagina) {
    appState.setPaginaActual(pagina);
    buscarResoluciones();
}

function cambiarTamanoPagina() {
    appState.setRegistrosPorPagina(parseInt(document.getElementById('selectPageSize').value));
    appState.resetPaginacion();
    buscarResoluciones();
}

function cambiarVista(vista) {
    if (vista === 'cargar' && !appState.isAuthenticated()) {
        notify.warning(MENSAJES.ERROR.LOGIN_REQUERIDO);
        document.getElementById('modalLogin').showModal();
        return;
    }

    document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    
    document.getElementById(`vista${vista.charAt(0).toUpperCase() + vista.slice(1)}`).classList.add('active');
    const btnVista = document.querySelector(`[data-view="${vista}"]`);
    if (btnVista) btnVista.classList.add('active');

    if (vista === 'buscar') {
        buscarResoluciones();
    }
}

function debounce(func, wait) {
    let timeout;
    return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

async function verPDF(id) {
    actualizarStatusPill('guardando', 'Descargando PDF...');
    
    return errorHandler.safely(async () => {
        const pdfData = await obtenerPDF(id);
        
        if (!pdfData) {
            notify.error(MENSAJES.ERROR.PDF_NO_DISPONIBLE);
            return;
        }
        
        const blob = new Blob([pdfData], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        actualizarStatusPill('listo');
    }, 'Ver PDF', 'Error al abrir PDF');
}

async function eliminarResolucionUI(id) {
    if (!appState.isAuthenticated()) {
        notify.warning(MENSAJES.ERROR.LOGIN_REQUERIDO);
        return;
    }
    
    appState.setIdPendienteEliminar(id);
    document.getElementById('modalConfirmarEliminar').showModal();
}

async function ejecutarEliminacion() {
    const id = appState.idPendienteEliminar;
    if (!id) return;

    document.getElementById('modalConfirmarEliminar').close();

    actualizarStatusPill('guardando', 'Eliminando...');

    return errorHandler.safely(async () => {
        const client = appState.getSupabaseClient();
        
        const { data: registro, error: errorGet } = await client
            .from('resoluciones')
            .select('sigla, numero, anio, tiene_pdf')
            .eq('id', id)
            .single();
        
        if (errorGet) throw errorGet;
        
        if (registro.tiene_pdf) {
            await eliminarPDFStorage(id, registro.sigla, registro.numero, registro.anio);
        }
        
        const { error } = await client.from('resoluciones').delete().eq('id', id);
        if (error) throw error;

        await eliminarPDFLocal(id);

        buscarResoluciones();
        actualizarStatusPill('guardado');
        notify.success(MENSAJES.EXITO.ELIMINADO);
        appState.clearIdPendienteEliminar();
    }, 'Eliminar resolución', MENSAJES.ERROR.ELIMINAR_FALLIDO);
}

// ========================================
// UTILIDADES UI (Se moverán a ui.js)
// ========================================

function actualizarStatusPill(estado, mensaje = '') {
    const pill = document.getElementById('statusPill');
    pill.className = 'status-pill';
    pill.style.display = 'inline-block';
    
    switch (estado) {
        case 'listo': 
            pill.textContent = 'Listo'; 
            setTimeout(() => { pill.style.display = 'none'; }, 2000);
            break;
        case 'guardando': 
            pill.textContent = mensaje || 'Guardando...'; 
            pill.classList.add('guardando'); 
            break;
        case 'guardado': 
            pill.textContent = 'Listo'; 
            pill.style.backgroundColor = '#27ae60';
            break;
        case 'error': 
            pill.textContent = mensaje || 'Error'; 
            pill.classList.add('error'); 
            break;
    }

    if (estado === 'guardado' || estado === 'error') {
        setTimeout(() => { 
            pill.className = 'status-pill'; 
            pill.textContent = 'Listo';
            pill.style.display = 'none';
        }, 3000);
    }
}

function cambiarVista(vista) {
    if (vista === 'cargar' && !appState.isAuthenticated()) {
        notify.warning(MENSAJES.ERROR.LOGIN_REQUERIDO);
        document.getElementById('modalLogin').showModal();
        return;
    }

    document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    
    document.getElementById(`vista${vista.charAt(0).toUpperCase() + vista.slice(1)}`).classList.add('active');
    const btnVista = document.querySelector(`[data-view="${vista}"]`);
    if (btnVista) btnVista.classList.add('active');

    if (vista === 'buscar') {
        buscarResoluciones();
    }
}

function debounce(func, wait) {
    let timeout;
    return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

// ========================================
// INICIALIZACIÓN DE LA APP
// ========================================

document.addEventListener('DOMContentLoaded', async () => {
    try {
        if (!initSupabase()) {
            notify.error(MENSAJES.ERROR.SUPABASE_INIT);
            return;
        }

        await initDB();
        await initAuth();

        document.getElementById('inputAnio').value = new Date().getFullYear();

        // Event listeners básicos (el resto se moverá a ui.js)
        setupEventListeners();

        updateAuthUI();

    } catch (e) {
        errorHandler.handle(e, MENSAJES.ERROR.SUPABASE_INIT, 'Inicialización');
    }
});

function setupEventListeners() {
    // Auth
    document.getElementById('btnLogin').addEventListener('click', () => {
        document.getElementById('modalLogin').showModal();
    });

    document.getElementById('btnCerrarLogin').addEventListener('click', () => {
        document.getElementById('modalLogin').close();
    });

    document.getElementById('formLogin').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;
        await login(email, password);
    });

    document.getElementById('btnLogout').addEventListener('click', logout);

    // Navegación
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => cambiarVista(btn.dataset.view));
    });

    // Formulario cargar
    document.getElementById('formCargar').addEventListener('submit', procesarFormularioCarga);
    document.getElementById('btnLimpiar').addEventListener('click', limpiarFormulario);
    
    // Preview PDF
    document.getElementById('inputPDF').addEventListener('change', mostrarPrevisualizacionPDF);
    document.getElementById('btnCerrarPreview').addEventListener('click', cerrarPrevisualizacionPDF);

    // Búsqueda
    document.getElementById('btnBuscar').addEventListener('click', buscarResoluciones);
    document.getElementById('btnLimpiarFiltros').addEventListener('click', limpiarFiltros);
    
    // Filtros PDF
    document.getElementById('btnFilterSinPDF').addEventListener('click', () => togglePdfFilter('sin_pdf'));
    document.getElementById('btnFilterConPDF').addEventListener('click', () => togglePdfFilter('con_pdf'));

    document.getElementById('searchRapida').addEventListener('input', debounce(() => {
        appState.resetPaginacion();
        buscarResoluciones();
    }, 500));
    
    // Paginación
    document.getElementById('btnPaginaPrimera').addEventListener('click', () => irAPagina(1));
    document.getElementById('btnPaginaAnterior').addEventListener('click', () => irAPagina(Math.max(1, appState.paginaActual - 1)));
    document.getElementById('btnPaginaSiguiente').addEventListener('click', () => {
        const totalPaginas = Math.ceil(appState.totalRegistros / appState.registrosPorPagina);
        irAPagina(Math.min(totalPaginas, appState.paginaActual + 1));
    });
    document.getElementById('btnPaginaUltima').addEventListener('click', () => {
        const totalPaginas = Math.ceil(appState.totalRegistros / appState.registrosPorPagina);
        irAPagina(totalPaginas);
    });
    document.getElementById('selectPageSize').addEventListener('change', cambiarTamanoPagina);
    
    // Modal de Edición
    document.getElementById('formEditar').addEventListener('submit', procesarEdicion);
    document.getElementById('btnCerrarModal').addEventListener('click', () => {
        document.getElementById('modalEditar').close();
    });
    document.getElementById('btnCancelarEditar').addEventListener('click', () => {
        document.getElementById('modalEditar').close();
    });

    // Modal confirmar eliminar (con throttle para prevenir clicks múltiples)
    const confirmarEliminarThrottled = throttle(ejecutarEliminacion, 2000);
    document.getElementById('btnConfirmarEliminar').addEventListener('click', confirmarEliminarThrottled);
    document.getElementById('btnCancelarEliminar').addEventListener('click', () => {
        document.getElementById('modalConfirmarEliminar').close();
        appState.clearIdPendienteEliminar();
    });
    document.getElementById('btnCerrarConfirmar').addEventListener('click', () => {
        document.getElementById('modalConfirmarEliminar').close();
        appState.clearIdPendienteEliminar();
    });
    
    // Borrar todo (con throttle para prevenir ejecución accidental múltiple)
    const borrarTodoThrottled = throttle(borrarTodo, 3000);
    document.getElementById('btnBorrarTodo').addEventListener('click', borrarTodoThrottled);
}

// Exportar funciones globales necesarias
window.verPDF = verPDF;
window.eliminarResolucionUI = eliminarResolucionUI;
window.editarResolucion = editarResolucion;
