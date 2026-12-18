# LexScan

Scanner real-time untuk mahasiswa Ilmu Hukum: cari materi kuliah, buku, jurnal
open access, peraturan, putusan, dan latihan soal dalam satu kali scan.

**Live:** https://phantomzero-x.github.io/lexscan/

## Cara kerja

Statis, tanpa server, tanpa akun, tanpa API key. Saat tombol Scan ditekan,
browser menembak enam API publik secara paralel, lalu menggabungkan hasilnya,
membuang duplikat, dan mengurutkannya (terbaru / relevan / terlama):

- **OpenAlex** dan **Crossref** — metadata karya ilmiah, termasuk jurnal hukum
  Indonesia ber-DOI.
- **DOAJ** — jurnal open access terkurasi (gratis dibaca secara legal).
- **Internet Archive** dan **Open Library** — katalog buku dan teks publik.
  LexScan tidak menghosting buku bajakan; status akses mengikuti sumbernya.
- **Wikipedia Bahasa Indonesia** — pintu masuk materi dasar.

Sumber tanpa API publik yang bisa ditembak browser (JDIHN, peraturan.go.id,
Mahkamah Konstitusi, Direktori Putusan Mahkamah Agung, GARUDA, PDF soal/materi
di domain kampus `.ac.id`, Hukumonline) disediakan sebagai tautan pencarian
resmi dengan kata kunci yang sudah terisi.

Hasil di-cache 10 menit di `localStorage` agar tidak menghajar API; tombol
"Scan ulang paksa" melewati cache. Daftar bacaan tersimpan juga hanya di
browser pengguna dan bisa diekspor ke Markdown/JSON.

## Roadmap semester

Peta jalan Ilmu Hukum 8 semester (45 mata kuliah): tema, target akhir
semester, keterampilan, dan daftar mata kuliah per semester. Klik mata kuliah
untuk langsung scan materi/soalnya atau mulai latihan dari bank soal; centang
yang sudah dikuasai dan progresnya tersimpan di browser. Urutan kurikulum tiap
kampus bisa berbeda — ini peta belajar, bukan jadwal paksa.

## Latihan soal

Bank soal bawaan berisi 60 soal pilihan ganda lintas 12 mata kuliah Ilmu Hukum
(PIH, HTN, HAN, Pidana, Perdata, Acara Pidana, Acara Perdata, Internasional,
Agraria, Bisnis, Ketenagakerjaan, HAM/Lingkungan/ITE), lengkap dengan
pembahasan dan deteksi titik lemah per mata kuliah. Mode "Soal & ujian" pada
scanner juga mencari soal/panduan ujian terbaru yang dipublikasikan kampus dan
jurnal. Soal ujian asli kampus tertentu tidak dapat dijamin oleh alat ini.

## Batas jujurnya

- "Real-time" berarti kueri dikirim langsung ke API saat scan; kecepatan indeks
  tiap sumber tetap bergantung pada sumbernya.
- Alat bantu belajar, bukan nasihat hukum.
- Wikipedia adalah pintu masuk, bukan sitasi akhir skripsi.

## Tes

```bash
node tests/run.mjs
```

Memvalidasi integritas bank soal (jumlah, opsi, indeks jawaban, pembahasan,
keunikan soal) dan sintaks JavaScript.
