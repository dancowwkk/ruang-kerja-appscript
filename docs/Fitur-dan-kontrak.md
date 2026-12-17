# Ruang Kerja · fitur dan kontrak data

## Masuk, memilih ruang dan kembali

Setelah login, server membaca absensi berdasarkan tanggal dan zona waktu perusahaan. Karyawan yang belum absen hari ini memilih unit kerja dan lokasi lalu menekan **Absen Masuk**. Untuk shift kemarin yang masih terbuka, catat pulang dulu lalu mulai shift hari ini. Membuka kembali aplikasi di perangkat lain, termasuk setelah absen pulang, memakai catatan hari yang sama. Viewer yang hanya memiliki tugas membaca laporan langsung mendapat pilihan ruang.

Pilih **Karyawan** (hijau) untuk absensi, tugas, dan reimburse sendiri. **Finance** (biru) memuat pembukuan, jadwal payout, tugas Finance dan pembayaran reimburse. **HR** (ungu) memuat kehadiran, pemeriksaan lembur dan reimburse. **Marketing** (jingga) memuat tugas dan proyek dalam cakupan divisi. Kepala dapat mengelola proyek sesuai penugasannya. Gunakan **Ganti ruang** untuk kembali memilih dengan akun Google yang sama.

Di **Karyawan → Reimburse saya → + Ajukan reimburse**, tanggal reimburse diisi server saat menyimpan draft pertama. Isi tanggal pelaksanaan, judul, deskripsi dan rincian biaya. Total adalah jumlah seluruh baris dalam rupiah. Pilih sampai delapan nota JPG, PNG atau PDF, maksimal 2 MiB per file. Simpan draft, periksa detail, lalu pilih **Ajukan ke HR**. Revisi menggunakan pengajuan yang sama. HR memeriksa, lalu Finance membukukan dan mencatat pembayaran.

Nota baru disimpan di folder yang dipilih Master lewat Script Property `RK_REIMBURSE_FOLDER`. Gunakan folder My Drive privat milik akun deployment dengan akses umum **Restricted**, tanpa penerima langsung. Karyawan, HR dan Finance membuka nota dari aplikasi sesuai izin pengajuan. Nota lama tetap bisa dibaca melalui relasi file yang sudah ada. Saat memperbarui dari versi sebelumnya, jalankan **pasangRuangKerja** sekali untuk menambah tab **ClaimForms**.

## Pekerjaan sehari-hari

Pada laptop, menu utama terbuka dengan ikon dan nama. Tombol **☰ Menu** meringkasnya menjadi deretan ikon atau menampilkan nama lagi. Pilihan laptop diingat di browser jika penyimpanan lokal tersedia. Di HP, tombol **☰** membuka daftar menu. Memilih halaman atau mengetuk di luar menu akan menutupnya.

Perusahaan memiliki lima peran kerja utama (Master, Finance, HR, Kepala Divisi dan Staf) serta satu pilihan baca-saja, Viewer. Master adalah nama tampilan untuk Owner. Kepala Marketing menggunakan peran Kepala Divisi pada divisi Marketing. Staf bisa ditambahkan berkali-kali di dalam satu divisi maupun lintas divisi. Untuk setiap orang pilih **Pengaturan → Daftarkan karyawan**, isikan nama dan email Google kerjanya, pilih **Staf** dan divisinya. Untuk orang yang memiliki riwayat di profil lama, gunakan **Hubungkan email** pada profil itu. Setiap staf memiliki absensi, tugas pribadi, dan pengajuan reimburse sendiri. Peran dan cakupan ditetapkan server. Setiap pilihan ruang memuat dashboard dan submenu untuk penugasan itu. Nama jabatan yang sudah diubah di CMS tetap mengikuti pengaturan perusahaan.

| Pekerjaan | Langkah dalam web |
|---|---|
| Master (Owner) | Buat divisi dan unit di Pengaturan, daftarkan email kerja atau hubungkan profil lama. Buka Penugasan untuk mengatur jabatan, divisi dan unit. Atur zona waktu dan, jika dipakai, jam masuk standar perusahaan. |
| Staf | **Absensi** menampilkan lokasi kerja dan satu tindakan sesuai shift aktif. Setelah masuk tombol berubah menjadi **Absen Pulang**. Saat pulang, pilih **Tidak, absen pulang** atau **Ya, mulai lembur**. Akhiri sesi lembur dengan **Selesai lembur & pulang**. Di **Tugas & Proyek**, klik **+ Tugas saya** untuk mencatat tugas, uraian, tenggat, anggaran atau tonggak. Buka tugas untuk subtugas, waktu kerja dan lampiran. Di Kanban, seret kartu ke kolom tujuan atau klik kartu lalu pilih **Status tugas** jika berwenang. Filter dan kalender memakai tugas yang diizinkan. |
| Kepala divisi | Buat proyek, tanggal mulai/akhir, anggota dan PIC. Tambahkan tugas lewat halaman proyek, tinjau komentar dan laporan pengerjaan. |
| HR | Periksa lembur melalui **Kehadiran → Lembur** dan beri keputusan di detail sesi. Rekap bulanan memisahkan durasi kehadiran, lembur tercatat dan lembur disetujui. Pengembalian atau penolakan dicatat dengan alasan. Finance memproses reimburse yang disetujui HR melalui pembukuan kewajiban dan pembayaran. |
| Finance OTA | Di **Booking & Mitra** buat reservasi. Masukkan nilai bruto, hak masing-masing vila/merchant, rencana check-out dan jeda kontrak. Catat setiap penerimaan dengan nominal, tanggal, rekening OTA dan referensi. Detail memperlihatkan bruto, sudah diterima dan sisa. Reservasi baru dapat dikoreksi sebelum check-out. Reservasi tanpa saldo penerimaan bisa dibatalkan dengan alasan. |
| Finance payout | Setelah dana masuk, **Jadwal Pembayaran** menampilkan perkiraan berdasarkan rencana check-out. Sesudah pelunasan customer, konfirmasi check-out aktual dan periksa tenggat tiap mitra. Awalan H+3 memakai hari kalender dan bisa disesuaikan dengan perjanjian. Catat transfer Moneta yang sudah berhasil, termasuk payout bertahap. |
| Finance operasional | Catat tagihan perusahaan, biaya langsung, pembayaran pemasok atau reimburse dengan rekening operasional. Di **Akuntansi → Daftar Akun → Master keuangan**, tambah akun, rekening dan pemetaan kategori. Nama master dan pemetaan kategori bisa diubah. Gunakan jenis buku OTA saat membuat rekening bank baru untuk dana booking. |
| Rekonsiliasi | Di **Rekonsiliasi Bank**, masukkan satu mutasi dari rekening koran/Moneta. Pilih kandidat jurnal berdasarkan rekening, unit, tanggal, arah dan nominal. Cek nomor dokumen lalu **Cocokkan**. Jika keliru, batalkan pencocokan dengan alasan. Pencocokan tidak menambah jurnal atau menjalankan transfer. |
| Dokumen dan laporan | Keuangan umum memakai Draft → Diajukan → Dibukukan. Pilih pratinjau jurnal sebelum posting. Invoice yang sudah dibukukan dapat dicetak. Tabel dan CSV mengikuti filter. Dokumen dibukukan dikoreksi dengan pembalikan. Laporan mutasi booking dan operasional tersedia terpisah. Buku besar, neraca dan laba rugi umum meliputi unit terpilih dari satu badan usaha. |
| Target dan anggaran | Pada Ringkasan, karyawan mengisi target dan mengunggah dokumen pribadi. Finance dapat mengatur anggaran bulanan per unit serta membandingkannya dengan beban dan HPP dibukukan. Arus masuk/keluar tahunan bersumber dari jurnal sampai tanggal posisi. Kartu peran, berkas, persetujuan, dan pengingat menggunakan data aktual dalam cakupan pengguna. |

Moneta digunakan untuk menerima atau mengirim dana. Web ini menyediakan catatan internal manual dan pencocokan rekening koran, tanpa integrasi API penyedia pembayaran. Jadwal tampil ketika pengguna membuka web. Email atau push notification tidak dipasang.

## Bentuk baris keuangan

| Jenis | Field yang dipakai |
|---|---|
| IN, OUT, CASH_BUY, BILL | amount, category, label opsional. BILL memerlukan pemasok dan jatuh tempo. Jenis kas memakai wallet |
| CASH_SALE, INVOICE | amount dan label. INVOICE memerlukan pelanggan dan jatuh tempo |
| RECEIVE, PAY | bill dan amount per tagihan, satu party, satu wallet. Setiap tagihan harus satu mitra, satu outlet, satu sisi |
| TRANSFER | amount, wallet asal, target tujuan dalam outlet yang sama |
| OPEN_AR, OPEN_AP | amount; satu dokumen per tagihan dengan party dan due, lawan modal |
| MANUAL, OPEN | account, debit, credit, label. Tepat satu sisi positif per baris. Saldo awal umum terbatas pada akun neraca |
| POS | account berisi ID metode CashAccounts, amount, source unik per outlet |
| QRIS | satu baris amount bruto dan debit berisi biaya layanan, wallet bank tujuan |
| RB_ACCRUE, RB_PAY, REV | Dibuat server lewat aksi khusus |

Contoh payload untuk faktur, setelah memperoleh ID pelanggan dari party atau bootstrap:

    {"requestId":"req-faktur-00001","type":"INVOICE","outlet":"OUT-01","date":"2026-12-10","due":"2026-12-24","party":"ID_PELANGGAN","memo":"Penjualan kredit","lines":[{"label":"Paket layanan","amount":1000000}]}

Kirim save, kemudian submit dengan ID/versi dari save. Baca preview, lalu post menggunakan versi dari submit dan requestId baru. Untuk pelunasan sebagian gunakan RECEIVE dengan baris bill=ID dokumen faktur dan amount=400000.

**Pembatalan dokumen belum terposting.** voidDraft memakai id, version, reason dan requestId dengan izin fin.draft. Finance dapat menutup pengajuan yang tidak akan dipakai, misalnya pembayaran kedua yang ditolak setelah pengguna lain melunasi tagihan. Status Dibatalkan tetap tercatat dan dikecualikan dari draft penghalang tutup bulan. Jurnal terposting dikoreksi melalui reverse.


### Operasi untuk admin, booking dan rekonsiliasi

Semua operasi tulis membutuhkan requestId unik. Retry dengan payload yang sama menggunakan kembali ID tersebut. Setiap sesi diperiksa terhadap identitas server. Query daftar memakai cakupan dan paginasi. Simpan versi dokumen terbaru saat mengubah data.

| Aksi | Masukan utama | Hasil |
|---|---|---|
| configure | kind employee + name, email, division, outlet, role, companyWide; atau kind linkEmail + user, email | ID pengguna dalam CMS |
| master | kind account/wallet/category, isian master. Untuk perubahan: editKey, previous, previousAccount jika kategori | ID stabil |
| workList / workDetail | Filter personal, proyek, status, milestones, overdue, periode dan halaman; detail menurut ID | Tugas, anggaran, jam tercatat dan data yang diizinkan |
| profileGoal / profileFile | goal atau file | ID pemilik terautentikasi |
| otaPlan | outlet, number, customer, date, expected, gross, shares[{kind,name,amount,delay}] | ID reservasi; simpan tanpa jurnal |
| bookingEdit / bookingCancel | booking, version, customer, expected, gross dan rincian setiap bagian; atau reason untuk pembatalan | ID booking |
| otaInstallment | booking, version, date, wallet, reference, amount | ID booking dan dokumen penerimaan. otaReceive tetap mendukung pemanggil versi lama untuk pembayaran penuh |
| otaCheckout | booking, version, date, dates (peta ID bagian ke tanggal perjanjian) | ID booking dan dokumen pembagian |
| otaPayout / agendaPayBill | share atau bill, version, amount, date, wallet, reference; balance untuk pembayaran tagihan | ID, doc |
| agenda / agendaItem / otaBookings / otaDetail | bucket, halaman dan filter; share/bill atau booking sesuai aksi | Estimasi jatuh tempo, sisa kewajiban, detail dan jurnal |
| financePulse / budgetSave | to dan outlet untuk baca; outlet, month, amount dan version untuk tulis | Seri bulanan tahun berjalan pada tanggal pilihan, antrean persetujuan; ID anggaran |
| bankRecord / bankReview | outlet, wallet, date, reference, direction, amount untuk menyimpan; periode atau statement untuk baca | ID mutasi; daftar atau kandidat jurnal |
| bankMatch / bankUnmatch | statement, line, serta reason untuk pembatalan | ID mutasi, tanpa jurnal baru |

Laporan tambahan bookingCash dan operatingCash memakai from/to/outlet dan dapat dicetak ke CSV dari tabel terkait.


## Notifikasi di dalam aplikasi

Buka lonceng di header ruang kerja. Angka menunjukkan jumlah pemberitahuan yang belum dibaca di ruang itu. Pilih sebuah pemberitahuan untuk membuka data terkait. Tanda baca tersimpan per akun. Permintaan yang sudah diputuskan, dilunasi atau dialihkan kepada orang lain keluar dari antrean penerima sebelumnya. Tombol **Lihat pengingat kerja** juga membuka daftar pengingat yang sudah ada.

| Penerima | Kapan pemberitahuan muncul |
|---|---|
| Karyawan | Jam pulang sudah tercapai dengan shift masih terbuka. Membuka pengingat menampilkan pilihan pulang atau mulai lembur. Keputusan HR atas lembur dan reimburse pribadi juga masuk di sini. |
| Pemeriksa tugas dan PIC | Ketika tugas diajukan, hanya pemeriksa terpilih yang menerima permintaan di ruang review miliknya. PIC melihat keputusan di ruang yang memberi akses ke tugasnya. |
| HR | Lembur yang sudah diakhiri menunggu keputusan. Reimburse yang sudah diajukan menunggu pemeriksaan. Masing-masing mengikuti cakupan akses HR. |
| Finance | Reimburse yang sudah disetujui siap dibukukan, lalu siap dibayar. Payout vila dan merchant dengan sisa positif muncul pada tanggal jatuh tempo terkonfirmasi dan sesudahnya. Payout parsial menampilkan sisa terkini. |

Lonceng diperbarui saat ruang dibuka, saat tombol ditekan dan kira-kira setiap 60 detik selama aplikasi terlihat. Ketika web ditutup, daftar terbaru tersedia pada kunjungan berikutnya. Sumber datanya adalah spreadsheet aplikasi. Supabase tetap menangani status online.


**Skema dan kontrak.** Tab `NoticeReads` menyimpan ID teks unik yang menggabungkan pengguna dan peristiwa, `user` (ID pengguna), `event` (kunci peristiwa) dan `readAt` (waktu baca dari server). Operasi `notifications` menerima halaman awal 1 dan mengembalikan `rows`, `page`, `pages` serta `unread`. Operasi `readNotification` menerima `key` dan halaman, memeriksa sesi dan ruang lagi lalu menyimpan satu tanda baca di bawah lock. Sumber tugas, shift, reimburse dan payout tetap menentukan siapa yang berhak membuka detailnya.


## Wiki dokumen dan pengaturan jam lembur

Menu **Wiki** tersedia di setiap ruang. Karyawan yang sudah terdaftar dan aktif dapat menambahkan judul dan tautan berbagi Docs, Sheets, Slides, Forms, atau berkas/folder Drive. Pilih **Semua karyawan** atau **Orang pilihan**. Dalam pilihan kedua, centang minimal satu nama. Penambah selalu dapat membaca entrinya. Ruang Viewer memberikan akses baca sesuai audiens.

Klik judul untuk membuka file melalui Google. Jika browser memblokir tab baru, klik **Buka di Google Drive** di dialog. Pemilik file mengelola akses Drive melalui **Bagikan**. Pencabutan akses Wiki mengatur penemuan tautan di aplikasi. Untuk mencabut akses ke file yang tautannya sudah diketahui, ubah juga izin file di Google Drive.

Penambah dapat mengubah judul, mengganti tautan dan audiens, atau menghapus entri lewat konfirmasi. Entri untuk orang pilihan hanya ditampilkan kepada penambah dan penerima aktif, termasuk ketika pengguna berada di ruang Master. Penghapusan mengosongkan judul, URL dan daftar penerima di tabel Wiki. File Google asli tetap dikelola di Drive.


**Skema dan kontrak**. `WikiDocuments` berisi ID unik, judul dan URL HTTPS Google, ID pengguna penambah, audiens `all` atau `selected`, daftar ID penerima dalam JSON, waktu pembuatan/perubahan/penghapusan, serta versi integer. `wikiList` menerima `search` dan `page`. Hasil hanya memuat entri dalam cakupan akun. `wikiDetail` memeriksa kembali hak akun sebelum memberikan URL. `wikiPeople` memberi daftar nama dan divisi untuk formulir penambah. `wikiSave` menerima judul, URL, audiens dan penerima. Pada perubahan dan penghapusan (`wikiDelete`), kirim ID dan versi. Operasi tulis memakai sesi, lock, audit dan ID percobaan ulang yang sama dengan operasi aplikasi lainnya.

**Jam kerja & lembur**. Kartu pengaturan di bagian atas halaman Master menampilkan jadwal aktif dan zona waktu perusahaan. Gunakan **Atur jam lembur** untuk menetapkan batas pulang. Kosongkan jam pulang bila lembur tidak dipakai untuk shift baru. Untuk shift yang sudah mempunyai jadwal tersimpan, batasnya mengikuti jadwal saat mulai. Formulir perusahaan tetap menangani nama dan zona waktu.
