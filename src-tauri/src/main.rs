#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod engine;
use engine::*;
use tauri::{menu::MenuBuilder, tray::TrayIconBuilder, Manager};
struct TrayLabels([tauri::menu::MenuItem<tauri::Wry>; 3]);

// The webview can open only these project pages, never a caller-supplied URL.
#[tauri::command]
async fn open_project(page: &str) -> Result<(), String> {
    let url = match page {
        "repository" => "https://github.com/BiuBIu-Ka/pulse-mqtt",
        "author" => "https://github.com/BiuBIu-Ka",
        "license" => "https://github.com/BiuBIu-Ka/pulse-mqtt/blob/main/LICENSE",
        _ => return Err("Unknown project page".into()),
    };
    #[cfg(target_os = "windows")]
    let mut browser = {
        let mut command = tokio::process::Command::new("rundll32.exe");
        command
            .arg("url.dll,FileProtocolHandler")
            .creation_flags(0x08000000);
        command
    };
    #[cfg(target_os = "macos")]
    let mut browser = tokio::process::Command::new("open");
    #[cfg(target_os = "linux")]
    let mut browser = tokio::process::Command::new("xdg-open");
    let status = browser.arg(url).status().await.map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err("Could not open project page".into())
    }
}

#[tauri::command]
fn language(items: tauri::State<TrayLabels>, labels: [String; 3]) -> Result<(), String> {
    for (item, label) in items.0.iter().zip(labels) {
        item.set_text(label).map_err(|e| e.to_string())?;
    }
    Ok(())
}
fn main() {
    let _ = rustls::crypto::ring::default_provider().install_default();
    tauri::Builder::default()
        .manage(Engine::default())
        .setup(|app| {
            let menu = MenuBuilder::new(app)
                .text("show", "显示窗口")
                .text("pause", "暂停全部任务")
                .separator()
                .text("exit", "退出 Pulse MQTT")
                .build()?;
            app.manage(TrayLabels(
                ["show", "pause", "exit"]
                    .map(|id| menu.get(id).unwrap().as_menuitem().unwrap().clone()),
            ));
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_focus();
                        }
                    }
                    "pause" => pause_all(app, &app.state::<Engine>()),
                    "exit" => app.exit(0),
                    _ => (),
                })
                .build(app)?;
            run_clock(app.handle().clone(), app.state::<Engine>().inner().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            language,
            open_project,
            drain,
            connect,
            disconnect,
            subscription,
            publish,
            task
        ])
        .run(tauri::generate_context!())
        .expect("Pulse MQTT");
}
