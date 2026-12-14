use base64::{engine::general_purpose::STANDARD, Engine};
use image::{DynamicImage, ImageFormat, ImageReader, Limits, Luma};
use qrcode::QrCode;
use std::{collections::BTreeMap, io::Cursor};

#[derive(Debug, PartialEq, Eq, serde::Deserialize, serde::Serialize)]
pub(crate) struct Destination {
    pub bank_bin: String,
    pub account_no: String,
}

type Fields<'a> = BTreeMap<&'a str, &'a str>;

fn fields(mut value: &str) -> Option<Fields<'_>> {
    let mut fields = BTreeMap::new();
    while !value.is_empty() {
        let id = value.get(..2)?;
        let size = value.get(2..4)?;
        if !id.bytes().chain(size.bytes()).all(|b| b.is_ascii_digit()) {
            return None;
        }
        let end = 4 + size.parse::<usize>().ok()?;
        if fields.insert(id, value.get(4..end)?).is_some() {
            return None;
        }
        value = value.get(end..)?;
    }
    Some(fields)
}

fn crc16(bytes: &[u8]) -> u16 {
    bytes.iter().fold(0xffff, |mut crc, byte| {
        crc ^= u16::from(*byte) << 8;
        for _ in 0..8 {
            crc = (crc << 1) ^ if crc & 0x8000 == 0 { 0 } else { 0x1021 };
        }
        crc
    })
}

fn destination(payload: &str) -> Option<Destination> {
    let payload = payload.trim();
    let (body, checksum) = payload.split_at_checked(payload.len().checked_sub(4)?)?;
    if !body.ends_with("6304") || u16::from_str_radix(checksum, 16).ok()? != crc16(body.as_bytes()) {
        return None;
    }
    let root = fields(payload)?;
    if root.get("00")? != &"01" || root.get("53")? != &"704" || root.get("58")? != &"VN" {
        return None;
    }
    let napas = fields(root.get("38")?)?;
    if napas.get("00")? != &"A000000727" || napas.get("02")? != &"QRIBFTTA" {
        return None;
    }
    let beneficiary = fields(napas.get("01")?)?;
    let bank_bin = *beneficiary.get("00")?;
    let account_no = *beneficiary.get("01")?;
    if bank_bin.len() != 6 || !bank_bin.bytes().all(|b| b.is_ascii_digit())
        || account_no.is_empty() || account_no.len() > 19
        || !account_no.bytes().all(|b| b.is_ascii_alphanumeric())
    {
        return None;
    }
    Some(Destination { bank_bin: bank_bin.into(), account_no: account_no.into() })
}

pub(crate) fn read_destination(image: &[u8]) -> Result<Destination, String> {
    let error = |_| "Không đọc được ảnh VietQR".to_string();
    let mut reader = ImageReader::new(Cursor::new(image)).with_guessed_format().map_err(|_| "Không đọc được ảnh VietQR")?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(4096);
    limits.max_image_height = Some(4096);
    limits.max_alloc = Some(96 * 1024 * 1024);
    reader.limits(limits);
    let gray = reader.decode().map_err(error)?.into_luma8();
    let mut prepared = rqrr::PreparedImage::prepare(gray);
    let mut found = None;
    for grid in prepared.detect_grids() {
        let Ok((_, payload)) = grid.decode() else { continue };
        let Some(candidate) = destination(&payload) else { continue };
        if found.as_ref().is_some_and(|previous| previous != &candidate) {
            return Err("Ảnh có nhiều tài khoản VietQR. Hãy chọn ảnh chỉ có một mã nhận tiền.".into());
        }
        found = Some(candidate);
    }
    found.ok_or_else(|| "Không tìm thấy VietQR chuyển khoản hợp lệ. Hãy chọn ảnh rõ mã QR ngân hàng.".into())
}

fn field(id: &str, value: &str) -> String {
    format!("{id}{:02}{value}", value.len())
}

fn payment_payload(destination: &Destination, amount: &str, content: &str, reference: &str) -> String {
    let beneficiary = field("00", &destination.bank_bin) + &field("01", &destination.account_no);
    let merchant = field("00", "A000000727") + &field("01", &beneficiary) + &field("02", "QRIBFTTA");
    let details = field("05", reference) + &field("08", content);
    let payload = "000201010212".to_owned() + &field("38", &merchant) + "5303704" + &field("54", amount)
        + "5802VN" + &field("62", &details) + "6304";
    format!("{payload}{:04X}", crc16(payload.as_bytes()))
}

pub(crate) fn payment_image(destination: &Destination, amount: &str, content: &str, reference: &str) -> Result<String, String> {
    let code = QrCode::new(payment_payload(destination, amount, content, reference)).map_err(|_| "Không thể tạo mã VietQR")?;
    let image = code.render::<Luma<u8>>().min_dimensions(300, 300).build();
    let mut png = Cursor::new(Vec::new());
    DynamicImage::ImageLuma8(image).write_to(&mut png, ImageFormat::Png).map_err(|_| "Không thể tạo ảnh VietQR")?;
    Ok(format!("data:image/png;base64,{}", STANDARD.encode(png.into_inner())))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn image_round_trip_keeps_recipient_amount_and_transfer_content() {
        let recipient = Destination { bank_bin: "970436".into(), account_no: "0012345678901".into() };
        let image = payment_image(&recipient, "201000", "KH A CK SO NO", "ABCDEF").unwrap();
        let bytes = STANDARD.decode(image.split_once(',').unwrap().1).unwrap();
        assert_eq!(read_destination(&bytes).unwrap(), recipient);
        let mut qr = rqrr::PreparedImage::prepare(image::load_from_memory(&bytes).unwrap().into_luma8());
        let (_, payload) = qr.detect_grids()[0].decode().unwrap();
        let root = fields(&payload).unwrap();
        assert_eq!(root["54"], "201000");
        let details = fields(root["62"]).unwrap();
        assert_eq!(details["05"], "ABCDEF");
        assert_eq!(details["08"], "KH A CK SO NO");
        assert!(destination(&payload.replacen("201000", "201001", 1)).is_none());
    }
}
