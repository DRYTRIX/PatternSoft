//! Optional local HTTP API server — a real, minimal PLM/ERP-style REST surface
//! for reading pattern data, plus the start/stop/status lifecycle. Off by
//! default: nothing binds a port until the frontend explicitly calls
//! `ps_api_server_start`. Bound to 127.0.0.1 only (never a routable interface)
//! and gated by a bearer token generated fresh on each start and handed back to
//! the caller once — nothing persists it to disk here.
//!
//! Routes read the same SQLite `patterns` table the `ps_repo_*` Tauri commands
//! in `lib.rs` use (via `crate::open_repo_db`), so there's one source of truth
//! for "how do I read a pattern," not a second copy for the HTTP path.
//!
//! Deliberately out of scope here: triggering a new export (SVG/DXF/PDF
//! rendering) or writing pattern data over the API. Export rendering lives in
//! the frontend (TypeScript); calling into it from a Rust HTTP handler would
//! need a request/response bridge over Tauri's event system that doesn't exist
//! yet — a real follow-on, not something to fake with a stub endpoint. Writes
//! are left out for this first pass so the API can't corrupt local data from
//! an untrusted or buggy integration; add them deliberately, not by default.

use std::net::SocketAddr;

use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use rand::Rng;
use rusqlite::OptionalExtension;
use serde_json::Value;
use tokio::sync::Mutex;

struct RunningServer {
    port: u16,
    token: String,
    shutdown: tokio::sync::oneshot::Sender<()>,
}

#[derive(Default)]
pub struct ApiServerState {
    inner: Mutex<Option<RunningServer>>,
}

#[derive(serde::Serialize)]
pub struct ApiServerStatus {
    pub running: bool,
    pub port: Option<u16>,
    /// Only present in the response to the call that started the server (or the
    /// current status check while it's running) — never written to disk here.
    pub token: Option<String>,
}

/// The API's routes. Path parameters use axum 0.8's `{id}` syntax: the old `:id` form
/// panics when the router is built.
fn routes() -> Router<AppState> {
    Router::new()
        .route("/health", get(health_handler))
        .route("/patterns", get(list_patterns_handler))
        .route("/patterns/{id}", get(get_pattern_handler))
}

fn generate_token() -> String {
    let mut bytes = [0u8; 24];
    rand::rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

#[derive(Clone)]
struct AppState {
    token: String,
    app: tauri::AppHandle,
}

fn is_authorized(state: &AppState, headers: &HeaderMap) -> bool {
    let expected = format!("Bearer {}", state.token);
    headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .map(|v| v == expected)
        .unwrap_or(false)
}

async fn health_handler(State(state): State<AppState>, headers: HeaderMap) -> (StatusCode, &'static str) {
    if is_authorized(&state, &headers) {
        (StatusCode::OK, "ok")
    } else {
        (StatusCode::UNAUTHORIZED, "unauthorized")
    }
}

/// GET /patterns — id/name/type/updatedAt only, not full piece geometry, so
/// listing stays light even with many patterns.
async fn list_patterns_handler(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if !is_authorized(&state, &headers) {
        return (StatusCode::UNAUTHORIZED, "unauthorized").into_response();
    }
    let conn = match crate::open_repo_db(&state.app) {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e).into_response(),
    };
    let mut stmt = match conn.prepare("SELECT json FROM patterns ORDER BY updatedAt DESC") {
        Ok(s) => s,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };
    let rows = match stmt.query_map([], |row| row.get::<_, String>(0)) {
        Ok(r) => r,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };
    let mut summaries: Vec<Value> = Vec::new();
    for row in rows {
        let Ok(json_str) = row else { continue };
        let Ok(v) = serde_json::from_str::<Value>(&json_str) else { continue };
        summaries.push(serde_json::json!({
            "id": v.get("id"),
            "name": v.get("name"),
            "type": v.get("type"),
            "updatedAt": v.get("updatedAt"),
        }));
    }
    Json(summaries).into_response()
}

/// GET /patterns/{id} — the full stored record, forwarded as-is (already JSON
/// text in the DB) rather than parsed and re-serialized.
async fn get_pattern_handler(State(state): State<AppState>, headers: HeaderMap, Path(id): Path<String>) -> Response {
    if !is_authorized(&state, &headers) {
        return (StatusCode::UNAUTHORIZED, "unauthorized").into_response();
    }
    let conn = match crate::open_repo_db(&state.app) {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e).into_response(),
    };
    let result = conn
        .query_row("SELECT json FROM patterns WHERE id = ?1", [&id], |row| row.get::<_, String>(0))
        .optional();
    match result {
        Ok(Some(json_str)) => {
            (StatusCode::OK, [(axum::http::header::CONTENT_TYPE, "application/json")], json_str).into_response()
        }
        Ok(None) => (StatusCode::NOT_FOUND, "not found").into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[tauri::command]
pub async fn ps_api_server_start(
    app: tauri::AppHandle,
    state: tauri::State<'_, ApiServerState>,
) -> Result<ApiServerStatus, String> {
    let mut guard = state.inner.lock().await;
    if let Some(running) = guard.as_ref() {
        return Ok(ApiServerStatus {
            running: true,
            port: Some(running.port),
            token: Some(running.token.clone()),
        });
    }

    let token = generate_token();
    let app_state = AppState { token: token.clone(), app };
    let router = routes().with_state(app_state);

    let listener = tokio::net::TcpListener::bind(SocketAddr::from(([127, 0, 0, 1], 0)))
        .await
        .map_err(|e| format!("Failed to bind local API server: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read bound port: {e}"))?
        .port();

    let (shutdown_tx, shutdown_rx) = tokio::sync::oneshot::channel::<()>();
    tauri::async_runtime::spawn(async move {
        let _ = axum::serve(listener, router)
            .with_graceful_shutdown(async {
                let _ = shutdown_rx.await;
            })
            .await;
    });

    *guard = Some(RunningServer { port, token: token.clone(), shutdown: shutdown_tx });
    Ok(ApiServerStatus { running: true, port: Some(port), token: Some(token) })
}

#[tauri::command]
pub async fn ps_api_server_stop(state: tauri::State<'_, ApiServerState>) -> Result<(), String> {
    let mut guard = state.inner.lock().await;
    if let Some(running) = guard.take() {
        let _ = running.shutdown.send(());
    }
    Ok(())
}

#[tauri::command]
pub async fn ps_api_server_status(
    state: tauri::State<'_, ApiServerState>,
) -> Result<ApiServerStatus, String> {
    let guard = state.inner.lock().await;
    Ok(match guard.as_ref() {
        Some(running) => ApiServerStatus {
            running: true,
            port: Some(running.port),
            token: Some(running.token.clone()),
        },
        None => ApiServerStatus { running: false, port: None, token: None },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn routes_build_without_panicking() {
        let _ = routes();
    }

    #[test]
    fn tokens_are_random_and_url_safe() {
        let (a, b) = (generate_token(), generate_token());
        assert_ne!(a, b);
        assert_eq!(a.len(), 32);
        assert!(a.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'));
    }
}
