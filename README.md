# Waktu Solat Selangor — Pratonton Konsep

Pratonton Media Selangor, bukan halaman rasmi Jabatan Mufti Negeri Selangor. Sembilan daerah dan 3,285 rekod harian tahun 2027 daripada PDF takwim yang tersedia secara rasmi pada 1 Januari 2027. Tiada pengiraan waktu oleh AI. Untuk penerbitan rasmi, pengesahan dan kaedah pembetulan data dengan Jabatan Mufti diperlukan.

- Waktu: https://www.muftiselangor.gov.my/takwim-solat/
- Sempadan daerah: https://github.com/dosm-malaysia/data-open/blob/main/datasets/geodata/administrative_2_district.geojson
- Lesen data sempadan DOSM: https://github.com/dosm-malaysia/data-open/blob/main/LICENSE.md
- Lokasi diproses dalam pelayar sahaja; koordinat tidak dihantar atau disimpan. Daerah pilihan disimpan pada peranti untuk kemudahan.
- Tiada backend, kunci API, penjejak atau data pengguna.

## Semakan sumber takwim (automatik, baca sahaja)

Semakan dijadualkan sekali sehari pada 6.10 pagi MYT. Ia menggunakan pautan sembilan PDF 2027 daripada halaman takwim rasmi Mufti Selangor dan menyemak padanan daerah, tahun, bulan, hari minggu, 365 rekod, tujuh waktu, turutan, serta tarikh Hijri dan tanda pengisytiharan merentas sembilan daerah. Tiada API pihak ketiga, lokasi pengguna atau token penerbitan. Cache penyahesahan HTTP hanya digunakan bagi URL dan SHA PDF yang sepadan dengan data semasa; muat turun penuh selepas tujuh hari paling lewat. Jumlah muat turun PDF terhad 230 MiB setiap semakan, setiap PDF 64 MiB. Jika pautan, data atau sumber tidak lengkap/bercanggah, semakan gagal tertutup.

Workflow tidak mengubah atau menerbitkan laman: jika kandungan waktu/tarikh benar-benar berubah, artifak mengandungi cadangan tepat `data.js`, `hijri.js` dan audit perubahan setiap baris. Jika tidak berubah, hanya audit disimpan. Pentadbir mesti menyemak semula bukti pindaan rasmi sebelum penggabungan dan penerbitan biasa; tarikh semakan/HTTP Last-Modified bukan tarikh pindaan rasmi. Tiada tarikh keluaran natif yang dikenal pasti daripada PDF. Jika hanya fail PDF berubah tetapi jadual sama, audit sahaja tanpa pindaan laman. Jadual tahun berikutnya memerlukan pengesahan berasingan; takwim lama tidak ditarikhkan semula. GitHub Actions boleh lewat ketika sibuk.

Ujian luar talian: `python -B -m unittest discover -s tools -v` dan `node test-hijri.cjs`. Ujian checker menggunakan fixture tatacara PDF sintetik daripada rekod yang sudah disahkan (bukan sumber rasmi baharu).

## Khutbah Jumaat (modul editorial)

Kad kecil ini hanya menunjukkan ringkasan bagi tarikh Jumaat terkini atau Jumaat akan datang (jelas berlabel) dalam Waktu Malaysia, menggunakan edisi yang telah disahkan dengan teks rasmi JAIS atau, jika JAIS tidak tersedia, intisari rasmi Jabatan Mufti Negeri Selangor (bukan teks penuh JAIS). Jika tiada sumber sah, hanya pautan portal JAIS dipaparkan; kandungan terdahulu tidak dipersembahkan sebagai edisi semasa. Data tidak berubah mengikut daerah atau tarikh pilihan takwim. Tiada penjanaan automatik atau pengisian khutbah daripada sumber tidak rasmi.

Fail `khutbah.json` bermula dengan `{"schema":1,"edition":null}`. Apabila teks sebenar tersedia: semak PDF/teks rasmi dan tarikh Jumaat, tajuk tepat, kemudian tulis pembukaan ringkas (≤280 aksara), tiga atau empat inti (≤180 aksara setiap satu), dan tindakan/renungan ringkas (≤200 aksara) yang benar-benar bersandarkan teks. Elakkan petikan tanpa semakan, hukum baharu, dakwaan atau tajuk rekaan. Rekod `edition` mengandungi `status:"verified"`, `date:"YYYY-MM-DD"`, `verified_at` berformat ISO +08:00, `title` (≤140 aksara), `intro`, `points` (array), `reflection` dan `source_url` (pautan HTTPS langsung kepada dokumen rasmi penerbit, bukan halaman utama). Rekod wajib mengandungi `issuer` (`JAIS`/`JMNS`), `source_type` (`khutbah`/`intisari` mengikut penerbit), dan `document_sha256` (64 aksara heksadesimal kecil bagi dokumen asal yang disahkan). Semakan tidak lebih awal daripada Sabtu sebelum tarikh khutbah, dan tidak boleh di masa depan. Jumaat akan datang dilabel secara jelas dengan tarikh sebenar, kemudian bertukar kepada edisi semasa pada hari Jumaat. Intisari Mufti hanya sebagai fallback bila JAIS tidak tersedia, mesti bertarikh sama dan link HTTPS langsung melalui www.muftiselangor.gov.my; simpan issuer JMNS dan `fallback_reason:"JAIS_unavailable"`, jangan dakwa teks JAIS. Sebelum menerbitkan data, semak kandungan sekali lagi dan pastikan ujian lulus. Jangan ubah tarikh sumber untuk memaksa paparan; simpan kosong jika kedua-dua sumber yang dibenarkan tidak dapat disahkan. Ringkasan bukan teks penuh khutbah.

Ujian: `node test-hijri.cjs` dan `node test-khutbah.cjs`. Fixture rekaan dalam ujian sahaja, tidak pernah masuk fail data sebenar.
