//! Generic `(id, updatedAt, json)` table CRUD, for standalone record types that want
//! the same local-first persistence pattern as the main pattern repository
//! (`ps_repo_*` in lib.rs) without being mixed into that table/list. Each consumer
//! gets its own table in the same SQLite file and a thin set of `#[tauri::command]`
//! wrappers naming that table — see `ps_measurements_*` below for the first consumer.
//!
//! Table names passed here are always Rust string literals controlled by this crate,
//! never user input, so building SQL by interpolating the table name is safe (SQLite
//! has no bind-parameter syntax for identifiers, only values).

use std::fs;

use rusqlite::{Connection, OptionalExtension};
use serde_json::Value;
use tauri::Manager;

fn open_table(app: &tauri::AppHandle, table: &str) -> Result<Connection, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Unable to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    let db_path = dir.join("patternsoft.sqlite3");
    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open database: {e}"))?;
    let sql = format!(
        "CREATE TABLE IF NOT EXISTS {table} (
            id TEXT PRIMARY KEY NOT NULL,
            updatedAt TEXT NOT NULL,
            json TEXT NOT NULL
        );"
    );
    conn.execute_batch(&sql)
        .map_err(|e| format!("Failed to initialize {table} table: {e}"))?;
    Ok(conn)
}

fn kv_list(conn: &Connection, table: &str) -> Result<Vec<String>, String> {
    let sql = format!("SELECT json FROM {table} ORDER BY updatedAt DESC");
    let mut stmt = conn.prepare(&sql).map_err(|e| format!("Failed to query {table}: {e}"))?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| format!("Failed to query {table}: {e}"))?;
    let mut out: Vec<String> = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read row: {e}"))?);
    }
    Ok(out)
}

fn kv_get(conn: &Connection, table: &str, id: &str) -> Result<Option<String>, String> {
    let sql = format!("SELECT json FROM {table} WHERE id = ?1");
    conn.query_row(&sql, [id], |row| row.get::<_, String>(0))
        .optional()
        .map_err(|e| format!("Failed to get from {table}: {e}"))
}

fn kv_put(conn: &Connection, table: &str, id: &str, updated_at: &str, json: &str) -> Result<(), String> {
    let sql = format!(
        "INSERT INTO {table} (id, updatedAt, json) VALUES (?1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET updatedAt = excluded.updatedAt, json = excluded.json"
    );
    conn.execute(&sql, (id, updated_at, json))
        .map_err(|e| format!("Failed to save to {table}: {e}"))?;
    Ok(())
}

fn kv_delete(conn: &Connection, table: &str, id: &str) -> Result<(), String> {
    let sql = format!("DELETE FROM {table} WHERE id = ?1");
    conn.execute(&sql, [id]).map_err(|e| format!("Failed to delete from {table}: {e}"))?;
    Ok(())
}

fn json_id_and_updated_at(record_json: &str) -> Result<(String, String), String> {
    let v: Value = serde_json::from_str(record_json).map_err(|e| format!("Invalid JSON: {e}"))?;
    let id = v
        .get("id")
        .and_then(|x| x.as_str())
        .ok_or_else(|| "JSON missing id".to_string())?
        .to_string();
    let updated_at = v.get("updatedAt").and_then(|x| x.as_str()).unwrap_or("").to_string();
    if updated_at.is_empty() {
        return Err("JSON missing updatedAt".to_string());
    }
    Ok((id, updated_at))
}

const MEASUREMENT_SETS_TABLE: &str = "measurement_sets";

#[tauri::command]
pub fn ps_measurements_list(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let conn = open_table(&app, MEASUREMENT_SETS_TABLE)?;
    kv_list(&conn, MEASUREMENT_SETS_TABLE)
}

#[tauri::command]
pub fn ps_measurements_get(app: tauri::AppHandle, id: String) -> Result<Option<String>, String> {
    let conn = open_table(&app, MEASUREMENT_SETS_TABLE)?;
    kv_get(&conn, MEASUREMENT_SETS_TABLE, &id)
}

#[tauri::command]
#[allow(non_snake_case)]
pub fn ps_measurements_put(app: tauri::AppHandle, recordJson: String) -> Result<(), String> {
    let (id, updated_at) = json_id_and_updated_at(&recordJson)?;
    let conn = open_table(&app, MEASUREMENT_SETS_TABLE)?;
    kv_put(&conn, MEASUREMENT_SETS_TABLE, &id, &updated_at, &recordJson)
}

#[tauri::command]
pub fn ps_measurements_delete(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let conn = open_table(&app, MEASUREMENT_SETS_TABLE)?;
    kv_delete(&conn, MEASUREMENT_SETS_TABLE, &id)
}

const BLOCKS_TABLE: &str = "blocks";

#[tauri::command]
pub fn ps_blocks_list(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let conn = open_table(&app, BLOCKS_TABLE)?;
    kv_list(&conn, BLOCKS_TABLE)
}

#[tauri::command]
pub fn ps_blocks_get(app: tauri::AppHandle, id: String) -> Result<Option<String>, String> {
    let conn = open_table(&app, BLOCKS_TABLE)?;
    kv_get(&conn, BLOCKS_TABLE, &id)
}

#[tauri::command]
#[allow(non_snake_case)]
pub fn ps_blocks_put(app: tauri::AppHandle, recordJson: String) -> Result<(), String> {
    let (id, updated_at) = json_id_and_updated_at(&recordJson)?;
    let conn = open_table(&app, BLOCKS_TABLE)?;
    kv_put(&conn, BLOCKS_TABLE, &id, &updated_at, &recordJson)
}

#[tauri::command]
pub fn ps_blocks_delete(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let conn = open_table(&app, BLOCKS_TABLE)?;
    kv_delete(&conn, BLOCKS_TABLE, &id)
}

const VERSIONS_TABLE: &str = "pattern_versions";

#[tauri::command]
pub fn ps_versions_list(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let conn = open_table(&app, VERSIONS_TABLE)?;
    kv_list(&conn, VERSIONS_TABLE)
}

#[tauri::command]
pub fn ps_versions_get(app: tauri::AppHandle, id: String) -> Result<Option<String>, String> {
    let conn = open_table(&app, VERSIONS_TABLE)?;
    kv_get(&conn, VERSIONS_TABLE, &id)
}

#[tauri::command]
#[allow(non_snake_case)]
pub fn ps_versions_put(app: tauri::AppHandle, recordJson: String) -> Result<(), String> {
    let (id, updated_at) = json_id_and_updated_at(&recordJson)?;
    let conn = open_table(&app, VERSIONS_TABLE)?;
    kv_put(&conn, VERSIONS_TABLE, &id, &updated_at, &recordJson)
}

#[tauri::command]
pub fn ps_versions_delete(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let conn = open_table(&app, VERSIONS_TABLE)?;
    kv_delete(&conn, VERSIONS_TABLE, &id)
}

const EXPORT_PRESETS_TABLE: &str = "export_presets";

#[tauri::command]
pub fn ps_export_presets_list(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let conn = open_table(&app, EXPORT_PRESETS_TABLE)?;
    kv_list(&conn, EXPORT_PRESETS_TABLE)
}

#[tauri::command]
pub fn ps_export_presets_get(app: tauri::AppHandle, id: String) -> Result<Option<String>, String> {
    let conn = open_table(&app, EXPORT_PRESETS_TABLE)?;
    kv_get(&conn, EXPORT_PRESETS_TABLE, &id)
}

#[tauri::command]
#[allow(non_snake_case)]
pub fn ps_export_presets_put(app: tauri::AppHandle, recordJson: String) -> Result<(), String> {
    let (id, updated_at) = json_id_and_updated_at(&recordJson)?;
    let conn = open_table(&app, EXPORT_PRESETS_TABLE)?;
    kv_put(&conn, EXPORT_PRESETS_TABLE, &id, &updated_at, &recordJson)
}

#[tauri::command]
pub fn ps_export_presets_delete(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let conn = open_table(&app, EXPORT_PRESETS_TABLE)?;
    kv_delete(&conn, EXPORT_PRESETS_TABLE, &id)
}
