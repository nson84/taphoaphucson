use crate::preview_ipc::PreviewState;
use std::{sync::mpsc, time::Duration};
use tauri::{State, WebviewWindow};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, PrintCompletedHandler};
use windows::core::Interface;

#[tauri::command]
pub(crate) async fn preview_print_receipt(
    window: WebviewWindow,
    state: State<'_, PreviewState>,
    token: String,
    width: u32,
    height: u32,
) -> Result<(), String> {
    state.with_session(&token, |_| Ok(()))?;
    if width != 58_000 || !(28_000..=1_000_000).contains(&height) {
        return Err("Kích thước giấy in hóa đơn không hợp lệ".into());
    }
    let (done, completed) = mpsc::channel();
    window
        .with_webview(move |platform| {
            let callback = done.clone();
            // COM interfaces are used only on the WebView2 UI thread.
            let submitted = unsafe {
                (|| -> windows::core::Result<()> {
                    let view: ICoreWebView2_16 = platform.controller().CoreWebView2()?.cast()?;
                    let env: ICoreWebView2Environment6 = platform.environment().cast()?;
                    let settings = env.CreatePrintSettings()?;
                    let media: ICoreWebView2PrintSettings2 = settings.cast()?;
                    media.SetMediaSize(COREWEBVIEW2_PRINT_MEDIA_SIZE_CUSTOM)?;
                    settings.SetPageWidth(f64::from(width) / 25_400.0)?;
                    settings.SetPageHeight(f64::from(height) / 25_400.0)?;
                    settings.SetMarginTop(0.0)?;
                    settings.SetMarginBottom(0.0)?;
                    settings.SetMarginLeft(0.0)?;
                    settings.SetMarginRight(0.0)?;
                    settings.SetShouldPrintHeaderAndFooter(false)?;
                    let handler = PrintCompletedHandler::create(Box::new(move |result, status| {
                        let outcome = if result.is_err() {
                            Err("Windows từ chối yêu cầu in".to_string())
                        } else if status == COREWEBVIEW2_PRINT_STATUS_SUCCEEDED {
                            Ok(())
                        } else if status == COREWEBVIEW2_PRINT_STATUS_PRINTER_UNAVAILABLE {
                            Err("Máy in mặc định của Windows không khả dụng".into())
                        } else {
                            Err("In hóa đơn thất bại".into())
                        };
                        let _ = callback.send(outcome);
                        Ok(())
                    }));
                    view.Print(&settings, &handler)
                })()
            };
            if submitted.is_err() {
                let _ = done.send(Err("Không gửi được lệnh in tới máy in mặc định".into()));
            }
        })
        .map_err(|_| "Không mở được bộ in WebView2".to_string())?;
    tauri::async_runtime::spawn_blocking(move || {
        completed
            .recv_timeout(Duration::from_secs(30))
            .map_err(|_| {
                "Chưa xác nhận được kết quả in. Kiểm tra máy in trước khi in lại.".to_string()
            })?
    })
    .await
    .map_err(|_| "Không theo dõi được kết quả in".to_string())?
}
