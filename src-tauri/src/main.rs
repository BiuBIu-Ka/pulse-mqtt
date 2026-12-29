#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod engine;
use engine::*;
use tauri::{menu::MenuBuilder, tray::TrayIconBuilder, Manager};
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
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.hide().is_ok() {
                    api.prevent_close()
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            connect,
            disconnect,
            subscription,
            publish,
            task
        ])
        .run(tauri::generate_context!())
        .expect("Pulse MQTT");
}
