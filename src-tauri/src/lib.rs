#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{fs, path::{Path, PathBuf}};

use base64::{engine::general_purpose, Engine as _};
use rusqlite::{Connection, OptionalExtension};
use serde_json::Value;
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_dialog::FilePath;

fn is_safe_filename(name: &str) -> bool {
    if name.is_empty() { return false; }
    if name.contains('/') || name.contains('\\') { return false; }
    true
}

fn canonicalize_dir(dir: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(dir);
    p.canonicalize().map_err(|e| format!("Invalid directory: {e}"))
}

fn canonicalize_child(base: &Path, filename: &str) -> Result<PathBuf, String> {
    if !is_safe_filename(filename) {
        return Err("Invalid filename".to_string());
    }
    let joined = base.join(filename);
    let canon = joined.canonicalize().map_err(|e| format!("Failed to open file: {e}"))?;
    if !canon.starts_with(base) {
        return Err("Path traversal rejected".to_string());
    }
    Ok(canon)
}

#[tauri::command]
fn ps_list_template_svgs(dir: String) -> Result<Vec<String>, String> {
    let base = canonicalize_dir(&dir)?;
    let mut out: Vec<String> = Vec::new();
    let entries = fs::read_dir(&base).map_err(|e| format!("Failed to read directory: {e}"))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read directory entry: {e}"))?;
        let path = entry.path();
        if !path.is_file() { continue; }
        if path.extension().and_then(|s| s.to_str()).map(|s| s.eq_ignore_ascii_case("svg")).unwrap_or(false) {
            if let Some(name) = path.file_name().and_then(|s| s.to_str()) {
                out.push(name.to_string());
            }
        }
    }
    out.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));
    Ok(out)
}

#[tauri::command]
fn ps_read_template_text_file(dir: String, filename: String) -> Result<String, String> {
    let base = canonicalize_dir(&dir)?;
    let path = canonicalize_child(&base, &filename)?;
    let meta = fs::metadata(&path).map_err(|e| format!("Failed to stat file: {e}"))?;
    if meta.len() > 5_000_000 {
        return Err("File too large".to_string());
    }
    fs::read_to_string(&path).map_err(|e| format!("Failed to read file: {e}"))
}

fn open_repo_db(app: &tauri::AppHandle) -> Result<Connection, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Unable to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    let db_path = dir.join("patternsoft.sqlite3");
    let conn = Connection::open(db_path).map_err(|e| format!("Failed to open repository DB: {e}"))?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS patterns (
            id TEXT PRIMARY KEY NOT NULL,
            updatedAt TEXT NOT NULL,
            json TEXT NOT NULL
        );",
    )
    .map_err(|e| format!("Failed to initialize DB: {e}"))?;
    Ok(conn)
}

#[tauri::command]
fn ps_repo_list_patterns(app: tauri::AppHandle) -> Result<Vec<String>, String> {
    let conn = open_repo_db(&app)?;
    let mut stmt = conn
        .prepare("SELECT json FROM patterns ORDER BY updatedAt DESC")
        .map_err(|e| format!("Failed to query patterns: {e}"))?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| format!("Failed to query patterns: {e}"))?;
    let mut out: Vec<String> = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read row: {e}"))?);
    }
    Ok(out)
}

#[tauri::command]
fn ps_repo_get_pattern(app: tauri::AppHandle, id: String) -> Result<Option<String>, String> {
    let conn = open_repo_db(&app)?;
    conn.query_row("SELECT json FROM patterns WHERE id = ?1", [&id], |row| row.get::<_, String>(0))
        .optional()
        .map_err(|e| format!("Failed to get pattern: {e}"))
}

#[tauri::command]
#[allow(non_snake_case)]
fn ps_repo_put_pattern(app: tauri::AppHandle, recordJson: String) -> Result<(), String> {
    let v: Value = serde_json::from_str(&recordJson).map_err(|e| format!("Invalid pattern JSON: {e}"))?;
    let id = v
        .get("id")
        .and_then(|x| x.as_str())
        .ok_or_else(|| "Pattern JSON missing id".to_string())?
        .to_string();
    let updated_at = v
        .get("updatedAt")
        .and_then(|x| x.as_str())
        .unwrap_or("");
    if updated_at.is_empty() {
        return Err("Pattern JSON missing updatedAt".to_string());
    }
    let conn = open_repo_db(&app)?;
    conn.execute(
        "INSERT INTO patterns (id, updatedAt, json) VALUES (?1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET updatedAt = excluded.updatedAt, json = excluded.json",
        (&id, updated_at, &recordJson),
    )
    .map_err(|e| format!("Failed to save pattern: {e}"))?;
    Ok(())
}

#[tauri::command]
fn ps_repo_delete_pattern(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let conn = open_repo_db(&app)?;
    conn.execute("DELETE FROM patterns WHERE id = ?1", [&id])
        .map_err(|e| format!("Failed to delete pattern: {e}"))?;
    Ok(())
}

#[tauri::command]
fn ps_write_project_file(path: String, content: String) -> Result<(), String> {
    let path_buf = PathBuf::from(&path);
    let parent = path_buf.parent().ok_or_else(|| "Invalid path".to_string())?;
    fs::create_dir_all(parent).map_err(|e| format!("Failed to create directory: {e}"))?;
    fs::write(&path_buf, content).map_err(|e| format!("Failed to write file: {e}"))?;
    Ok(())
}

#[tauri::command]
fn ps_read_project_file(path: String) -> Result<String, String> {
    let path_buf = PathBuf::from(&path);
    let meta = fs::metadata(&path_buf).map_err(|e| format!("Failed to stat file: {e}"))?;
    if meta.len() > 50_000_000 {
        return Err("File too large".to_string());
    }
    fs::read_to_string(&path_buf).map_err(|e| format!("Failed to read file: {e}"))
}

#[tauri::command]
fn ps_pick_workspace_dir(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let picked = app.dialog().file().blocking_pick_folder();
    Ok(picked.map(|fp| match fp {
        FilePath::Path(p) => p.to_string_lossy().to_string(),
        FilePath::Url(u) => u.to_string(),
    }))
}

#[tauri::command]
fn ps_write_binary_file(path: String, bytesBase64: String) -> Result<(), String> {
    let bytes = general_purpose::STANDARD
        .decode(bytesBase64.as_bytes())
        .map_err(|e| format!("Invalid base64: {e}"))?;
    let path_buf = PathBuf::from(&path);
    let parent = path_buf.parent().ok_or_else(|| "Invalid path".to_string())?;
    fs::create_dir_all(parent).map_err(|e| format!("Failed to create directory: {e}"))?;
    fs::write(&path_buf, bytes).map_err(|e| format!("Failed to write file: {e}"))?;
    Ok(())
}

#[tauri::command]
fn ps_read_binary_file(path: String) -> Result<String, String> {
    let path_buf = PathBuf::from(&path);
    let meta = fs::metadata(&path_buf).map_err(|e| format!("Failed to stat file: {e}"))?;
    if meta.len() > 50_000_000 {
        return Err("File too large".to_string());
    }
    let bytes = fs::read(&path_buf).map_err(|e| format!("Failed to read file: {e}"))?;
    Ok(general_purpose::STANDARD.encode(bytes))
}

#[tauri::command]
fn ps_list_dir_files(dir: String) -> Result<Vec<String>, String> {
    let path_buf = PathBuf::from(&dir);
    let mut out: Vec<String> = Vec::new();
    let rd = fs::read_dir(&path_buf).map_err(|e| format!("Failed to read dir: {e}"))?;
    for entry in rd {
        let entry = entry.map_err(|e| format!("Failed to read dir entry: {e}"))?;
        let p = entry.path();
        if p.is_file() {
            out.push(p.to_string_lossy().to_string());
        }
    }
    out.sort();
    Ok(out)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            ps_list_template_svgs,
            ps_read_template_text_file,
            ps_repo_list_patterns,
            ps_repo_get_pattern,
            ps_repo_put_pattern,
            ps_repo_delete_pattern,
            ps_write_project_file,
            ps_read_project_file,
            ps_pick_workspace_dir,
            ps_write_binary_file,
            ps_read_binary_file,
            ps_list_dir_files
        ])
        .run(tauri::generate_context!())
        .expect("error while running PatternSoft application");
}
