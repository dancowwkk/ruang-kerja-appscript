# Ruang Kerja

Aplikasi internal untuk absensi dan lembur, tugas dan review, Wiki, reimburse, booking vila, pembukuan dan laporan. Tim membuka satu alamat Firebase dari laptop atau HP. Karyawan masuk dengan Google, termasuk Gmail pribadi, kemudian memilih ruang sesuai penugasan Master. Browser yang mendukung bisa memasang ikon RK lewat **Tambahkan ke layar utama**. Pencatatan membutuhkan internet.

## 1. Buka proyek di Mac

Unduh `Ruang-Kerja-Firebase.bundle` ke Downloads. Jalankan di Terminal:

```sh
cd ~/Downloads
git clone Ruang-Kerja-Firebase.bundle ruang-kerja
cd ruang-kerja
```

Pakai Node.js 22 dan npm. Di dalam folder proyek:

```sh
npm run setup
npm test
npm run build
```

## 2. Masukkan ke GitHub

Di GitHub, pilih **New repository**, beri nama **ruang-kerja**, pilih **Private** dan buat repo kosong. Salin URL HTTPS repo dari tombol **Code**. Ganti `NAMA-AKUN` di bawah dengan nama akun atau organisasi GitHub kamu.

```sh
git remote set-url origin https://github.com/NAMA-AKUN/ruang-kerja.git
git push -u origin main
```

Masuk ke GitHub jika diminta oleh Git. Tiap push dan pull request menjalankan uji aplikasi serta build lewat GitHub Actions. Perubahan baru tayang di Firebase saat pemilik menjalankan deploy.

## 3. Sambungkan spreadsheet Ruang Kerja

Pada pemasangan ini Firebase menyajikan halaman dan memverifikasi login Google. Cloud Functions meneruskan permintaan terverifikasi ke Apps Script. Aplikasi membaca pengguna, tugas, jurnal, dan pengaturan dari spreadsheet yang terhubung. File bukti tersimpan di Drive. Konfigurasi online yang sudah terpasang di Supabase ikut digunakan.

1. Buka spreadsheet Ruang Kerja sebagai pemilik → **Extensions → Apps Script**. Gunakan proyek yang saat ini terhubung ke database. Salin `apps-script/Backend.gs`, `Database.gs`, `Index.html`, dan `appsscript.json` ke file senama. Manifest bisa ditampilkan lewat **Project Settings → Show appsscript.json**. Simpan. Di **Services**, pastikan **Google Sheets API v4** dengan identifier **Sheets** aktif. Untuk standard Google Cloud project, aktifkan pula Sheets API di project itu.
2. Buat kunci acak di Terminal Mac dengan `openssl rand -hex 32`. Simpan hasilnya di pengelola password. Di **Apps Script → Project Settings → Script properties**, buat **RK_GATEWAY_KEY** dan isi dengan hasil tersebut. Nilai yang sama akan dipakai di Firebase. Simpan URL dan kunci operasional hanya di konfigurasi server.
3. Tambahkan **RK_REIMBURSE_FOLDER** dengan ID folder nota yang memang dipakai perusahaan. Pada URL Drive, ID ada sesudah `/folders/` dan sebelum `?`. Folder milik pemilik deployment, dengan akses umum **Restricted** dan tanpa akses langsung bagi staf. Catatan lama tetap mengacu ke ID file masing-masing. Pertahankan Script Properties database, bukti dan Supabase yang sudah ada.
4. Untuk spreadsheet Ruang Kerja yang sudah menjalankan rilis Wiki dan lembur, lanjut ke langkah berikut. Untuk instalasi baru atau versi yang kekurangan tab, jalankan **pasangRuangKerja** dari editor sebagai pemilik. Baca `Execution log` dan perbaiki konflik header yang tercantum. Untuk memulai dari Excel, ubah dahulu melalui **File → Save as Google Sheets** di My Drive.
5. Pilih **Deploy → New deployment → Web app**. Isi deskripsi **API Firebase**, pilih **Execute as Me** dan **Who has access → Anyone**. Salin **Web app URL** yang berakhir dengan `/exec`. Gunakan deployment baru ini khusus untuk API. Deployment **Operasional** dapat tetap menunjuk ke versi sebelumnya selama peralihan. Jika kebijakan administrator menyembunyikan pilihan **Anyone**, integrasi antarserver ini memerlukan persetujuan admin atau perubahan arsitektur.
6. Saat URL API dibuka langsung, jawaban yang diharapkan berupa JSON dengan nama Ruang Kerja. Staf membuka URL Firebase untuk mendapatkan antarmuka aplikasi. API hanya menjalankan operasi jika permintaan memiliki tanda tangan server yang benar. Akses staf tetap diperiksa di Apps Script.

**Pilihan untuk mengunggah empat file sekaligus.** Jika proyek Apps Script hanya memuat keempat file aplikasi, kamu bisa memakai clasp untuk menggantikan langkah salin manual. Aktifkan Apps Script API di [pengaturan pengguna](https://script.google.com/home/usersettings). Buka folder `apps-script` di Terminal, jalankan `npx @google/clasp login`, lalu buat file lokal `.clasp.json` berisi `{"scriptId":"ID_DARI_PROJECT_SETTINGS","rootDir":"."}`. Jalankan `npx @google/clasp status` untuk melihat daftar file, lalu `npx @google/clasp push`. Saat ada file tambahan di editor, masukkan juga ke repo sebelum menyinkronkan seluruh proyek. Kembali ke folder utama dengan `cd ..` untuk perintah Firebase. [Dokumentasi clasp](https://developers.google.com/apps-script/guides/clasp).

## 4. Deploy di Firebase

Rute `/api/rpc` memakai Cloud Functions generasi kedua di Singapura. Pemilik perlu mengaktifkan paket **Blaze** pada proyek Firebase sebelum deploy. Pemakaian dapat menimbulkan biaya. Lihat [panduan Cloud Functions](https://firebase.google.com/docs/functions/get-started) dan [integrasi Hosting dan Functions](https://firebase.google.com/docs/hosting/functions).

1. Buat atau pilih proyek di [Firebase Console](https://console.firebase.google.com/). Aktifkan Blaze pada proyek tujuan. Di **Project settings → General → Your apps**, tambahkan aplikasi **Web** dengan ikon **</>**.
2. Di **Authentication → Sign-in method**, aktifkan **Google**, pilih support email, lalu **Save**. Di **Authentication → Settings → Authorized domains**, pastikan domain Hosting untuk aplikasi ini terdaftar, misalnya `PROJECT_ID.web.app` dan `PROJECT_ID.firebaseapp.com`. Konfigurasi Web App dimuat dari Hosting saat aplikasi dibuka.
3. Di Terminal, dari folder proyek, jalankan:

```sh
npm install -g firebase-tools
firebase login
firebase use --add
firebase functions:secrets:set RK_GATEWAY_KEY
```

Pilih proyek tujuan dan gunakan `default` sebagai alias. Saat diminta nilai secret, tempel kunci dari langkah 3.2. Masukkan URL API di langkah deploy berikut ketika CLI menanyakan **RK_SCRIPT_URL**. Gunakan URL `/exec` saja. Jika CLI menggunakan nilai lama, periksa `functions/.env.PROJECT_ID`.

```sh
firebase deploy --only functions:ruangKerjaApi,hosting
```

4. Buka **Hosting URL** yang dicetak CLI. Masuk dengan akun Google Master yang sudah aktif di database. Dari **Master → Pengaturan → Daftarkan karyawan** atau **Hubungkan email**, pasangkan alamat utama Gmail staf masing-masing. Master lalu mengatur penugasan Finance, HR atau divisi. Instalasi ini menerima Gmail pribadi serta akun Google pada domain pemilik sesuai aturan aplikasi.
5. Bagikan URL Hosting ke tim sesudah uji dua akun di bawah. Pada HP Android, pilih menu browser **Instal aplikasi** atau **Tambahkan ke layar utama** jika tersedia. Pada iPhone, gunakan Safari → **Bagikan → Tambah ke Layar Utama**.

## 5. Cek pertama di proyekmu

- Buka URL Hosting sebagai Master dan satu staf melalui profil browser terpisah. Profil masing-masing harus menampilkan email yang benar. Akun Google yang belum didaftarkan harus ditolak.
- Pastikan hanya ruang yang ditugaskan muncul. Pada spreadsheet uji, staf dapat absen, membuat satu tugas dan mengirim satu reimburse. Pastikan Master melihat tugas yang diizinkan dan HR dapat membuka nota dari aplikasi.
- Di ruang Finance, cocokkan satu booking, sisa payout dan saldo bank dengan laporan versi lama pada tanggal posisi yang sama. Uji posting dengan data pada spreadsheet uji.
- Coba tutup dan buka aplikasi di HP. Periksa tampilan login, izin antar-ruang, dan status online bila Supabase sudah dipasang.

**Jika login Google berhasil tetapi akses aplikasi ditolak**, periksa alamat utama yang terhubung, status aktif dan penugasan di Master. **Jika mendapat 502**, periksa `RK_SCRIPT_URL`, versi deployment API, pilihan akses antarserver, dan kesamaan dua nilai `RK_GATEWAY_KEY`. Bila setiap token ditolak sesudah Google berhasil masuk, pastikan Hosting dan Functions berada pada proyek yang sama, dan identitas runtime Functions dapat membaca pengguna Firebase Authentication untuk memeriksa pencabutan sesi.

## Perubahan berikutnya

Edit tampilan utama di `apps-script/Index.html` dan login Firebase di `web/firebase.js`. Untuk perubahan UI saja, jalankan `npm test` lalu `firebase deploy --only hosting`. Untuk perubahan pembukuan, absensi, dan izin, perbarui file Apps Script lalu pilih **Manage deployments → API Firebase → Edit → New version → Deploy** agar alamat API tetap sama. Jika kode `functions/` juga berubah, deploy Functions. Database dan bukti berada pada layanan yang sama selama peralihan.

| Lokasi | Isi |
|---|---|
| `apps-script/` | Antarmuka lengkap, otorisasi dan logika bisnis, schema Sheets, generator database, manifest dan pengujian pada spreadsheet uji |
| `web/` | Login Firebase, koneksi HTTPS, ikon RK dan dukungan layar utama |
| `functions/` | Verifikasi token Google dengan Firebase Admin dan panggilan bertanda tangan ke Apps Script |
| `supabase/Online-Ruang-Kerja.sql` | Skema opsional dan aturan akses fitur online |
| `tests/` | Uji alur lama, jalur Firebase dan pemeriksaan Hosting |
| `docs/Fitur-dan-kontrak.md` | Cara kerja fitur dan contoh payload keuangan |
| `firebase.json`, `.github/workflows/test.yml` | Rute Hosting, konfigurasi Functions, dan CI GitHub |

**Kontrak Firebase.** Browser mengirim POST JSON ke `/api/rpc` dengan Bearer ID token Firebase dan objek `{action,payload,room}`. Respons sukses berbentuk `{data}`; kegagalan berbentuk `{error}` dengan status HTTP. Perubahan memakai `requestId` agar percobaan ulang tidak mencatat dua kali. Server mengambil identitas dari token Google terverifikasi lalu menerapkan penugasan aktif di database. Reimburse, jurnal dan data Wiki mengikuti izin per dokumen. Supabase opsional hanya mengelola status online di rilis ini.

**Status pengujian.** Uji otomatis mencakup 22 kelompok aplikasi dan 4 uji jalur Firebase dengan layanan Google yang disimulasikan. Login dengan dua akun Google nyata, bukti Drive dan pemeriksaan data perusahaan dilakukan pemilik sesudah deploy. Halaman login juga diuji di Chromium pada ukuran ponsel dan laptop. Build, pembacaan aset, dan penolakan HTTP 401 oleh handler Functions berhasil diuji lokal. Emulator Hosting berhasil mengarahkan permintaan ke Functions, tetapi proses emulator Functions di lingkungan pembuatan gagal membuka soket lokal. Pemeriksaan emulator lengkap tersedia di CI GitHub; pengujian di akun Firebase pemilik tetap diperlukan.

**Konfigurasi online pada instalasi baru.** Gunakan proyek Supabase khusus aplikasi. Jalankan `supabase/Online-Ruang-Kerja.sql` di SQL Editor. Salin hasil `RK_ONLINE_SIGNING` ke Script Properties, beserta `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY`. Aktifkan anonymous sign-ins untuk sesi Realtime, Data API, dan kanal privat sesuai kebijakan pada SQL. Akun karyawan tetap masuk melalui Google. Fitur ini menggunakan publishable key dan tiket ruang berumur pendek. Secret key Supabase tidak diperlukan. Jika secret lama pernah dibagikan, buat pengganti untuk layanan yang benar-benar memakainya lalu cabut kunci lama di Supabase.

**Uji emulator opsional.** Jalankan build lebih dahulu. Untuk proyek lokal, isi `functions/.env.local` dengan `RK_SCRIPT_URL=https://script.google.com/macros/s/emulator-only/exec` dan `functions/.secret.local` dengan `RK_GATEWAY_KEY=` diikuti kunci acak khusus uji. Kemudian jalankan `firebase emulators:exec --project demo-ruang-kerja --only functions,hosting "node tests/hosting-smoke.mjs"`. Pemeriksaan ini memuat halaman dan memastikan API menolak permintaan tanpa login sebelum memanggil Apps Script.
