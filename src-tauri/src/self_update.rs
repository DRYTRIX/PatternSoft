//! Installing a new PatternSoft from inside the app.
//!
//! `updates.rs` and `src/services/updates.ts` find out *whether* there is a newer release. This
//! module installs it: it downloads the installer that matches this copy (NSIS or MSI on Windows,
//! the .app on macOS, AppImage / deb / rpm on Linux) through the official Tauri updater plugin,
//! checks its signature against the public key built into the app, and runs it.
//!
//! The updater is only switched on in release builds that carry an update key (`plugins.updater`
//! in the Tauri config, added by the release workflow, see docs/maintainers/auto-update-setup.md). Other
//! builds, and copies the updater can't replace in place (the portable Windows exe), keep the
//! plain "download it yourself" notice.

use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;
use tauri::{Emitter, Manager};
use tauri_plugin_updater::UpdaterExt;

/// Event with the download progress: `{ downloaded, total }` (total is 0 when unknown).
const PROGRESS_EVENT: &str = "ps-update-progress";

/// Set in `run()` when the updater plugin was registered.
pub struct SelfUpdateState {
    pub enabled: bool,
    busy: AtomicBool,
}

impl SelfUpdateState {
    pub fn new(enabled: bool) -> Self {
        Self { enabled, busy: AtomicBool::new(false) }
    }
}

/// True when the Tauri config has an updater section with a public key.
pub fn configured(config: &tauri::Config) -> bool {
    config
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("pubkey"))
        .and_then(|k| k.as_str())
        .is_some_and(|k| !k.trim().is_empty())
}

/// Whether the updater can replace this copy in place.
pub fn replaceable(os: &str, install_method: &str, appimage: bool) -> bool {
    match os {
        // The portable exe isn't installed anywhere the installer would replace.
        "windows" => install_method == "native",
        "macos" => true,
        "linux" => appimage || install_method == "deb" || install_method == "rpm",
        _ => false,
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SelfUpdateSupport {
    supported: bool,
}

#[tauri::command]
pub fn ps_self_update_support(state: tauri::State<'_, SelfUpdateState>) -> SelfUpdateSupport {
    let supported = state.enabled
        && !cfg!(debug_assertions)
        && replaceable(
            std::env::consts::OS,
            crate::census::install_method(),
            std::env::var_os("APPIMAGE").is_some(),
        );
    SelfUpdateSupport { supported }
}

#[derive(Clone, Serialize)]
struct Progress {
    downloaded: u64,
    total: u64,
}

/// Downloads and installs `version`. Refuses when the update server offers another version, so
/// the user installs exactly what the dialog showed them. On Windows the installer closes the
/// app itself; elsewhere call `ps_self_update_restart` afterwards.
#[tauri::command]
pub async fn ps_self_update_install(app: tauri::AppHandle, version: String) -> Result<(), String> {
    let state = app.state::<SelfUpdateState>();
    if !state.enabled {
        return Err("Updating from inside the app isn't available in this copy".to_string());
    }
    if state.busy.swap(true, Ordering::SeqCst) {
        return Err("An update is already being installed".to_string());
    }
    let result = install(&app, &version).await;
    app.state::<SelfUpdateState>().busy.store(false, Ordering::SeqCst);
    result
}

async fn install(app: &tauri::AppHandle, version: &str) -> Result<(), String> {
    let updater = app.updater().map_err(|e| format!("Updater unavailable: {e}"))?;
    let update = updater
        .check()
        .await
        .map_err(|e| format!("Couldn't check for the update: {e}"))?
        .ok_or_else(|| "No update is available for this computer".to_string())?;
    if update.version.trim_start_matches('v') != version.trim_start_matches('v') {
        return Err(format!("The update server offers {} instead of {version}", update.version));
    }
    let mut downloaded: u64 = 0;
    let emitter = app.clone();
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                let _ = emitter.emit(PROGRESS_EVENT, Progress { downloaded, total: total.unwrap_or(0) });
            },
            || {},
        )
        .await
        .map_err(|e| format!("Couldn't install the update: {e}"))
}

#[tauri::command]
pub fn ps_self_update_restart(app: tauri::AppHandle) {
    app.restart();
}

#[cfg(test)]
mod tests {
    use super::replaceable;

    #[test]
    fn only_copies_the_installer_can_replace() {
        assert!(replaceable("windows", "native", false));
        assert!(!replaceable("windows", "binary", false));
        assert!(replaceable("macos", "binary", false));
        assert!(replaceable("linux", "binary", true));
        assert!(replaceable("linux", "deb", false));
        assert!(replaceable("linux", "rpm", false));
        assert!(!replaceable("linux", "binary", false));
        assert!(!replaceable("freebsd", "native", false));
    }
}
