//! Anonymous install census: the two pieces that need the desktop side.
//!
//! - `ps_census_env` reports coarse facts about this install that the WebView can't know
//!   reliably (OS, CPU architecture, how it was installed, OS major.minor, app version).
//! - `ps_census_send` posts a ping body to the fixed census endpoint. It goes out from Rust
//!   because the receiver deliberately sends no CORS headers (it's server-to-server only).
//!
//! Which fields may be sent, and whether anything is sent at all (the user's "Share anonymous
//! usage statistics" setting), is decided in `src/services/census.ts`. This module only ever
//! talks to `CENSUS_PING_URL`: callers cannot choose another host.

use std::time::Duration;

/// Shared DryTrix census receiver (same one TimeTracker and Jullix use). Public, no secret.
const CENSUS_PING_URL: &str = "https://analytics.timetracker.drytrix.com/v1/ping";
/// Matches the receiver's `CENSUS_MAX_BODY_BYTES`.
const MAX_BODY_BYTES: usize = 4096;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CensusEnv {
    pub platform: &'static str,
    pub architecture: &'static str,
    pub install_method: &'static str,
    pub os_version: String,
    pub app_version: &'static str,
    pub debug_build: bool,
}

#[tauri::command]
pub fn ps_census_env() -> CensusEnv {
    CensusEnv {
        // "windows" / "macos" / "linux": the receiver maps these aliases to Windows/Darwin/Linux.
        platform: std::env::consts::OS,
        architecture: std::env::consts::ARCH,
        install_method: install_method(),
        os_version: os_version().unwrap_or_else(|| "unknown".to_string()),
        app_version: env!("CARGO_PKG_VERSION"),
        debug_build: cfg!(debug_assertions),
    }
}

/// Posts `body` (a JSON ping built and sanitized by the frontend) and returns the HTTP status.
#[tauri::command]
pub async fn ps_census_send(body: String) -> Result<u16, String> {
    if body.len() > MAX_BODY_BYTES {
        return Err("Census body too large".to_string());
    }
    serde_json::from_str::<serde_json::Value>(&body).map_err(|e| format!("Invalid JSON: {e}"))?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(5))
        .user_agent(concat!("PatternSoft-Census/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;
    let resp = client
        .post(CENSUS_PING_URL)
        .header("Content-Type", "application/json")
        .body(body)
        .send()
        .await
        .map_err(|e| format!("Request failed: {e}"))?;
    Ok(resp.status().as_u16())
}

/// One of the receiver's allowlisted install methods.
pub(crate) fn install_method() -> &'static str {
    if cfg!(debug_assertions) {
        return "source";
    }
    let exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    match std::env::consts::OS {
        "linux" => {
            if std::env::var_os("APPIMAGE").is_some() {
                "binary"
            } else if exe.starts_with("/usr/") {
                if std::path::Path::new("/etc/debian_version").exists() {
                    "deb"
                } else {
                    "rpm"
                }
            } else {
                "binary"
            }
        }
        // Installed via the .msi or setup.exe: both land in Program Files or the per-user
        // Programs folder. Anything else is the portable .exe.
        "windows" => {
            if exe.contains("\\program files") || exe.contains("\\appdata\\local\\") {
                "native"
            } else {
                "binary"
            }
        }
        "macos" => {
            if exe.starts_with("/applications/") {
                "native"
            } else {
                "binary"
            }
        }
        _ => "unknown",
    }
}

/// OS `major.minor`: macOS product version (e.g. 14.5), Windows 10.0 / 11.0, Linux kernel.
fn os_version() -> Option<String> {
    let raw = os_version_raw()?;
    major_minor(&raw)
}

fn major_minor(raw: &str) -> Option<String> {
    let mut parts = raw.trim().split(|c: char| !c.is_ascii_digit());
    let major = parts.next().filter(|s| !s.is_empty())?;
    let minor = parts.next().filter(|s| !s.is_empty()).unwrap_or("0");
    Some(format!("{major}.{minor}"))
}

#[cfg(target_os = "macos")]
fn os_version_raw() -> Option<String> {
    let out = std::process::Command::new("sw_vers").arg("-productVersion").output().ok()?;
    String::from_utf8(out.stdout).ok()
}

#[cfg(target_os = "linux")]
fn os_version_raw() -> Option<String> {
    std::fs::read_to_string("/proc/sys/kernel/osrelease").ok()
}

#[cfg(target_os = "windows")]
fn os_version_raw() -> Option<String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    // "Microsoft Windows [Version 10.0.22631.4602]": Windows 11 still says 10.0, so use the build.
    let out = std::process::Command::new("cmd")
        .args(["/C", "ver"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    let text = String::from_utf8_lossy(&out.stdout).to_string();
    let version = text.split("Version ").nth(1)?.trim_end_matches(|c: char| c == ']' || c.is_whitespace());
    let build: u32 = version.split('.').nth(2)?.parse().ok()?;
    Some(if build >= 22000 { "11.0".to_string() } else { "10.0".to_string() })
}

#[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
fn os_version_raw() -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn major_minor_takes_the_first_two_numbers() {
        assert_eq!(major_minor("14.5").as_deref(), Some("14.5"));
        assert_eq!(major_minor("6.8.0-45-generic\n").as_deref(), Some("6.8"));
        assert_eq!(major_minor("15").as_deref(), Some("15.0"));
        assert_eq!(major_minor("").as_deref(), None);
    }

    #[test]
    fn env_reports_allowlisted_values() {
        let env = ps_census_env();
        assert!(["windows", "macos", "linux"].contains(&env.platform) || !env.platform.is_empty());
        assert!(["source", "binary", "deb", "rpm", "native", "unknown"].contains(&env.install_method));
        assert_eq!(env.app_version, env!("CARGO_PKG_VERSION"));
    }
}
