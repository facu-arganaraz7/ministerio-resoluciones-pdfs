// ========================================
// MÓDULO DE AUTENTICACIÓN
// ========================================

import { appState } from './state.js';
import { notify } from './notifications.js';
import { errorHandler } from './errorHandler.js';
import { ENV } from './config.js';

export async function initAuth() {
    return errorHandler.safely(async () => {
        const client = appState.getSupabaseClient();
        if (!client) {
            throw new Error('Supabase no inicializado');
        }

        // Obtener sesión inicial
        const { data } = await client.auth.getSession();
        appState.setSession(data.session);
        updateAuthUI();

        // Escuchar cambios de auth
        client.auth.onAuthStateChange((_event, _session) => {
            appState.setSession(_session);
            updateAuthUI();
        });

        console.log('✅ Sistema de autenticación inicializado');
    }, 'Autenticación', 'Error al inicializar la autenticación');
}

export async function login(email, password) {
    const btnSubmit = document.querySelector('#formLogin button[type="submit"]');
    const originalText = btnSubmit.textContent;
    btnSubmit.textContent = 'Entrando...';
    btnSubmit.disabled = true;

    try {
        const client = appState.getSupabaseClient();
        const { data, error } = await client.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        document.getElementById('modalLogin').close();
        document.getElementById('formLogin').reset();
        notify.success('Sesión iniciada correctamente');
    } catch (error) {
        errorHandler.handle(error, 'Error al iniciar sesión. Verifique sus credenciales.', 'Login');
    } finally {
        btnSubmit.textContent = originalText;
        btnSubmit.disabled = false;
    }
}

export async function logout() {
    return errorHandler.safely(async () => {
        const client = appState.getSupabaseClient();
        const { error } = await client.auth.signOut();
        if (error) throw error;
        notify.info('Sesión cerrada');
    }, 'Logout', 'Error al cerrar sesión');
}

export function updateAuthUI() {
    const session = appState.getSession();
    const authMessage = document.getElementById('authMessage');
    const btnLogin = document.getElementById('btnLogin');
    const btnLogout = document.getElementById('btnLogout');
    const btnGuardar = document.querySelector('#formCargar button[type="submit"]');
    const btnBorrarTodo = document.getElementById('btnBorrarTodo');
    const navBtnCargar = document.querySelector('[data-view="cargar"]');

    if (session) {
        authMessage.textContent = `Hola, ${session.user.email}`;
        btnLogin.style.display = 'none';
        btnLogout.style.display = 'inline-block';
        
        if (btnGuardar) btnGuardar.disabled = false;
        if (btnBorrarTodo) btnBorrarTodo.style.display = 'inline-block';
        if (navBtnCargar) {
            navBtnCargar.style.display = 'block';
            navBtnCargar.disabled = false;
        }
    } else {
        authMessage.textContent = 'Modo Lectura';
        btnLogin.style.display = 'inline-block';
        btnLogout.style.display = 'none';

        if (btnGuardar) btnGuardar.disabled = true;
        if (btnBorrarTodo) btnBorrarTodo.style.display = 'none';
        if (navBtnCargar) {
            navBtnCargar.style.display = 'none';
        }
        
        const vistaCargar = document.getElementById('vistaCargar');
        if (vistaCargar && vistaCargar.classList.contains('active')) {
            cambiarVista('buscar');
        }
    }
}

// Esta función se importará desde ui.js, pero la dejamos aquí por ahora
function cambiarVista(vista) {
    // Implementación temporal
    if (vista === 'buscar') {
        document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
        document.getElementById('vistaBuscar').classList.add('active');
    }
}
