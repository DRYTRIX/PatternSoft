//! Outbound HTTP client, exposed to the frontend as a single Tauri command.
//!
//! This exists so a future feature (e.g. AI generation) can call an external API
//! using a key stored on the Rust side without that key ever touching the WebView's
//! network layer or being visible in devtools. Callers pass a `url`/`method`/
//! `headers`/`body`; this module does not know about any particular provider.
//!
//! Security posture: deny by default. `ALLOWED_HOSTS` is empty until a real feature
//! workstream adds the specific host(s) it needs — until then every call is rejected.
//! Only `https` is permitted, and only a small method allowlist.

use std::collections::HashMap;
use std::time::Duration;

/// Hosts this app is allowed to make outbound requests to. Exact match or subdomain
/// of an entry. Empty by default — populate per-feature as consumers land (e.g. an
/// AI provider's API host), not speculatively.
const ALLOWED_HOSTS: &[&str] = &[];

#[derive(serde::Deserialize)]
pub struct HttpRequestInput {
    pub url: String,
    pub method: String,
    #[serde(default)]
    pub headers: HashMap<String, String>,
    pub body: Option<String>,
}

#[derive(serde::Serialize)]
pub struct HttpResponseOutput {
    pub status: u16,
    pub headers: HashMap<String, String>,
    pub body: String,
}

fn host_allowed(url: &reqwest::Url) -> bool {
    let Some(host) = url.host_str() else { return false };
    ALLOWED_HOSTS
        .iter()
        .any(|allowed| host == *allowed || host.ends_with(&format!(".{allowed}")))
}

#[tauri::command]
pub async fn ps_http_request(input: HttpRequestInput) -> Result<HttpResponseOutput, String> {
    let url = reqwest::Url::parse(&input.url).map_err(|e| format!("Invalid URL: {e}"))?;
    if url.scheme() != "https" {
        return Err("Only https URLs are allowed".to_string());
    }
    if !host_allowed(&url) {
        return Err(format!(
            "Host not allowed: {} (no feature has registered this host yet)",
            url.host_str().unwrap_or("")
        ));
    }
    let method = match input.method.to_uppercase().as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        other => return Err(format!("Unsupported method: {other}")),
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

    let mut req = client.request(method, url);
    for (k, v) in &input.headers {
        req = req.header(k, v);
    }
    if let Some(body) = input.body {
        req = req.body(body);
    }

    let resp = req.send().await.map_err(|e| format!("Request failed: {e}"))?;
    let status = resp.status().as_u16();
    let headers: HashMap<String, String> = resp
        .headers()
        .iter()
        .filter_map(|(k, v)| v.to_str().ok().map(|v| (k.to_string(), v.to_string())))
        .collect();
    let body = resp.text().await.map_err(|e| format!("Failed to read response body: {e}"))?;

    Ok(HttpResponseOutput { status, headers, body })
}
