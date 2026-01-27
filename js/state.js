// ========================================
// GESTIÓN DE ESTADO CENTRALIZADO
// ========================================

class AppState {
    constructor() {
        this.session = null;
        this.paginaActual = 1;
        this.registrosPorPagina = 10;
        this.totalRegistros = 0;
        this.idPendienteEliminar = null;
        this.db = null;
        this.supabaseClient = null;
    }

    // Session
    setSession(session) {
        this.session = session;
    }

    getSession() {
        return this.session;
    }

    isAuthenticated() {
        return this.session !== null;
    }

    // Paginación
    setPaginaActual(pagina) {
        this.paginaActual = pagina;
    }

    setRegistrosPorPagina(cantidad) {
        this.registrosPorPagina = cantidad;
    }

    setTotalRegistros(total) {
        this.totalRegistros = total;
    }

    resetPaginacion() {
        this.paginaActual = 1;
    }

    // Eliminación pendiente
    setIdPendienteEliminar(id) {
        this.idPendienteEliminar = id;
    }

    clearIdPendienteEliminar() {
        this.idPendienteEliminar = null;
    }

    // Database
    setDB(db) {
        this.db = db;
    }

    getDB() {
        return this.db;
    }

    // Supabase
    setSupabaseClient(client) {
        this.supabaseClient = client;
    }

    getSupabaseClient() {
        return this.supabaseClient;
    }
}

// Singleton instance
export const appState = new AppState();
