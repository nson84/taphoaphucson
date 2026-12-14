use crate::preview_ipc::PreviewState;
use icu_normalizer::DecomposingNormalizer;
use regex::Regex;
use rusqlite::{params, Connection, TransactionBehavior};
use serde::Serialize;
use std::{collections::BTreeMap, sync::LazyLock};
use tauri::State;

static LEADING_CODE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\d+[A-Za-z]?\d*_+").unwrap());
static LEADING_BARCODE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[0-9]{8,14}\s*[-–—]\s*").unwrap());
static LEADING_SKU_PREFIX: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\d{2,}[A-Za-z]{0,4}\s+").unwrap());
static MODEL_CODE_TAIL: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\s+\b[A-Za-z]{1,6}-\d{2,8}\s*$").unwrap());
static VARIANT_BRACKET: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)[(\[]\s*(?:xanh|đỏ|do|den|trang|vang|tim|hong|hồng|xám|nâu|blue|red|green|black|white|size\s*[smlxl]?|sz\s*[sml]|loại\s*\d+|màu[^)\]]*)[^)\]]*[)\]]").unwrap()
});
static VARIANT_BRACKET_TAIL: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\s*[\(\[][^)\]]{0,40}[)\]\}]?\s*$").unwrap());
static PROMO_BRACKET: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)[(\[][^)\]]*(tem phụ|tem phu|date|hsd|hạn dùng|khuyến mãi|khuyen mai|tặng|tang|quà|qua tang|mua \d|combo)[^)\]]*[)\]]").unwrap()
});
static DATE_TAIL: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\s+(date|hsd|exp|nsx)\b.*$").unwrap());
static PACK_TAIL: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)\s*[-–—]\s*(tuýp|tuyp|lớn|nhỏ|chai|gói|hộp|thùng|lốc|lon|túi|bịch|hũ|vpd|loại|size)\b.*$").unwrap()
});
static CASE_PACK_TAIL: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)\s+[0-9]+\s*(?:t|thùng)\s+[0-9]+\s*(?:[\\/]\s*)?(?:gói|hộp|lốc|lon|chai|túi|bịch|hũ|cái)\s*$").unwrap()
});
static BUY_PROMO: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\bmua\s*\d+\s*(tặng\s*)?\d*\b").unwrap());
static GIFT_TAIL: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\s+(tặng|khuyến mãi)\b.*$").unwrap());
static PRICE_NOTE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)[.\s]\d{2,3}k$").unwrap());
static EDGE_JUNK: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[\s.\-–—,;:/+&]+|[\s.\-–—,;:/&]+$|\s+\+$").unwrap());
static DANGLING: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)(?:^|\s)(và|cho|của|the|with|and|for|of|vị|hương)$").unwrap()
});
const RULES: &[(&str, &[&str])] = &[
    ("Gia vị & bột", &["thuoc bac"]),
    (
        "Thuốc lá & bật lửa",
        &[
            "thuoc la",
            "marlboro",
            "vinataba",
            "bat lua",
            "zippo",
            "bao thuoc",
        ],
    ),
    (
        "Nước giải khát",
        &[
            "nuoc hoa qua",
            "nuoc ep",
            "nuoc ngot",
            "coca",
            "pepsi",
            "7up",
            "sprite",
            "fanta",
            "mirinda",
            "redbull",
            "red bull",
            "bo huc",
            "monster",
            "aquafina",
            "lavie",
            "nuoc suoi",
            "nuoc khoang",
            "nuoc tinh khiet",
            "tropicana",
            "kirin",
            "tea plus",
            "nuoc giai khat",
            "nuoc tang luc",
            "sting",
            "revive",
            "number 1",
            "nuoc dua",
            "pocari",
        ],
    ),
    (
        "Văn phòng phẩm",
        &[
            "but bi",
            "but chi",
            "but muc",
            "but long",
            "but xoa",
            "but da quang",
            "but",
            "vo ke",
            "vo tap",
            "vo hs",
            "thuoc ke",
            "hop but",
            "gom tay",
            "tay chi",
            "giay a4",
            "giay note",
            "ho dan",
            "keo dan",
            "so tay",
            "bia nhua",
            "bia cong",
            "bia ho so",
            "bia la",
            "bang keo",
            "phan viet",
            "compa",
            "kep giay",
            "kim bam",
            "tap sinh vien",
            "^vo o",
            "^vo 4",
            "^vo 5",
            "^vo 6",
            "^so",
            "so office",
            "hai tien",
            "hong ha",
            "thien long",
            "thuoc deo",
            "thuoc thang",
            "thuoc eke",
            "ghim",
            "file",
        ],
    ),
    (
        "Băng vệ sinh",
        &[
            "bang ve sinh",
            "bvs",
            "kotex",
            "diana",
            "laurier",
            "sofy",
            "mieng lot",
            "whisper",
            "ladycare",
        ],
    ),
    (
        "Mẹ & bé",
        &[
            "ta quan",
            "ta dan",
            "ta bim",
            "bobby",
            "huggies",
            "pampers",
            "merries",
            "moony",
            "khan uot",
            "giay uot",
            "binh sua",
            "pigeon",
            "mom love",
            "momlove",
            "nuoc rua binh",
            "bim quan",
            "bim dan",
            "dnee",
            "d nee",
            "tam lot",
        ],
    ),
    ("Đồ dùng gia đình", &["giay bac", "giay nen", "mang boc"]),
    (
        "Giấy & khăn giấy",
        &[
            "^giay",
            "giay ve sinh",
            "giay an",
            "khan giay",
            "giay rut",
            "khan an",
            "cuon giay",
            "giay lau",
            "giay thom",
            "silkwell",
            "gvs",
            "pulppy",
        ],
    ),
    (
        "Răng miệng",
        &[
            "kem danh rang",
            "kdr",
            "ban chai",
            "nuoc suc mieng",
            "chi nha khoa",
            "colgate",
            "closeup",
            "close up",
        ],
    ),
    (
        "Mỹ phẩm & chăm sóc da",
        &[
            "sua rua mat",
            "kem chong nang",
            "chong nang",
            "tay trang",
            "duong da",
            "duong the",
            "duong am",
            "serum",
            "mat na",
            "hatomugi",
            "kose",
            "kem duong",
            "son moi",
            "son duong",
            "nuoc hoa hong",
            "toner",
            "lotion",
            "sua duong",
            "kem lot",
            "phan",
            "tay te bao chet",
            "gel rua mat",
            "rua mat",
            "cushion",
            "nuoc hoa",
            "body mist",
            "tay long",
            "kem tay",
            "dung dich ve sinh",
            "lactacyd",
            "kem tri mun",
        ],
    ),
    (
        "Dầu gội & sữa tắm",
        &[
            "dau goi",
            "dau xa",
            "sua tam",
            "dau tam",
            "gel tam",
            "xa bong",
            "xmen",
            "rejoice",
            "romano",
            "sunsilk",
            "lifebuoy",
            "pantene",
            "tresemme",
            "kem xa",
            "head shoulders",
            "xa phong tam",
            "soap",
        ],
    ),
    (
        "Giặt giũ & vệ sinh nhà",
        &[
            "nuoc giat",
            "nuoc xa",
            "bot giat",
            "omo",
            "surf",
            "ariel",
            "downy",
            "comfort",
            "nuoc lau san",
            "nuoc rua chen",
            "nuoc rua bat",
            "sunlight",
            "nuoc rua tay",
            "javel",
            "nuoc tay",
            "cif",
            "lix",
            "vim",
            "tay bon cau",
            "xit phong",
            "xit muoi",
            "nhang muoi",
            "thuoc diet",
            "raid",
            "baygon",
            "tay rua",
            "nuoc lau kinh",
            "nuoc lau",
            "diet con trung",
            "xit con trung",
            "xa vai",
            "binh xit",
            "xit thom",
            "sap thom",
            "thong cong",
            "thong tac",
            "tay can",
            "lau san",
            "xit ruoi",
            "glade",
            "mr fresh",
            "ambi pur",
            "sifa",
            "fily",
            "sat khuan",
            "cuoc",
            "sit kinh",
            "xit kinh",
            "nuoc sit",
            "tui thom",
            "huong muoi",
            "huong tram",
            "tay quan ao",
            "vien tay",
            "toilet",
            "lam sach",
        ],
    ),
    (
        "Đồ cá nhân",
        &[
            "dao cao",
            "gillette",
            "bong tay trang",
            "tam bong",
            "bam mong",
            "cat mong",
            "luoc",
            "khau trang",
            "khan mat",
            "lan khu mui",
            "khu mui",
            "bang ca nhan",
            "kep toc",
            "chun buoc toc",
            "nivea",
            "roll on",
            "^tat",
            "quan tat",
            "vo tat",
            "nhip tia",
            "tam goi",
            "khan tam",
            "khan",
            "bong tam",
            "razor",
        ],
    ),
    (
        "Đồ chơi",
        &[
            "lego",
            "do choi",
            "bup be",
            "slime",
            "robot",
            "sung nuoc",
            "bong bay",
            "con quay",
            "hinh dan",
            "sticker",
            "dat nan",
            "tranh to",
            "tu lo kho",
        ],
    ),
    (
        "Pin & điện",
        &[
            "pin", "den pin", "bong den", "o cam", "day dien", "cu sac", "cap sac", "tai nghe",
        ],
    ),
    (
        "Thuốc & y tế",
        &[
            "thuoc",
            "salonpas",
            "dau gio",
            "cao sao vang",
            "oresol",
            "panadol",
            "nhiet ke",
            "con y te",
            "oxy gia",
            "dau nong",
            "dau khuynh diep",
            "dau cu la",
            "tinh dau",
            "muoi sinh ly",
            "bang dan",
            "bong gon",
            "keo ngam ho",
            "strepsils",
        ],
    ),
    (
        "Bia & rượu",
        &[
            "bia",
            "ruou",
            "vodka",
            "sake",
            "whisky",
            "heineken",
            "tiger",
            "saigon beer",
            "larue",
            "bivina",
            "strongbow",
            "soju",
        ],
    ),
    (
        "Bánh mì & bánh bao",
        &["banh mi", "sandwich", "banh bao", "pizza"],
    ),
    (
        "Gia vị & bột",
        &[
            "bot canh",
            "bot ngot",
            "bot mi",
            "bot nang",
            "bot gao",
            "bot nep",
            "bot chien",
            "bot banh",
            "bot nghe",
            "bot xu",
            "bot tay",
            "nuoc mam",
            "nuoc tuong",
            "tuong ot",
            "tuong ca",
            "tuong an",
            "dau tuong",
            "xi dau",
            "dau an",
            "dau hao",
            "hat nem",
            "mi chinh",
            "gia vi",
            "muoi i ot",
            "muoi tinh",
            "duong cat",
            "duong phen",
            "duong trang",
            "dau me",
            "dau oliu",
            "simply",
            "neptune",
            "cholimex",
            "uop thit",
            "mayonnaise",
            "nuoc cham",
        ],
    ),
    (
        "Mì, phở, cháo",
        &[
            "mi",
            "mien",
            "pho an lien",
            "pho bo",
            "pho ga",
            "hu tieu",
            "banh canh",
            "hao hao",
            "omachi",
            "kokomi",
            "chao an lien",
            "chao tuoi",
            "chao yen",
            "chao gau do",
            "chao sup",
            "nui",
            "my y",
            "my tom",
            "my goi",
            "my an lien",
            "pho tron",
            "bun bo",
            "bun",
        ],
    ),
    (
        "Snack",
        &[
            "snack",
            "bim bim",
            "oishi",
            "poca",
            "lay",
            "lays",
            "pringles",
            "swing",
            "cheetos",
            "khoai tay chien",
            "khoai tay",
            "bap rang",
            "bong bap",
            "bap ly",
            "phong tom",
        ],
    ),
    (
        "Bánh",
        &[
            "banh",
            "banha",
            "banhs",
            "toppo",
            "cookie",
            "cracker",
            "oreo",
            "chocopie",
            "choco pie",
            "nabati",
            "quy",
        ],
    ),
    (
        "Sữa",
        &[
            "^sua",
            "sua tuoi",
            "sua chua",
            "sua dac",
            "sua bot",
            "sua hop",
            "sua dau nanh",
            "sua hat",
            "pho mai",
            "vinamilk",
            "th true milk",
            "dalat milk",
            "milk",
            "milo",
            "ovaltine",
            "nutifood",
            "yakult",
            "probi",
            "growplus",
            "kun",
            "aptamil",
            "dielac",
            "enfa",
            "similac",
            "dutch lady",
            "yomost",
        ],
    ),
    (
        "Kẹo & socola",
        &[
            "keo",
            "socola",
            "chocolate",
            "thach",
            "alpenliebe",
            "chewing",
            "singum",
            "marshmallow",
            "gum",
            "gummy",
            "kitkat",
            "kit kat",
            "mentos",
            "xylitol",
            "opero",
            "candy",
            "lollipop",
            "lolipop",
            "o mai",
            "omai",
            "xi muoi",
        ],
    ),
    (
        "Kem",
        &["^kem", "kem que", "kem oc que", "kem sua dua", "oc que"],
    ),
    (
        "Cà phê & trà",
        &[
            "ca phe",
            "cafe",
            "coffee",
            "g7",
            "nescafe",
            "vinacafe",
            "trung nguyen",
            "tra tui loc",
            "lipton",
            "tra gung",
            "tra thao moc",
            "che",
        ],
    ),
    (
        "Nước giải khát",
        &[
            "ice",
            "tra xanh",
            "tra chanh",
            "tra dao",
            "tra sua",
            "tra bi dao",
            "tra thai",
            "tra da",
            "tra o long",
            "o long",
            "olong",
            "c2",
            "nuoc yen",
            "nuoc cam",
            "nuoc uong",
            "nuoc dua",
            "nuoc mia",
            "twister",
            "wonderfarm",
            "vfresh",
            "chanh day",
            "yen",
            "nuoc trai cay",
            "nuoc loc",
            "nutri boost",
            "nutriboost",
            "fuzetea",
            "th true",
            "juice",
            "tra",
            "pororo",
            "nutri",
            "tea",
        ],
    ),
    (
        "Gia vị & bột",
        &[
            "xot",
            "sot",
            "tieu",
            "giam an",
            "mam tom",
            "mam ruoc",
            "mam nem",
            "muoi hat",
            "muoi tom",
            "muoi ot",
            "knorr",
            "maggi",
            "chinsu",
            "tuong",
            "ca ri",
            "bot",
            "ngu vi huong",
            "nuoc dung",
            "mam",
            "nam ngu",
            "sa te",
            "duong kinh",
            "duong vang",
            "giam trang",
            "wasabi",
            "mu tat",
            "muoi vung",
        ],
    ),
    (
        "Gạo, ngũ cốc & hạt",
        &[
            "gao",
            "ngu coc",
            "yen mach",
            "oatmeal",
            "dau xanh",
            "dau den",
            "dau do",
            "dau phong",
            "hat dieu",
            "hat huong duong",
            "hat de",
            "hat chia",
            "nho kho",
            "mut",
            "hat sen",
            "hat",
            "say",
            "mix",
            "khoai lang",
            "huong duong",
            "tao do",
        ],
    ),
    (
        "Thực phẩm chế biến",
        &[
            "xuc xich",
            "cha lua",
            "cha",
            "pate",
            "thit hop",
            "ca hop",
            "ruoc",
            "kho bo",
            "kho ga",
            "muc",
            "tom kho",
            "rong bien",
            "kim chi",
            "dua muoi",
            "ca kho",
            "lap xuong",
            "trung ga",
            "trung vit",
            "trung cut",
            "thit",
            "bo kho",
            "luong kho",
            "ca vien",
            "bo vien",
            "dui ga",
            "ga cay",
            "ga ran",
            "chan ga",
            "da heo",
            "doi sun",
        ],
    ),
    (
        "Đồ dùng gia đình",
        &[
            "bao rac",
            "tui rac",
            "tui nilon",
            "tui zip",
            "mang boc",
            "giay bac",
            "gang tay",
            "khan lau",
            "hop nhua",
            "binh nuoc",
            "coc nhua",
            "ly nhua",
            "ly giay",
            "bat nhua",
            "dia nhua",
            "que tam",
            "tam xop",
            "day thun",
            "chen",
            "dua",
            "muong",
            "thia",
            "choi",
            "xo",
            "mang nhom",
            "khay",
            "moc dan",
            "moc treo",
            "moc dinh",
            "moc",
            "tui dung",
            "rua bat",
            "lau bep",
            "gia de",
            "tam nhua",
            "tam vi",
            "bang dinh",
            "lo nhua",
            "ao mua",
            "phich",
            "hop lanh",
            "ca uong",
        ],
    ),
];
const LEGACY: &[(&str, &str)] = &[
    ("mi tom", "Mì, phở, cháo"),
    ("mien", "Mì, phở, cháo"),
    ("chao an lien", "Mì, phở, cháo"),
    ("sua", "Sữa"),
    ("sua chua", "Sữa"),
    ("nuoc ngot", "Nước giải khát"),
    ("bia", "Bia & rượu"),
    ("bia ha long", "Bia & rượu"),
    ("keo", "Kẹo & socola"),
    ("thach binh dung goi", "Kẹo & socola"),
    ("kem", "Kem"),
    ("dau goi", "Dầu gội & sữa tắm"),
    ("dau an", "Gia vị & bột"),
    ("bim bim", "Snack"),
    ("cafe", "Cà phê & trà"),
    ("pin", "Pin & điện"),
    ("do choi", "Đồ chơi"),
    ("thuoc la", "Thuốc lá & bật lửa"),
    ("thuoc", "Thuốc & y tế"),
];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Change {
    id: String,
    old_name: String,
    new_name: String,
    old_category: Option<String>,
    new_category: String,
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Counts {
    name_changed: usize,
    category_changed: usize,
}

#[derive(Default, Serialize)]
pub(crate) struct Preview {
    total: usize,
    #[serde(flatten)]
    counts: Counts,
    categories: BTreeMap<String, usize>,
    samples: Vec<Change>,
}

static SIZE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)\b\d+(?:[.,]\d+)?\s*(?:ml|lít|lit|kg|gam|gr|g|l)\b").unwrap()
});
static FOLD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\p{M}+|[^a-z0-9]+").unwrap());
static MARKS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\p{M}+").unwrap());
static ABBREVIATION: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[A-Z]{1,3}/[A-Z]{1,3}$").unwrap());

fn clean(text: &str) -> String {
    let mut result = text.split_whitespace().collect::<Vec<_>>().join(" ");
    loop {
        let next = EDGE_JUNK.replace_all(&result, "").trim().to_owned();
        if next == result {
            return result;
        }
        result = next;
    }
}

fn cap(text: &str) -> String {
    let mut chars = text.chars();
    let Some(first) = chars.next() else {
        return String::new();
    };
    first.to_uppercase().chain(chars).collect()
}

pub(crate) fn shorten(raw: &str) -> String {
    let original: String = raw
        .chars()
        .map(|c| {
            if c.is_control() || c == '\u{fffd}' {
                ' '
            } else {
                c
            }
        })
        .collect();
    let mut name = original.trim().to_owned();
    if name.is_empty() || name.bytes().all(|b| b.is_ascii_digit()) {
        return name;
    }
    let mut stripped = false;
    for (rule, replacement, tail) in [
        (&*LEADING_BARCODE, "", false),
        (&*LEADING_CODE, "", false),
        (&*LEADING_SKU_PREFIX, "", false),
        (&*PROMO_BRACKET, " ", false),
        (&*VARIANT_BRACKET, " ", false),
        (&*DATE_TAIL, "", true),
        (&*PACK_TAIL, "", true),
        (&*CASE_PACK_TAIL, "", true),
        (&*BUY_PROMO, " ", false),
        (&*GIFT_TAIL, "", true),
    ] {
        if let Some(found) = rule.find(&name).filter(|m| !tail || m.start() > 0) {
            name = if tail {
                name[..found.start()].to_owned()
            } else {
                rule.replace_all(&name, replacement).into_owned()
            };
            stripped = true;
        }
    }
    name = clean(&name);
    if PRICE_NOTE.is_match(&name) {
        name = clean(&PRICE_NOTE.replace(&name, ""));
        stripped = true;
    }
    for rule in [&*MODEL_CODE_TAIL, &*VARIANT_BRACKET_TAIL] {
        if rule.is_match(&name) {
            name = rule.replace_all(&name, "").into_owned();
            stripped = true;
        }
    }
    name = clean(&name);
    if name.is_empty() {
        return raw.trim().into();
    }
    name = if stripped {
        cap(&name.to_lowercase())
    } else if !name.chars().any(char::is_lowercase) && name.chars().any(char::is_uppercase) {
        name.split(' ')
            .map(|word| {
                if ABBREVIATION.is_match(word) {
                    word.to_owned()
                } else if word.starts_with(char::is_alphabetic) {
                    cap(&word.to_lowercase())
                } else {
                    word.to_lowercase()
                }
            })
            .collect::<Vec<_>>()
            .join(" ")
    } else {
        cap(&name)
    };
    if name.encode_utf16().count() > 60 {
        let size = SIZE.find(&name);
        if let Some(found) = size.filter(|m| name[..m.end()].encode_utf16().count() <= 70) {
            name = clean(&name[..found.end()]);
        } else {
            let mut units = 0;
            let cut = name
                .char_indices()
                .find_map(|(index, ch)| {
                    units += ch.len_utf16();
                    (units > 60).then_some(index)
                })
                .unwrap_or(name.len());
            let cut = name[..cut]
                .rfind(' ')
                .filter(|&i| name[..i].encode_utf16().count() > 20)
                .unwrap_or(cut);
            let mut shortened = clean(&name[..cut]);
            while let Some(m) = DANGLING.find(&shortened) {
                shortened = clean(&shortened[..m.start()]);
            }
            if let Some(found) = size.filter(|_| !SIZE.is_match(&shortened)) {
                shortened.push(' ');
                shortened.extend(found.as_str().chars().filter(|c| !c.is_whitespace()));
            }
            name = shortened;
        }
    }
    SIZE.replace_all(&name, |m: &regex::Captures<'_>| m[0].to_lowercase())
        .into_owned()
}

fn fold(value: &str) -> String {
    let nfd = DecomposingNormalizer::new_nfd();
    let lowercase = value.to_lowercase().replace('đ', "d");
    let normalized = nfd.normalize(&lowercase);
    let flattened = MARKS.replace_all(&normalized, "");
    FOLD.replace_all(&flattened, " ").trim().to_owned()
}

pub(crate) fn classify<'a>(name: &str, old: Option<&'a str>) -> &'a str {
    let text = format!(" {} ", fold(name));
    for &(category, keywords) in RULES {
        if keywords
            .iter()
            .any(|keyword| match keyword.strip_prefix('^') {
                Some(prefix) => text.starts_with(&format!(" {prefix} ")),
                None => text.contains(&format!(" {keyword} ")),
            })
        {
            return category;
        }
    }
    if let Some(old) = old {
        if old == "Khác" || RULES.iter().any(|(category, _)| *category == old) {
            return old;
        }
        let key = fold(old);
        if let Some((_, category)) = LEGACY.iter().find(|(source, _)| *source == key) {
            return category;
        }
    }
    "Khác"
}

fn products(db: &Connection) -> rusqlite::Result<Vec<Change>> {
    let mut query = db.prepare("SELECT id, name, category FROM products ORDER BY id")?;
    let changes = query.query_map([], |row| {
        let old_name: String = row.get(1)?;
        let old_category: Option<String> = row.get(2)?;
        let new_name = shorten(&old_name);
        let new_category = classify(&new_name, old_category.as_deref()).to_owned();
        Ok(Change {
            id: row.get::<_, i64>(0)?.to_string(),
            old_name,
            new_name,
            old_category,
            new_category,
        })
    })?;
    changes.collect()
}

impl Counts {
    fn add(&mut self, change: &Change) -> bool {
        let name = change.old_name != change.new_name;
        let category = change.old_category.as_deref() != Some(&change.new_category);
        self.name_changed += usize::from(name);
        self.category_changed += usize::from(category);
        name || category
    }
}

fn preview(db: &Connection, limit: usize, category: Option<&str>) -> rusqlite::Result<Preview> {
    let products = products(db)?;
    let mut output = Preview {
        total: products.len(),
        ..Preview::default()
    };
    let mut candidate = 0;
    for change in products {
        let changed = output.counts.add(&change);
        *output
            .categories
            .entry(change.new_category.clone())
            .or_default() += 1;
        if category
            .filter(|s| !s.trim().is_empty())
            .map_or(changed, |category| category == change.new_category)
        {
            if output.samples.len() < limit && (limit >= output.total || candidate % 7 == 0) {
                output.samples.push(change);
            }
            candidate += 1;
        }
    }
    Ok(output)
}

fn apply(db: &mut Connection, now: &str) -> rusqlite::Result<Counts> {
    let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let mut counts = Counts::default();
    for change in products(&tx)? {
        if counts.add(&change) {
            tx.execute(
                "UPDATE products SET name = ?1, category = ?2, updated_at = ?3 WHERE id = ?4",
                params![change.new_name, change.new_category, now, change.id],
            )?;
        }
    }
    tx.commit()?;
    Ok(counts)
}

#[tauri::command]
pub(crate) async fn preview_product_normalize(
    state: State<'_, PreviewState>,
    token: String,
    limit: i32,
    category: Option<String>,
) -> Result<Preview, String> {
    preview_for_session(&state, token, limit, category)
}

pub(crate) fn preview_for_session(
    state: &PreviewState,
    token: String,
    limit: i32,
    category: Option<String>,
) -> Result<Preview, String> {
    state.with_session(&token, |db| {
        preview(db, limit.clamp(1, 10_000) as usize, category.as_deref())
            .map_err(|_| "Không thể xem trước chuẩn hóa hàng hóa".into())
    })
}

#[tauri::command]
pub(crate) async fn preview_apply_product_normalize(
    state: State<'_, PreviewState>,
    token: String,
    pin: String,
) -> Result<Counts, String> {
    apply_for_session(&state, token, pin)
}

pub(crate) fn apply_for_session(
    state: &PreviewState,
    token: String,
    pin: String,
) -> Result<Counts, String> {
    let pin = zeroize::Zeroizing::new(pin);
    state.with_verified_pin(&token, &pin, |db| {
        apply(db, &chrono::Utc::now().to_rfc3339())
            .map_err(|_| "Không thể chuẩn hóa hàng hóa".into())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removes_imported_barcode_and_case_quantity_but_keeps_weight() {
        let expected = "Bún giò heo vifon 65gr";
        for name in [
            "8935311110808- Bún Giò Heo Vifon 65gr 1t 30 Gói",
            "8935311110808 — Bún Giò Heo Vifon 65GR 1 Thùng 30\\\nGói",
        ] {
            assert_eq!(shorten(name), expected);
        }
        assert_eq!(shorten(expected), expected);
        assert_eq!(shorten("Chậu nhựa 3T6 Thái"), "Chậu nhựa 3T6 Thái");
    }

    #[test]
    fn preview_does_not_write_and_apply_preserves_stock_and_price() {
        let mut db = Connection::open_in_memory().unwrap();
        crate::migrate(&mut db).unwrap();
        db.execute(
            "INSERT INTO products (barcode, sku, name, category, cost_price, sell_price, stock_qty, created_at, updated_at)
             VALUES ('fixture', 'fixture', '35768T38_BÁNH MÌ 170G (tem phụ)', 'Cũ', 0, 100000, 7, 'old', 'old')", [],
        ).unwrap();
        let read = |db: &Connection| {
            db.query_row(
                "SELECT name, category, sell_price, stock_qty FROM products",
                [],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, i64>(2)?,
                        r.get::<_, f64>(3)?,
                    ))
                },
            )
            .unwrap()
        };
        let old = read(&db);
        let report = preview(&db, 8, None).unwrap();
        assert_eq!(report.samples[0].new_name, "Bánh mì 170g");
        assert_eq!(report.samples[0].new_category, "Bánh mì & bánh bao");
        assert_eq!(read(&db), old);
        assert_eq!(apply(&mut db, "new").unwrap().name_changed, 1);
        let saved = read(&db);
        assert_eq!((saved.2, saved.3), (old.2, old.3));
        assert_eq!(apply(&mut db, "again").unwrap().name_changed, 0);
    }
}
