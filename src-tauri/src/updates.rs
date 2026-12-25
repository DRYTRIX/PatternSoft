//! "Is there a newer PatternSoft?" — the two pieces that need the desktop side.
//!
//! - `ps_fetch_releases` reads the public release list of the PatternSoft GitHub repository and
//!   returns the raw JSON. Which release counts as newer, and what to show, is decided in
//!   `src/services/updates.ts`. Nothing about the user or their patterns is sent: it is a plain
//!   anonymous GET, the same request a browser makes when you open the releases page.
//! - `ps_open_url` opens a PatternSoft page (release notes, a download, the docs) in the user's
//!   browser. It only opens URLs inside the PatternSoft repository, so a crafted link in release
//!   notes can't make the app launch anything else.

use std::time::Duration;

use tauri_plugin_shell::ShellExt;

const RELEASES_URL: &str = "https://api.github.com/repos/DRYTRIX/PatternSoft/releases?per_page=20";
/// The release list is a few kB; anything far bigger is not what we asked for.
const MAX_RESPONSE_BYTES: usize = 2 * 1024 * 1024;
/// The project's donation page, the only page outside GitHub `ps_open_url` may open (exact match).
pub const SUPPORT_URL: &str = "https://buymeacoffee.com/drytrix";
/// Pages `ps_open_url` may open.
const ALLOWED_URL_PREFIXES: &[&str] = &["https://github.com/DRYTRIX/PatternSoft/", "https://github.com/DRYTRIX/PatternSoft#"];

/// Returns the GitHub releases JSON (newest first), or an error message for the UI.
#[tauri::command]
pub async fn ps_fetch_releases() -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .user_agent(concat!("PatternSoft/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;
    let resp = client
        .get(RELEASES_URL)
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .send()
        .await
        .map_err(|e| format!("Couldn't reach GitHub: {e}"))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("GitHub answered {}", status.as_u16()));
    }
    let bytes = resp.bytes().await.map_err(|e| format!("Couldn't read GitHub's answer: {e}"))?;
    if bytes.len() > MAX_RESPONSE_BYTES {
        return Err("GitHub's answer was unexpectedly large".to_string());
    }
    String::from_utf8(bytes.to_vec()).map_err(|_| "GitHub's answer wasn't text".to_string())
}

pub fn is_allowed_url(url: &str) -> bool {
    url == "https://github.com/DRYTRIX/PatternSoft"
        || url == SUPPORT_URL
        || ALLOWED_URL_PREFIXES.iter().any(|p| url.starts_with(p))
}

/// Opens a PatternSoft page in the default browser.
#[tauri::command]
#[allow(deprecated)] // Shell::open is deprecated in favour of the opener plugin; it still works.
pub fn ps_open_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    if !is_allowed_url(&url) || url.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("Only PatternSoft pages can be opened".to_string());
    }
    app.shell().open(url, None).map_err(|e| format!("Couldn't open the browser: {e}"))
}

#[cfg(test)]
mod tests {
    use super::is_allowed_url;

    #[test]
    fn only_patternsoft_pages_are_allowed() {
        assert!(is_allowed_url("https://github.com/DRYTRIX/PatternSoft"));
        assert!(is_allowed_url("https://github.com/DRYTRIX/PatternSoft/releases/tag/v0.5.0"));
        assert!(is_allowed_url(
            "https://github.com/DRYTRIX/PatternSoft/releases/download/v0.5.0/PatternSoft_0.5.0_x64-setup.exe"
        ));
        assert!(!is_allowed_url("https://github.com/DRYTRIX/PatternSoftEvil/releases"));
        assert!(!is_allowed_url("https://github.com/someone/else"));
        assert!(!is_allowed_url("http://github.com/DRYTRIX/PatternSoft/releases"));
        assert!(!is_allowed_url("file:///etc/passwd"));
        assert!(!is_allowed_url("https://github.com.evil.example/DRYTRIX/PatternSoft/"));
    }

    #[test]
    fn only_the_exact_support_page_is_allowed() {
        assert!(is_allowed_url("https://buymeacoffee.com/drytrix"));
        assert!(!is_allowed_url("https://buymeacoffee.com/drytrix/extra"));
        assert!(!is_allowed_url("https://buymeacoffee.com/someone"));
        assert!(!is_allowed_url("http://buymeacoffee.com/drytrix"));
    }
}
