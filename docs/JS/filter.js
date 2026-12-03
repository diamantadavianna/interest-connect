// ===== 1. DAFTAR KATA (edit di sini) =====

// Kata pendek: hanya diblokir kalau SELURUH kata-nya sama
// (supaya "asu" tidak kena di kata "asuransi")
const KASAR_UTUH = [
  "ajg",
  "anj",
  "anjg",
  "asu",
  "asw",
  "babi",
  "bgst",
  "kntl",
  "mmk",
  "ngewe",
  "tai",
];

// Kata panjang: diblokir walau ada imbuhan ("bangsatlu", "kontolmu")
const KASAR_PANJANG = [
  "anjing",
  "bajingan",
  "bangsat",
  "bedebah",
  "bego",
  "bokep",
  "brengsek",
  "dongo",
  "fuck",
  "goblok",
  "idiot",
  "jancok",
  "jancuk",
  "kampret",
  "keparat",
  "kontol",
  "memek",
  "ngentod",
  "ngentot",
  "pantek",
  "pepek",
  "pukimah",
  "pukimak",
  "sialan",
  "tolol",
  "yatim",
];

// Pola ancaman (ditulis sebagai pola, bukan kata tunggal)
const POLA_ANCAMAN = [
  /\b(bunuh|habisi|habisin|hajar|gebukin|pukulin|culik)\s?(kamu|km|lu|lo|elu|loe|dia|mu)\b/,
  /\b(kubunuh|kuhabisi|kuhajar|tak\s?bunuh)\b/,
  /\b(mati\s(aja|saja|lu|lo|kamu|km)|mampus)\b/,
  /\bawas\s(lu|lo|kamu|km)\b/,
];

// Kata yang biasa dipakai untuk minta/memberi kontak di luar aplikasi
const KONTAK_UTUH = [
  "wa",
  "whatsapp",
  "watsap",
  "wasap",
  "ig",
  "instagram",
  "insta",
  "telegram",
  "tiktok",
  "snapchat",
  "discord",
  "facebook",
];
const POLA_KONTAK = [
  /\b(no|nomor)\s?(hp|wa|telp|telepon|handphone)\b/,
  /\balamat\s(rumah|lengkap)\b/,
];

// ===== 2. ALAT BANTU =====

// "anjiiing" -> "anjing" (huruf kembar jadi satu).
// Daftar kata juga diperlakukan sama supaya bisa dicocokkan.
const rapikan = (kata) => kata.replace(/([a-z])\1+/g, "$1");

const SET_KASAR_UTUH = new Set(KASAR_UTUH.map(rapikan));
const LIST_KASAR_PANJANG = KASAR_PANJANG.map(rapikan);
const SET_KONTAK = new Set(KONTAK_UTUH.map(rapikan));

// Angka/simbol yang sering dipakai pengganti huruf
const LEET = {
  0: "o",
  1: "i",
  3: "e",
  4: "a",
  5: "s",
  7: "t",
  "@": "a",
  $: "s",
};

// Ubah teks jadi daftar kata yang sudah "dibersihkan"
function ambilKata(teks) {
  const bersih = teks
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // buang tanda aksen
    .replace(/[^a-z0-9@$]+/g, " ") // tanda baca jadi spasi: "a.n.j" -> "a n j"
    .trim();
  if (!bersih) return [];

  const potongan = bersih.split(" ");

  // Gabungkan huruf yang dipisah-pisah: "a n j i n g" -> "anjing"
  const gabung = [];
  let i = 0;
  while (i < potongan.length) {
    let j = i;
    while (j < potongan.length && potongan[j].length === 1) j++;
    if (j - i >= 3) {
      gabung.push(potongan.slice(i, j).join(""));
      i = j;
    } else {
      gabung.push(potongan[i]);
      i++;
    }
  }

  // Ganti angka pengganti huruf ("4nj1ng" -> "anjing"), lalu rapikan huruf kembar.
  // Kata yang isinya angka saja (nomor) tidak diubah.
  return gabung.map((k) => {
    const hurufBiasa = /[a-z]/.test(k)
      ? k.replace(/[013457@$]/g, (c) => LEET[c])
      : k;
    return rapikan(hurufBiasa);
  });
}

// ===== 3. PENGECEKAN =====

const POLA_HP = /\d[\d\s.\-()]{6,}\d/g; // deretan angka (boleh dipisah spasi/titik/strip)
const POLA_LINK =
  /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|id|co|me|io|link|xyz|gl|ly|tv|cc)\b)/;
const POLA_USERNAME = /(^|\s)@[a-z0-9_.]{3,}/;

function adaNomorHP(teks) {
  const cocok = teks.match(POLA_HP) || [];
  // Nomor HP Indonesia: 08xxxxxxxxxx atau 628xxxxxxxxxx (setelah tanda baca dibuang)
  return cocok.some((m) => /^(62|0)8\d{8,11}$/.test(m.replace(/\D/g, "")));
}

const PESAN = {
  kasar: "Pesanmu mengandung kata kasar. Yuk pakai bahasa yang sopan!",
  ancaman: "Pesan yang mengancam tidak diperbolehkan.",
  pribadi:
    "Demi keamanan, jangan bagikan nomor HP, link, akun media sosial, atau alamat. Kalian tetap anonim di sini.",
};

// Hasilnya: { ok: true }  atau  { ok: false, jenis: "...", message: "..." }
export function checkMessage(teks) {
  const asli = teks.toLowerCase();
  const kata = ambilKata(teks);
  const kalimat = kata.join(" ");

  // 1. Ancaman
  if (POLA_ANCAMAN.some((p) => p.test(kalimat))) {
    return { ok: false, jenis: "ancaman", message: PESAN.ancaman };
  }

  // 2. Kata kasar
  const kasar = kata.some(
    (k) =>
      SET_KASAR_UTUH.has(k) || LIST_KASAR_PANJANG.some((w) => k.includes(w)),
  );
  if (kasar) {
    return { ok: false, jenis: "kasar", message: PESAN.kasar };
  }

  // 3. Data pribadi
  const pribadi =
    adaNomorHP(asli) ||
    POLA_LINK.test(asli) ||
    POLA_USERNAME.test(asli) ||
    kata.some((k) => SET_KONTAK.has(k)) ||
    POLA_KONTAK.some((p) => p.test(kalimat));
  if (pribadi) {
    return { ok: false, jenis: "pribadi", message: PESAN.pribadi };
  }

  return { ok: true };
}
