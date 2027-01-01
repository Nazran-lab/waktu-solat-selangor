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
