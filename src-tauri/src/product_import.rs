use crate::{
    preview_ipc::PreviewState,
    product_normalize::{classify, shorten},
};
use base64::{engine::general_purpose::STANDARD, Engine};
use calamine::{open_workbook_from_rs, Data, Reader, Xlsx};
use phuc_son_domain::barcode::{is_numeric_code, is_valid_gtin};
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::Serialize;
use std::{
    collections::{HashMap, HashSet},
    io::Cursor,
};
use tauri::State;

const MAX_FILE: usize = 5 * 1024 * 1024;
const FILE_SIZE_ERROR: &str = "Chọn file Excel tối đa 5 MB";

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ImportResult {
    created: usize,
    updated: usize,
    skipped: usize,
    barcodes: usize,
    errors: Vec<String>,
}

fn parse_file(content: Vec<u8>) -> Result<calamine::Range<Data>, String> {
    let mut archive =
        zip::ZipArchive::new(Cursor::new(&content)).map_err(|_| "File Excel không hợp lệ")?;
    if archive.len() > 512 {
        return Err("File Excel có quá nhiều thành phần".into());
    }
    let mut expanded = 0u64;
    for index in 0..archive.len() {
        expanded = expanded.saturating_add(
            archive
                .by_index_raw(index)
                .map_err(|_| "File Excel không hợp lệ")?
                .size(),
        );
    }
    if expanded > 48 * 1024 * 1024 {
        return Err("Dữ liệu giải nén của Excel vượt 48 MB".into());
    }
    drop(archive);
    let mut workbook: Xlsx<_> =
        open_workbook_from_rs(Cursor::new(content)).map_err(|_| "Không đọc được file Excel")?;
    workbook
        .worksheet_range_at(0)
        .ok_or("File Excel không có sheet dữ liệu")?
        .map_err(|_| "Không đọc được sheet đầu tiên".into())
}

fn text(cell: &Data) -> String {
    let value = cell.to_string();
    let value = value.trim();
    if let Some(prefix) = value
        .strip_suffix(".0")
        .filter(|s| s.bytes().all(|b| b.is_ascii_digit()))
    {
        return prefix.into();
    }
    value.into()
}

fn number(cell: &str) -> f64 {
    cell.replace(',', "")
        .parse::<f64>()
        .ok()
        .filter(|n| n.is_finite())
        .unwrap_or(0.0)
}

fn price(cell: &str) -> i64 {
    let cell = cell.replace(',', "");
    let negative = cell.starts_with('-');
    let unsigned = cell.trim_start_matches(['-', '+']);
    let (whole, fraction) = unsigned.split_once('.').unwrap_or((unsigned, ""));
    if !whole
        .bytes()
        .chain(fraction.bytes())
        .all(|b| b.is_ascii_digit())
    {
        return 0;
    }
    let whole = if whole.is_empty() {
        0
    } else {
        whole.parse::<i64>().unwrap_or(i64::MAX)
    };
    let mut digits = fraction.bytes().map(|b| i64::from(b - b'0'));
    let cents = 10 * digits.next().unwrap_or(0)
        + digits.next().unwrap_or(0)
        + i64::from(digits.next().unwrap_or(0) >= 5);
    let amount = whole.saturating_mul(100).saturating_add(cents);
    if negative {
        -amount
    } else {
        amount
    }
}

fn save_row(
    db: &mut Connection,
    codes: &[String],
    name: &str,
    category: &str,
    sell: i64,
    cost: i64,
    stock: i32,
    unit: &str,
    active: bool,
    now: &str,
) -> Result<bool, String> {
    let failed = |_| "Không thể lưu hàng hóa".to_string();
    let tx = db
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(failed)?;
    let main = &codes[0];
    let existing: Option<i64> = tx
        .query_row("SELECT id FROM products WHERE sku = ?1", [main], |r| {
            r.get(0)
        })
        .optional()
        .map_err(failed)?;
    for code in codes {
        let conflict: bool = tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM products WHERE barcode = ?1 AND id IS NOT ?2
                UNION ALL SELECT 1 FROM product_barcodes WHERE code = ?1 AND product_id IS NOT ?2)",
                params![code, existing],
                |r| r.get(0),
            )
            .map_err(failed)?;
        if conflict {
            return Err("Mã đã thuộc hàng khác".into());
        }
    }
    let id = if let Some(id) = existing {
        tx.execute("UPDATE products SET barcode=?1,name=?2,category=?3,sell_price=?4,cost_price=?5,
            stock_qty=?6,unit=?7,active=?8,updated_at=?9,real_barcode=1,has_physical_barcode=1 WHERE id=?10",
            params![main,name,category,sell,cost,stock,unit,active,now,id]).map_err(failed)?;
        tx.execute("DELETE FROM product_barcodes WHERE product_id=?1", [id])
            .map_err(failed)?;
        tx.execute("DELETE FROM product_units WHERE product_id=?1", [id])
            .map_err(failed)?;
        id
    } else {
        tx.execute(
            "INSERT INTO products (barcode,sku,name,category,sell_price,cost_price,stock_qty,
            unit,active,created_at,updated_at,real_barcode,has_physical_barcode)
            VALUES (?1,?1,?2,?3,?4,?5,?6,?7,?8,?9,?9,1,1)",
            params![main, name, category, sell, cost, stock, unit, active, now],
        )
        .map_err(failed)?;
        tx.last_insert_rowid()
    };
    tx.execute("INSERT INTO product_units (product_id,name,sell_price,cost_price,is_base) VALUES (?1,?2,?3,?4,1)",
        params![id,unit,sell,cost]).map_err(failed)?;
    for code in codes {
        tx.execute(
            "INSERT INTO product_barcodes (product_id,code,kind) VALUES (?1,?2,?3)",
            params![id, code, if code == main { "PRIMARY" } else { "ALT" }],
        )
        .map_err(failed)?;
    }
    tx.commit().map_err(failed)?;
    Ok(existing.is_none())
}

fn import(db: &mut Connection, range: &calamine::Range<Data>) -> Result<ImportResult, String> {
    let mut rows = range.rows();
    let header = rows.next().ok_or("Thiếu dòng tiêu đề Excel")?;
    let mut columns = HashMap::new();
    for (index, cell) in header.iter().enumerate() {
        columns.entry(text(cell).to_lowercase()).or_insert(index);
    }
    for required in ["mã hàng", "tên hàng"] {
        if !columns.contains_key(required) {
            return Err(format!("Thiếu cột Excel: {required}"));
        }
    }
    let mut result = ImportResult::default();
    let mut seen = HashSet::new();
    let mut no_code = 0;
    let now = crate::preview_ipc::shop_now().to_rfc3339();
    for (index, row) in rows.enumerate() {
        let get = |column| {
            columns
                .get(column)
                .and_then(|&i| row.get(i))
                .map(text)
                .unwrap_or_default()
        };
        let (sku, raw_codes, name) = (get("mã hàng"), get("mã vạch"), get("tên hàng"));
        if sku.is_empty() && raw_codes.is_empty() && name.is_empty() {
            continue;
        }
        let mut codes = Vec::new();
        let fallback_sku = is_valid_gtin(Some(&sku)).then_some(sku.as_str());
        for code in raw_codes
            .split(|c: char| c == ',' || c == ';' || c.is_whitespace())
            .chain(fallback_sku)
        {
            if code.len() <= 64
                && is_numeric_code(code)
                && !codes.iter().any(|existing| existing == code)
            {
                codes.push(code.to_owned());
            }
        }
        if codes.is_empty() {
            result.skipped += 1;
            no_code += 1;
            continue;
        }
        if seen.contains(&codes[0]) {
            result.skipped += 1;
            continue;
        }
        codes.retain(|code| !seen.contains(code));
        let outcome = if name.is_empty() {
            Err("Thiếu Tên hàng".into())
        } else {
            let category = get("nhóm hàng(3 cấp)");
            let category = if category.is_empty() {
                get("nhóm hàng")
            } else {
                category
            };
            let name = shorten(&name);
            let category = classify(&name, Some(&category));
            let unit = get("đvt");
            let unit = if unit.is_empty() { "Cái" } else { &unit };
            let active = !matches!(
                get("đang kinh doanh").to_lowercase().as_str(),
                "0" | "false" | "không"
            );
            let (sell, cost) = (price(&get("giá bán")), price(&get("giá vốn")));
            if name.encode_utf16().count() > 255
                || unit.encode_utf16().count() > 64
                || sell.abs_diff(0) > 999_999_999_999_999
                || cost.abs_diff(0) > 999_999_999_999_999
            {
                Err("Tên, đơn vị hoặc giá vượt giới hạn".into())
            } else {
                save_row(
                    db,
                    &codes,
                    &name,
                    category,
                    sell,
                    cost,
                    (number(&get("tồn kho")) + 0.5).floor().max(0.0) as i32,
                    unit,
                    active,
                    &now,
                )
            }
        };
        match outcome {
            Ok(created) => {
                result.created += usize::from(created);
                result.updated += usize::from(!created);
                result.barcodes += codes.len();
                seen.extend(codes);
            }
            Err(error) => {
                result.skipped += 1;
                if result.errors.len() < 30 {
                    let line = range.start().map_or(0, |(row, _)| row as usize) + index + 2;
                    result.errors.push(format!("Dòng {line}: {error}"));
                }
            }
        }
    }
    if no_code > 0 {
        result.errors.insert(
            0,
            format!("{no_code} dòng có mã nội bộ hoặc mã vạch sai đã được bỏ qua"),
        );
    }
    Ok(result)
}

#[tauri::command]
pub(crate) async fn preview_import_products(
    state: State<'_, PreviewState>,
    token: String,
    pin: String,
    filename: String,
    content: String,
) -> Result<ImportResult, String> {
    import_for_session(&state, token, pin, filename, content).await
}

pub(crate) async fn import_for_session(
    state: &PreviewState,
    token: String,
    pin: String,
    filename: String,
    content: String,
) -> Result<ImportResult, String> {
    let pin = zeroize::Zeroizing::new(pin);
    state.with_session(&token, |_| Ok(()))?;
    if !filename.to_ascii_lowercase().ends_with(".xlsx") {
        return Err("Chỉ hỗ trợ file .xlsx".into());
    }
    if content.is_empty() || content.len() > MAX_FILE.div_ceil(3) * 4 {
        return Err(FILE_SIZE_ERROR.into());
    }
    let range = tauri::async_runtime::spawn_blocking(move || {
        let bytes = STANDARD
            .decode(content)
            .map_err(|_| "File Excel không hợp lệ")?;
        if bytes.len() > MAX_FILE {
            return Err(FILE_SIZE_ERROR.into());
        }
        parse_file(bytes)
    })
    .await
    .map_err(|_| "Không đọc được file Excel")??;
    state.with_verified_pin(&token, &pin, |db| import(db, &range))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use zip::{write::SimpleFileOptions, ZipWriter};

    fn workbook() -> Vec<u8> {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        let files = [
            (
                "[Content_Types].xml",
                r#"<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>"#,
            ),
            (
                "_rels/.rels",
                r#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>"#,
            ),
            (
                "xl/workbook.xml",
                r#"<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Products" sheetId="1" r:id="rId1"/></sheets></workbook>"#,
            ),
            (
                "xl/_rels/workbook.xml.rels",
                r#"<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>"#,
            ),
            (
                "xl/worksheets/sheet1.xml",
                r#"<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
              <row r="1"><c r="A1" t="inlineStr"><is><t>Mã hàng</t></is></c><c r="B1" t="inlineStr"><is><t>Tên hàng</t></is></c><c r="C1" t="inlineStr"><is><t>Giá bán</t></is></c></row>
              <row r="2"><c r="A2" t="inlineStr"><is><t>0036000291452</t></is></c><c r="B2" t="inlineStr"><is><t>Bánh mì mẫu</t></is></c><c r="C2"><v>15000.125</v></c></row>
              <row r="3"><c r="A3" t="inlineStr"><is><t>SP0001</t></is></c><c r="B3" t="inlineStr"><is><t>Mã nội bộ</t></is></c></row>
              </sheetData></worksheet>"#,
            ),
        ];
        for (name, content) in files {
            zip.start_file(name, SimpleFileOptions::default()).unwrap();
            zip.write_all(content.as_bytes()).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    #[test]
    fn reads_xlsx_and_updates_the_same_product_on_retry() {
        let range = parse_file(workbook()).unwrap();
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        let first = import(&mut db, &range).unwrap();
        assert_eq!(
            (first.created, first.updated, first.skipped, first.barcodes),
            (1, 0, 1, 1)
        );
        let product: (i64, String, i64) = db
            .query_row("SELECT id, barcode, sell_price FROM products", [], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })
            .unwrap();
        assert_eq!(
            (product.1.as_str(), product.2),
            ("0036000291452", 1_500_013)
        );
        let second = import(&mut db, &range).unwrap();
        assert_eq!((second.created, second.updated, second.skipped), (0, 1, 1));
        assert_eq!(
            db.query_row("SELECT id FROM products", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            product.0
        );
        assert_eq!(price("1.005"), 101);
    }

    #[test]
    fn rejects_invalid_xlsx() {
        assert!(parse_file(b"not an XLSX".to_vec()).is_err());
    }
}
