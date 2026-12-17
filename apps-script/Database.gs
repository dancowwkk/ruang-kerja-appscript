// Pasang lewat Extensions → Apps Script milik spreadsheet privat. Lalu jalankan pasangRuangKerja sekali.
const INSTALL = {
  spreadsheet: '',  // Kosong = spreadsheet tempat membuka Extensions → Apps Script.
  get reimburseFolder() { return PropertiesService.getScriptProperties().getProperty('RK_REIMBURSE_FOLDER') || ''; },
  company: '',      // Kosong = nama spreadsheet; selanjutnya bisa diubah di CMS.
  timezone: 'Asia/Jakarta'
};

function editorOwner_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  check_(sheet, 'Buka spreadsheet tujuan → Extensions → Apps Script, lalu jalankan dari editor.');
  const email = googleEmail_();
  const file = DriveApp.getFileById(sheet.getId());
  check_(file.getOwner() && file.getOwner().getEmail().toLowerCase() === email,
    'Hanya pemilik spreadsheet yang dapat menjalankan pemasangan dan pengujian.');
  return {sheet, email};
}

function pasangRuangKerja() {
  setupDatabase_();
}

function setupDatabase_() {
  return locked_(() => {
    const {sheet, email} = editorOwner_();
    const raw = INSTALL.spreadsheet.trim();
    const link = raw.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/);
    const id = link ? link[1] : raw || sheet.getId();
    check_(id === sheet.getId(), 'Buka Apps Script dari spreadsheet tujuan yang sama.');
    const props = PropertiesService.getScriptProperties();
    check_(!props.getProperty('DATABASE') || props.getProperty('DATABASE') === id,
      'Proyek ini sudah terpasang pada spreadsheet lain.');
    privateFile_(DriveApp.getFileById(id));
    check_(typeof Sheets !== 'undefined', 'Di editor klik Services (+) → Google Sheets API → Add, lalu jalankan lagi.');

    const company = required_(INSTALL.company || sheet.getName(), 120);
    const report = installTables_(id, email, company, timezone_(INSTALL.timezone));
    if (report.conflicts.length) {
      console.log(JSON.stringify(report));
      throw new Error('Konflik setup: ' + report.conflicts.join(', '));
    }
    const folderKey = 'EVIDENCE_' + id;
    let folderId = props.getProperty(folderKey) || props.getProperty('EVIDENCE');
    if (!folderId) {
      folderId = DriveApp.createFolder('Bukti ' + company + ' · ' + id.slice(-6)).getId();
      props.setProperty(folderKey, folderId);
    }
    privateFile_(DriveApp.getFolderById(folderId));
    const db=load_(id), legacy=JSON.parse(props.getProperty('RK_AUTH') || 'null');
    if(!unique_(db.WorkspaceLogins,email)){
      const existing=db.Users.find(r => r.username===email && r.active && db.Assignments.some(j=>j.role==='Owner'&&j.user===r.id&&j.active));
      const previous=legacy && legacy.owner===email && db.Users.find(r=>r.username==='owner.demo' && r.active && db.Assignments.some(j=>j.user===r.id&&j.role==='Owner'&&j.active));
      const user=existing || previous;
      if(user){
        put_(db,'WorkspaceLogins',{id:email,user:user.id});
        if(previous && previous.name==='Owner Demo')put_(db,'Users',{id:user.id,name:email.split('@')[0]});
      }else createWorkspaceUser_(db,email,{name:email.split('@')[0],division:'PUSAT',outlet:'OUT-01',role:'Owner',companyWide:true});
      if(legacy && legacy.mode==='google' && legacy.owner===email){
        for(const [username,address] of Object.entries(legacy.accounts)){
          const staff=db.Users.find(r=>r.username===username);
          if(staff && typeof address==='string' && address!==email && address.split('@')[1]===email.split('@')[1] && !unique_(db.WorkspaceLogins,address) && !db.WorkspaceLogins.some(l=>l.user===staff.id))
            put_(db,'WorkspaceLogins',{id:workspaceEmail_(address,email),user:staff.id});
        }
      }
      commit_(db);
    }
    props.setProperties({DATABASE:id,EVIDENCE:folderId,[folderKey]:folderId,RK_WORKSPACE_OWNER:email,DEMO_ENABLED:'false'});
    for(const key of ['RK_AUTH','DEMO_HASHES','SESSION_SECRET','AKUN_JSON','LOGIN_LIMIT','SESSIONS'])props.deleteProperty(key);
    console.log(JSON.stringify(report));
    console.log('Siap. Buka aplikasi dengan akun Google pemilik, lalu Pengaturan → Daftarkan karyawan.');
    return report;
  });
}

function ujiRuangKerja() {
  const {email} = editorOwner_();
  const props = PropertiesService.getScriptProperties();
  const run = JSON.parse(props.getProperty('TEST_RUN') || 'null');
  if (!run || run.stage >= 13) return startGoogleTests_();
  check_(run.owner === email, 'Gunakan akun pemasang uji.');
  return nextGoogleTest_();
}

const TABLES = {
  WorkspaceLogins: 'id user', Settings: 'id value', SchemaVersion: 'id version',
  Outlets: 'id name active', Users: 'id username name active authVersion',
  Employees: 'id user division', Divisions: 'id name', Roles: 'id name',
  Permissions: 'id role action enabled scope', Assignments: 'id user role division outlet active',
  Attendance: 'id user division outlet day originalIn originalOut actualIn actualOut version',
  NoticeReads: 'id user event readAt',
  Overtime: 'id plannedEnd start status reviewer reviewedAt note',
  Corrections: 'id attendance user proposedIn proposedOut reason status version baseVersion',
  Reviews: 'id entity action actor reason stamp',
  Projects: 'id name division outlet manager start end status version',
  ProjectMembers: 'id project user', Tasks: 'id project parent name description pic priority start end status version',
  Updates: 'id task actor work obstacle next status stamp', Comments: 'id task actor body stamp',
  Claims: 'id number user division outlet date purpose project task status revision version total accrual payment paidOn reference lastEventDate',
  ClaimForms: 'id claim title description eventDate',
  ClaimLines: 'id claim revision date category amount note', ClaimHistory: 'id claim action actor reason doc stamp',
  WikiDocuments: 'id title url author audience readers createdAt updatedAt deletedAt version',
  Files: 'id entityType entity revision file name mime bytes author stamp',
  OtaBookings: 'id outlet number customer date expected gross receipt checkout closing version',
  OtaShares: 'id booking kind name amount delay due',
  WalletBooks: 'id book', BankStatements: 'id outlet wallet date reference direction amount line actor stamp',
  MonthlyBudgets: 'id outlet month amount version actor stamp', WorkPreferences: 'id goal',
  MenuExamples:'id title detail fields', HiddenExamples:'id user room example',
  ShiftModes: 'id mode',
  OrgPositions: 'id name division parent role', StaffPositions: 'id position',
  TaskReviews: 'id task requestedBy reviewer version requestedAt note status decidedAt feedback',
  TaskMetrics: 'id budget minutes milestone', BookingPlans: 'id created status reason',
  FinanceRefs: 'id wallet reference doc',
  Accounts: 'id code name group normal active',
  Categories: 'id name kind', CategoryMap: 'id category account',
  CashAccounts: 'id name account kind',
  Customers: 'id outlet name', Suppliers: 'id outlet name',
  Periods: 'id outlet month lockedBy lockedAt',
  Documents: 'id number type outlet date due party wallet target memo source status version revision creator total journal reverseOf reversedBy reason',
  DocLines: 'id doc revision seq label category account amount debit credit bill',
  Allocations: 'id payment bill date amount journal',
  Journals: 'id number doc outlet date memo author stamp',
  JournalLines: 'id journal seq account label debit credit',
  Attachments: 'id doc file name mime bytes author stamp',
  Approvals: 'id doc action actor reason stamp',
  Audit: 'id actor action entity detail stamp',
  Counters: 'id last', OperationKeys: 'id actor action digest entity response'
};
const TYPES = {
  IN:'Penerimaan kas', OUT:'Pengeluaran kas', TRANSFER:'Transfer rekening',
  CASH_SALE:'Penjualan tunai', INVOICE:'Faktur penjualan kredit', CASH_BUY:'Pembelian tunai',
  BILL:'Tagihan pembelian kredit', RECEIVE:'Penerimaan piutang', PAY:'Pembayaran utang',
  POS:'Rekap penjualan harian', QRIS:'Pencairan QRIS', OPEN:'Saldo awal umum',
  OPEN_AR:'Saldo awal per faktur pelanggan', OPEN_AP:'Saldo awal per tagihan pemasok',
  OTA_IN:'Pembayaran customer OTA', OTA_CLOSE:'Alokasi hak mitra dan komisi', OTA_PAY:'Payout mitra OTA',
  MANUAL:'Jurnal manual', RB_ACCRUE:'Pembukuan reimburse', RB_PAY:'Pembayaran reimburse', REV:'Pembalikan'
};
function menuExampleSeed_() {
  // Data pengajaran. Kolom fields berisi pasangan label dan nilai yang ditampilkan.
  const examples = [
    ['wiki','SOP check-in vila','Contoh entri Wiki untuk panduan menyambut tamu.',[['Jenis','Google Docs'],['Audiens','Semua karyawan']]],
    ['home', 'Hari kerja di kantor pusat', 'Mulai dengan absen, lalu cek pekerjaan yang perlu diselesaikan.', [['Masuk','08.55 WIB'],['Lokasi','Kantor'],['Tugas aktif','1 tugas']]],
    ['home.finance', 'Ringkasan dana booking', 'Contoh pembagian satu reservasi setelah tamu selesai menginap.', [['Dana customer','Rp5.000.000'],['Hak mitra','Rp4.300.000'],['Komisi','Rp700.000']]],
    ['home.hr', 'Tinjauan harian HR', 'Periksa kehadiran dan pengajuan yang menunggu keputusan.', [['Hadir','1 karyawan'],['Lembur menunggu HR','1 shift'],['Reimburse','Rp125.000']]],
    ['home.team', 'Pekerjaan tim minggu ini', 'Tinjau pekerjaan yang perlu dikirim ke pemilik vila.', [['Proyek','Materi vila baru'],['Tugas aktif','1 tugas'],['Status','Berjalan']]],
    ['home.master', 'Ringkasan perusahaan', 'Lihat posisi pekerjaan, kehadiran, dan dana yang perlu diteruskan.', [['Hadir','1 karyawan'],['Booking','1 reservasi'],['Hak vila','Rp4.000.000']]],
    ['attendance', 'Satu hari kerja di kantor', 'Catatan shift sesudah karyawan melakukan absen masuk dan pulang.', [['Tanggal','15 Des 2026'],['Masuk','08.55 WIB'],['Pulang','17.05 WIB'],['Lokasi','Kantor']]],
    ['attendance.overtime', 'Lembur serah terima vila', 'Waktu mulai dan selesai tercatat saat tombol absensi ditekan.', [['Mulai','17.10 WIB'],['Pulang','18.40 WIB'],['Durasi','90 menit'],['Status','Menunggu HR']]],
    ['attendance.monthly', 'Rekap kehadiran Desember', 'Contoh rekap untuk satu shift yang sudah selesai.', [['Hari hadir','1'],['Masuk','09.00 WIB'],['Pulang','17.00 WIB'],['Durasi','8 jam']]],
    ['tasks', 'Konfirmasi kesiapan vila untuk check-in', 'Hubungi pengelola vila, konfirmasi jam kedatangan, lalu tulis hasil konfirmasi pada tugas.', [['Penanggung jawab','Saya'],['Prioritas','Normal'],['Status','Belum Mulai']]],
    ['tasks.marketing', 'Siapkan konten promosi vila', 'Pilih tiga foto vila, tulis caption, lalu kirim draf ke Kepala Marketing untuk direview.', [['Penanggung jawab','Saya'],['Prioritas','Normal'],['Status','Belum Mulai']]],
    ['tasks.project', 'Persiapan vila baru', 'Kumpulkan foto dan informasi fasilitas sebelum vila dipublikasikan.', [['Unit','Marketing'],['Milestone','Materi siap'],['Tugas','Verifikasi fasilitas']]],
    ['reviewQueue', 'Periksa komisi dalam draft kontrak vila', 'Staf Akuisisi mengirim draft ke Finance. Pemeriksa membaca lampiran tugas lalu menyetujui atau meminta revisi.', [['Pengaju','Staff Akuisisi'],['Pemeriksa','Finance'],['Status','Menunggu review']]],
    ['claims', 'Transportasi survei vila', 'Kunjungan untuk verifikasi fasilitas dan dokumentasi properti.', [['Tgl reimburse','16 Des 2026'],['Tgl pelaksanaan','15 Des 2026'],['Total','Rp125.000'],['Bukti','nota-taksi.jpg + nota-parkir.jpg']]],
    ['claims.hr', 'Review transportasi survei vila', 'Cocokkan biaya perjalanan dan parkir dengan dua nota pengajuan.', [['Pelaksanaan','15 Des 2026'],['Jumlah','Rp125.000'],['Status','Diajukan']]],
    ['claims.finance', 'Pembayaran reimburse survei vila', 'Cocokkan nominal yang telah disetujui HR sebelum mencatat pembayaran.', [['Rekening','Bank operasional'],['Jumlah','Rp125.000'],['Penerima','Staf survei']]],
    ['agenda', 'Payout Villa Sela', 'Contoh H+3 kalender dari tanggal check-out yang sudah dikonfirmasi.', [['Check-out','15 Des 2026'],['Jatuh tempo','18 Des 2026'],['Hak vila','Rp4.000.000'],['Rekening','Moneta']]],
    ['agenda.task', 'Cocokkan payout vila dengan Moneta', 'Cocokkan nomor booking, nominal, dan referensi transfer sebelum menutup tugas.', [['Penanggung jawab','Saya'],['Prioritas','Tinggi'],['Status','Belum Mulai']]],
    ['bookings', 'Reservasi dua malam di Villa Sela', 'Contoh satu pembayaran customer untuk vila dan tambahan layanan antar-jemput.', [['Dana diterima','Rp5.000.000'],['Hak vila','Rp4.000.000'],['Hak merchant','Rp300.000'],['Komisi','Rp700.000']]],
    ['operating', 'Listrik kantor bulan Desember', 'Catat pengeluaran dari rekening operasional perusahaan.', [['Kategori','Bayar Listrik'],['Rekening','Bank operasional'],['Jumlah','Rp750.000']]],
    ['docs', 'Pengeluaran biaya listrik kantor', 'Satu dokumen dengan kategori yang sudah dipetakan ke akun beban.', [['Jenis','Pengeluaran kas'],['Jumlah','Rp750.000'],['Status','Draft']]],
    ['sales', 'Faktur jasa dokumentasi vila', 'Pelanggan membayar sebagian dari nilai faktur.', [['Nilai faktur','Rp1.000.000'],['Sudah dibayar','Rp400.000'],['Sisa piutang','Rp600.000']]],
    ['purchases', 'Tagihan vendor percetakan', 'Vendor mencetak materi promosi dengan termin tujuh hari.', [['Tgl tagihan','10 Des 2026'],['Jatuh tempo','17 Des 2026'],['Jumlah','Rp350.000']]],
    ['cash', 'Transfer bank operasional ke kas', 'Pindahkan dana untuk kebutuhan kas kecil kantor.', [['Dari','Bank operasional'],['Ke','Kas kecil'],['Nominal','Rp500.000']]],
    ['reconcile', 'Pencocokan pembayaran listrik', 'Satu baris rekening koran cocok dengan pengeluaran bank yang telah dibukukan.', [['Referensi','TRX-CONTOH-01'],['Mutasi keluar','Rp750.000'],['Selisih','Rp0']]],
    ['approvals', 'Periksa pembayaran listrik', 'Periksa nota dan nominal sebelum menyetujui jurnal.', [['Status','Diajukan'],['Debit Beban Listrik','Rp750.000'],['Kredit Bank','Rp750.000']]],
    ['accounting.accounts', 'Akun Beban listrik', 'Kategori pembayaran listrik dipetakan ke akun ini.', [['Kode','6101'],['Kelompok','Beban'],['Saldo normal','Debit']]],
    ['accounting.journal', 'Jurnal penerimaan piutang', 'Pembayaran parsial atas faktur jasa dokumentasi.', [['Debit Bank','Rp400.000'],['Kredit Piutang','Rp400.000'],['Selisih','Rp0']]],
    ['accounting.ledger', 'Buku besar Piutang usaha', 'Mutasi dari satu faktur dan satu penerimaan pembayaran.', [['Saldo awal','Rp0'],['Debit','Rp1.000.000'],['Kredit','Rp400.000'],['Saldo akhir debit','Rp600.000']]],
    ['accounting.trial', 'Neraca saldo setelah pembayaran parsial', 'Saldo debit dan kredit dari satu faktur dengan satu penerimaan.', [['Bank · debit','Rp400.000'],['Piutang · debit','Rp600.000'],['Penjualan · kredit','Rp1.000.000']]],
    ['accounting.profit', 'Laba rugi operasional', 'Pendapatan jasa dikurangi beban listrik dalam satu periode.', [['Pendapatan','Rp1.000.000'],['Beban','Rp750.000'],['Laba','Rp250.000']]],
    ['accounting.balance', 'Neraca per tanggal laporan', 'Contoh saldo setelah setoran modal dan perolehan laba.', [['Aset','Rp1.250.000'],['Kewajiban','Rp0'],['Modal','Rp1.000.000'],['Laba berjalan','Rp250.000']]],
    ['reports.cash', 'Mutasi rekening operasional', 'Contoh saldo bank setelah satu pembayaran listrik.', [['Saldo awal','Rp2.000.000'],['Keluar','Rp750.000'],['Saldo akhir','Rp1.250.000']]],
    ['reports.bookingCash', 'Mutasi Moneta untuk satu reservasi', 'Pembayaran tamu dikurangi payout vila dan merchant.', [['Masuk','Rp5.000.000'],['Payout vila','Rp4.000.000'],['Payout merchant','Rp300.000'],['Sisa dana','Rp700.000']]],
    ['reports.ar', 'Umur piutang pelanggan', 'Posisi per 16 Desember, sesudah pembayaran parsial.', [['Jatuh tempo','10 Des 2026'],['Lewat tempo','6 hari'],['Sisa','Rp600.000']]],
    ['reports.ap', 'Umur utang pemasok', 'Posisi per 16 Desember untuk tagihan percetakan.', [['Jatuh tempo','17 Des 2026'],['Status','Belum jatuh tempo'],['Sisa','Rp350.000']]],
    ['reports.periods', 'Penutupan bulan November', 'Finance sudah meninjau bank, piutang, utang, dan HPP.', [['Unit','Kantor pusat'],['Periode','November 2026'],['Status','Terkunci']]],
    ['settings', 'Penugasan staf pemasaran', 'Contoh profil karyawan dengan akses kerja personal dan divisi.', [['Nama','Ayu (contoh)'],['Divisi','Marketing'],['Peran','Karyawan'],['Unit','Kantor pusat']]]
  ];
  return examples.map(([id,title,detail,fields])=>({id,title,detail,fields:JSON.stringify(fields)}));
}

function seed_(owner, company, tz, fixture) {
  const accounts = [
    ['1171','Dana booking / Moneta','ASET'],['2181','Uang muka booking','KEWAJIBAN'],['2182','Utang payout mitra','KEWAJIBAN'],['4171','Komisi reservasi','PENDAPATAN'],
    ['1101','Kas','ASET'],['1102','Bank','ASET'],['1103','QRIS belum cair','ASET'],
    ['1104','Piutang usaha','ASET'],['1105','Persediaan','ASET'],['1201','Aset tetap','ASET'],
    ['2101','Utang usaha','KEWAJIBAN'],['2102','Utang reimburse karyawan','KEWAJIBAN'],['6104','Beban transportasi','BEBAN'],['3101','Modal','EKUITAS'],['3201','Saldo laba','EKUITAS'],
    ['4101','Penjualan','PENDAPATAN'],['5101','Harga pokok penjualan','HPP'],
    ['6101','Beban listrik','BEBAN'],['6102','Beban sewa','BEBAN'],['6103','Biaya layanan pembayaran','BEBAN']
  ];
  const categories = [
    ['SALES','Penjualan','IN','4101'],['CAPITAL','Setoran modal','IN','3101'],
    ['TRANSPORT','Transportasi','OUT','6104'],['POWER','Bayar Listrik','OUT','6101'],['RENT','Bayar Sewa','OUT','6102'],
    ['STOCK','Beli persediaan','OUT','1105'],['ASSET','Beli aset tetap','OUT','1201'],
    ['FEE','Biaya layanan','OUT','6103']
  ];
  return {
    MenuExamples:menuExampleSeed_(),
    Settings:[{id:'company',value:company},{id:'timezone',value:tz}],
    SchemaVersion:[{id:'schema',version:2}],Outlets:fixture?[{id:'OUT-01',name:'Utama',active:true},{id:'OUT-02',name:'Cabang',active:true}]:[{id:'OUT-01',name:'Kantor pusat',active:true}],
    ...opsSeed_(fixture),
    WalletBooks:[{id:'MONETA',book:'OTA'}],
    Accounts:accounts.map(([code,name,group])=>({id:'A'+code,code,name,group,normal:['ASET','HPP','BEBAN'].includes(group)?'D':'K',active:true})),
    Categories:categories.map(([id,name,kind])=>({id,name,kind})),
    CategoryMap:categories.map(([id,n,k,code])=>({id,category:id,account:'A'+code})),
    CashAccounts:[{id:'MONETA',name:'Dana booking / Moneta',account:'A1171',kind:'BANK'},{id:'CASH',name:'Kas tunai',account:'A1101',kind:'KAS'},{id:'BANK',name:'Bank',account:'A1102',kind:'BANK'},{id:'QR',name:'QRIS belum cair',account:'A1103',kind:'QRIS'}]
  };
}
function privateFile_(file) {
  const owner=file.getOwner(), own=owner?owner.getEmail().toLowerCase():'';
  const shared=[...file.getEditors(),...file.getViewers()].some(u=>!own||u.getEmail().toLowerCase()!==own);
  check_(file.getSharingAccess() === DriveApp.Access.PRIVATE && !shared,
    'Gunakan file/folder My Drive privat tanpa penerima berbagi. Periksa Bagikan > Akses.');
}
function timezone_(s) {
  check_(['Asia/Jakarta','Asia/Makassar','Asia/Jayapura'].includes(s),'Pilih zona waktu WIB, WITA, atau WIT.'); return s;
}
function installTables_(id,owner,company,tz,fixture=false) {
  const meta=meta_(id), names=Object.keys(TABLES), exists=names.filter(n=>meta[n]);
  const report={created:[],ready:[],conflicts:[]}, blank=[];
  const values=exists.length?Sheets.Spreadsheets.Values.batchGet(id,{ranges:exists.map(n=>"'"+n+"'"),valueRenderOption:'FORMULA'}).valueRanges:[];
  exists.forEach((n,i)=>{
    const rows=values[i].values||[];
    if(!rows.length) blank.push(n);
    else if(JSON.stringify(rows[0])!==JSON.stringify(headers_(n))) {const h=headers_(n),i=h.findIndex((v,j)=>rows[0][j]!==v),col=i<0?h.length:i;report.conflicts.push(n+' kolom '+(col+1)+' · harapan '+(h[col]||'(akhir)')+', ditemukan '+(rows[0][col]||'(kosong)'));}
    else if(n==='SchemaVersion' && rows.slice(1).some(r=>r[0]==='schema' && r[1]!==2))report.conflicts.push('SchemaVersion kolom 2 · versi yang didukung 2');
    else report.ready.push(n);
  });
  if(report.conflicts.length) return report;
  const rq=[], used=new Set(Object.values(meta).map(m=>m.sheetId));
  let next=1;
  names.forEach(n=>{
    if(!meta[n]){
      while(used.has(next)) next++;
      const p={sheetId:next++,title:n,gridProperties:{frozenRowCount:1,columnCount:headers_(n).length}};
      rq.push({addSheet:{properties:p}}); meta[n]=p; blank.push(n); report.created.push(n);
    }
  });
  blank.forEach(n=>rq.push({updateCells:{start:{sheetId:meta[n].sheetId,rowIndex:0,columnIndex:0},rows:[cells_(headers_(n))],fields:'userEnteredValue'}}));
  blank.forEach(n=>{
    const sheetId=meta[n].sheetId;
    rq.push({repeatCell:{range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:headers_(n).length},cell:{userEnteredFormat:{backgroundColor:{red:0.08,green:0.24,blue:0.21},textFormat:{bold:true,foregroundColor:{red:1,green:1,blue:1}}}},fields:'userEnteredFormat'}});
  });
  if(rq.length) Sheets.Spreadsheets.batchUpdate({requests:rq},id);
  const db=load_(id,meta),version=unique_(db.SchemaVersion,'schema');
  check_(!version || version.version===2,'Versi skema tidak kompatibel.');
  if(fixture)check_(id!==PropertiesService.getScriptProperties().getProperty('DATABASE'),'Gunakan spreadsheet uji terpisah.');
  const seed=seed_(owner,company,tz,fixture);
  Object.entries(seed).forEach(([t,rows])=>rows.forEach(r=>{
    const old=unique_(db[t],r.id);
    if(t==='MenuExamples' && r.id==='home.hr' && old?.fields===JSON.stringify([['Hadir','1 karyawan'],['Koreksi jam','1 pengajuan'],['Reimburse','Rp125.000']])){
      put_(db,t,{id:r.id,fields:r.fields});
    }
    if(!old) {
      if(t==='Users') check_(!db.Users.some(u=>u.username===r.username),'Username demo sudah terpakai.');
      if(t==='Accounts') check_(!db.Accounts.some(a=>a.code===r.code),'Kode akun master sudah terpakai.');
      put_(db,t,r);
    }
  }));
  commit_(db);
  report.ready=names.filter(n=>!report.created.includes(n));
  return report;
}
function check_(condition, message) { if (!condition) throw new Error(message); }
function uid_() { return Utilities.getUuid(); }
function stamp_() { return new Date().toISOString(); }
function clean_(v, max) {
  check_(v === undefined || v === null || typeof v === 'string','Teks tidak valid.');
  const s = String(v || '').trim();
  check_(s.length <= (max || 240),'Teks terlalu panjang.');
  return s;
}
function required_(v,max) { const s = clean_(v,max); check_(s,'Isian wajib belum lengkap.'); return s; }
function day_(v) {
  check_(typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && v >= '1900-01-01' && v <= '9999-12-31','Tanggal tidak valid.');
  const d = new Date(v+'T00:00:00Z');
  check_(!isNaN(d) && d.toISOString().slice(0,10) === v,'Tanggal kalender tidak valid.'); return v;
}
function money_(v,allowZero) {
  check_(Number.isSafeInteger(v) && v >= (allowZero?0:1) && v <= 999999999999999,'Nominal wajib bilangan rupiah bulat dalam batas 15 digit.'); return v;
}
function sum_(values) { return values.reduce((a,b)=>{const r=a+b;check_(Number.isSafeInteger(r),'Total melampaui presisi bilangan.');return r;},0); }
function unique_(rows,id) { return rows.find(x=>x.id===id); }
function get_(db,table,id) { const r=unique_(db[table],id); check_(r,'Data tidak ditemukan atau akses ditolak.'); return r; }
function headers_(name) { return TABLES[name].split(' '); }
function cells_(values) {
  return {values:values.map(v=>({userEnteredValue:typeof v==='number'?{numberValue:v}:typeof v==='boolean'?{boolValue:v}:{stringValue:String(v===undefined || v===null?'':v)}}))};
}
function meta_(id) {
  const result=Sheets.Spreadsheets.get(id,{fields:'sheets(properties(sheetId,title,gridProperties))'});
  return Object.fromEntries(result.sheets.map(s=>[s.properties.title,s.properties]));
}
function load_(id,meta) {
  return readTables_(id,Object.keys(TABLES),meta || meta_(id));
}
function readTables_(id,names,meta) {
  const vr=Sheets.Spreadsheets.Values.batchGet(id,{ranges:names.map(n=>"'"+n+"'"),valueRenderOption:'UNFORMATTED_VALUE'}).valueRanges;
  const db={_id:id,_meta:meta,_requests:[]};
  names.forEach((n,i)=>{
    const rows=vr[i].values||[], h=headers_(n), seen=new Set();
    check_(JSON.stringify(rows[0])===JSON.stringify(h),'Header konflik pada '+n+'. Hubungi Owner.');
    db[n]=[];
    rows.slice(1).forEach((v,index)=>{
      if (!v.some(c=>c!=='')) return;
      check_(typeof v[0]==='string' && v[0] && !seen.has(v[0]),'ID kosong/ganda pada '+n+'.');
      seen.add(v[0]);
      const obj={_row:index+1};
      h.forEach((k,j)=>obj[k]=v[j]===undefined?'':v[j]);
      db[n].push(obj);
    });
  });
  return db;
}
// Kumpulkan perubahan di memori. Nomor baris hanya dipakai selama satu snapshot terkunci.
function put_(db,name,obj) {
  const old=unique_(db[name],obj.id), model=Object.assign({},old||{},obj);
  const sheetId=db._meta[name].sheetId;
  const row=cells_(headers_(name).map(k=>model[k]));
  if(old) {
    check_(Number.isInteger(old._row),'Perubahan kedua pada baris baru dalam satu batch.');
    db._requests.push({updateCells:{start:{sheetId,rowIndex:old._row,columnIndex:0},rows:[row],fields:'userEnteredValue'}});
    Object.assign(old,model);
  } else {
    db._requests.push({appendCells:{sheetId,rows:[row],fields:'userEnteredValue'}});
    db[name].push(model);
  }
  return model;
}
function commit_(db) {
  if(db._requests.length) Sheets.Spreadsheets.batchUpdate({requests:db._requests},db._id);
  db._requests=[];
}
function locked_(work) {
  const lock=LockService.getScriptLock();
  check_(lock.tryLock(25000),'Aplikasi sedang sibuk. Coba lagi dengan formulir yang sama.');
  try { return work(); } finally { lock.releaseLock(); }
}
function setting_(db,k) { return get_(db,'Settings',k).value; }
function audit_(db,u,action,entity,detail) {
  put_(db,'Audit',{id:uid_(),actor:u.id,action,entity,detail:detail||'',stamp:stamp_()});
}
function number_(db,kind,date) {
  const id=kind+'-'+date.slice(0,7).replace('-',''), old=unique_(db.Counters,id);
  const last=old?old.last+1:1;
  put_(db,'Counters',{id,last});
  return id+'-'+String(last).padStart(5,'0');
}
function public_(row) {
  return Object.fromEntries(Object.entries(row).filter(([k])=>k!=='_row' && k!=='file'));
}
function digest_(value) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(value),Utilities.Charset.UTF_8));
}

function proyekTugasSaya_(db,u,p) {
  const outlet=outlet_(u,p.outlet), division=personalDivision_(db,u,outlet);
  must_(db,u,'task.update',{pic:u.id,division,outlet});
  const id=(u.roomId==='Finance'?'SELF/FINANCE/':'SELF/')+[u.id,division,outlet].map(encodeURIComponent).join('/');
  const start=day_(p.start), end=day_(p.end);
  check_(end>=start,'Tenggat mendahului tanggal mulai.');
  const project=unique_(db.Projects,id);
  if (!project) {
    put_(db,'ProjectMembers',{id:id+'|'+u.id,project:id,user:u.id});
    return put_(db,'Projects',{id,name:'Tugas mandiri · '+u.name,division,outlet,
      manager:u.id,start,end,status:'Aktif',version:1});
  }
  if (start<project.start || end>project.end) {
    put_(db,'Projects',{id,start:start<project.start?start:project.start,
      end:end>project.end?end:project.end,version:project.version+1});
  }
  return project;
}


// Fungsi khusus editor. Fungsi privat tidak tersedia melalui google.script.run.
// Gunakan salinan proyek uji. TIAP inisialisasi membuat spreadsheet dan folder uji BARU.
function startGoogleTests_(){
  const owner=Session.getActiveUser().getEmail().toLowerCase();check_(owner,'Identitas editor diperlukan.');
  const ss=SpreadsheetApp.create('UJI Buku Outlet '+stamp_());
  const folder=DriveApp.createFolder('UJI bukti '+ss.getId().slice(-8));
  const s={id:ss.getId(),folder:folder.getId(),owner,stage:0,live:true};
  privateFile_(DriveApp.getFileById(s.id));privateFile_(folder);
  PropertiesService.getScriptProperties().setProperty('TEST_RUN',JSON.stringify(s));
  console.log('Spreadsheet uji '+ss.getUrl()+' · lanjutkan nextGoogleTest_().');return s.id;
}
function nextGoogleTest_(){
  const props=PropertiesService.getScriptProperties(),s=JSON.parse(props.getProperty('TEST_RUN')||'null');
  check_(s && s.id!==props.getProperty('DATABASE'),'Mulai spreadsheet uji terpisah.');
  check_(s.owner===Session.getActiveUser().getEmail().toLowerCase(),'Akun penguji berbeda.');
  if(s.stage>=13){console.log('Seluruh 13 kelompok uji integrasi selesai.');return;}
  const result=testStage_(s,s.stage);s.stage++;
  props.setProperty('TEST_RUN',JSON.stringify(s));console.log('LULUS '+s.stage+'/13 · '+result);return result;
}
function testStage_(s,stage){
  const staff='U5',finance='U2',owner='U1';
  const a='OUT-01',jan='2024-01-10',feb='2024-02-10',march='2024-03-10';
  const assert=(ok,msg)=>check_(ok,'UJI GAGAL · '+msg);
  const fail=(fn,part)=>{let caught='';try{fn();}catch(e){caught=e.message;}assert(caught.includes(part),'penolakan mengandung '+part+'; diterima '+caught);};
  const read=(act,p={},who=finance)=>{if(s.live)Utilities.sleep(2200);return serve_(s.id,who,act,p,s.folder);};
  const send=(act,p,who=finance)=>read(act,{...p,requestId:p.requestId||uid_()},who);
  const make=(type,amount,extra={},who=finance)=>send('save',{outlet:a,date:jan,type,wallet:'BANK',memo:'Uji '+type,lines:[{amount,label:'Rincian'}],...extra},who);
  const submit=d=>send('submit',{id:d.id,version:d.version});
  const post=d=>send('post',{id:d.id,version:d.version});
  const book=(type,amt,extra)=>post(submit(make(type,amt,extra)));
  const filters={from:'2024-01-01',to:'2024-01-31',outlet:a};
  const report=(r,extra={})=>read('table',{...filters,report:r,...extra});
  const trial=()=>report('trial').rows;
  if(stage===0){
    const args=[s.id,s.owner,'Badan Usaha Uji','Asia/Jakarta',true];
    const first=installTables_(...args);
    assert(first.created.length===Object.keys(TABLES).length,'semua tab dibuat');
    const initial=load_(s.id),masterCount=initial.Accounts.length;
    assert(initial.Documents.length===0 && initial.Journals.length===0,'tanpa transaksi awal');
    assert(installTables_(...args).created.length===0,'setup ulang');
    assert(load_(s.id).Accounts.length===masterCount,'master tidak ganda');
    s.b='OUT-02';
    send('configure',{kind:'assignment',id:'U2-jabatan',user:finance,role:'Finance',division:'*',outlet:a,active:true},owner);
    send('configure',{kind:'assignment',user:'U4',role:'Finance',division:'*',outlet:s.b,active:true},owner);
    s.customer=send('party',{kind:'Customer',outlet:a,name:'Pelanggan Uji'}).id;
    s.supplier=send('party',{kind:'Supplier',outlet:a,name:'Pemasok Uji'}).id;
    return 'Setup ulang, master, lima peran, dua outlet';
  }
  if(stage===1){
    const d=make('INVOICE',1000000,{party:s.customer,due:'2024-01-30'});s.invoice=d.id;
    assert(report('journal').count===0,'draft nihil jurnal');
    const submitted=submit(d);assert(report('journal').count===0,'pengajuan nihil jurnal');
    const p={id:d.id,version:submitted.version,requestId:uid_()};
    const posted=send('post',p,finance),again=send('post',p,finance);
    assert(posted.journal===again.journal && post(submitted).journal===posted.journal,'retry dan klik baru mendapat jurnal sama');
    const entries=read('detail',{id:d.id}).entries;
    assert(entries.length===2 && entries.some(x=>x.account==='A1104' && x.debit===1000000) && entries.some(x=>x.account==='A4101' && x.credit===1000000),'jurnal invoice');
    const receipt=book('RECEIVE',0,{party:s.customer,lines:[{bill:d.id,amount:400000}]});
    const paid=read('detail',{id:receipt.id}).entries;
    assert(paid.some(x=>x.account==='A1102' && x.debit===400000) && paid.some(x=>x.account==='A1104' && x.credit===400000),'jurnal pembayaran');
    const t=report('trial'),balance=(k,col)=>t.rows.find(x=>x.code===k)[col];
    assert(balance('1102','ed')===400000 && balance('1104','ed')===600000 && balance('4101','ec')===1000000,'saldo per akun');
    assert(t.footer.ed===1000000 && t.footer.ec===1000000 && t.footer.debit===1400000 && t.footer.credit===1400000,'total akhir dan mutasi');
    [['A1102',400000],['A1104',600000],['A4101',1000000]].forEach(([account,n])=>assert(report('ledger',{account}).summary[1][1]===n,'buku besar '+account));
    return 'Invoice Rp1.000.000, bank Rp400.000, piutang Rp600.000, total akhir D/K Rp1.000.000';
  }
  if(stage===2){
    const d=make('OUT',0,{lines:[{category:'POWER',amount:750000}],memo:'=1+1'},finance);
    const r=submit(d);const returned=send('return',{id:d.id,version:r.version,reason:'Lengkapi bukti'},finance);
    const fixed=make('OUT',0,{id:d.id,version:returned.version,memo:'=1+1',lines:[{category:'POWER',amount:750000}]},finance);
    const posted=post(submit(fixed));const saved=read('detail',{id:posted.id});
    assert(saved.doc.memo==='=1+1' && saved.entries.some(l=>l.account==='A6101'&&l.debit===750000) && saved.entries.some(l=>l.account==='A1102'&&l.credit===750000),'listrik dan teks literal');
    const before=read('dashboard',filters);
    book('TRANSFER',80000,{wallet:'BANK',target:'CASH'});
    const after=read('dashboard',filters);
    assert(before.cash===after.cash && before.profit===after.profit && before.sales===after.sales && before.expense===after.expense,'transfer neto nol');
    return 'Perbaikan draft, debit Listrik/kredit Bank Rp750.000, transfer netral';
  }
  if(stage===3){
    const pay=()=>submit(make('RECEIVE',0,{date:feb,party:s.customer,lines:[{bill:s.invoice,amount:450000}]}));
    const first=pay(),second=pay();post(first);
    fail(()=>post(second),'melampaui sisa');
    const ar=report('ar'),later=report('ar',{to:'2024-02-29'});
    assert(ar.rows[0].balance===600000 && later.rows[0].balance===150000 && later.summary[2][1]===0,'umur historis dan kontrol');
    const rev=send('reverse',{id:first.id,version:read('detail',{id:first.id}).doc.version,date:march,reason:'Uji pembalik'});
    assert(read('detail',{id:rev.id}).doc.reverseOf===first.id && read('detail',{id:first.id}).doc.reversedBy===rev.id,'dua arah pembalikan');
    assert(report('ar',{to:'2024-02-29'}).rows[0].balance===150000 && report('ar',{to:'2024-03-31'}).rows[0].balance===600000,'pembalikan historis');
    return 'Dua pengajuan atas saldo sama, pembayaran parsial, pembalikan alokasi, umur historis';
  }
  if(stage===4){
    const b=make('IN',0,{outlet:s.b,lines:[{amount:100,category:'CAPITAL'}]},'U4');
    const img=send('upload',{id:b.id,version:b.version,...testFile_()},'U4');
    assert(read('evidence',{id:img.attachment},owner).name==='bukti.png','Owner berizin baca bukti keuangan');
    fail(()=>read('detail',{id:b.id},finance),'akses ditolak');fail(()=>read('evidence',{id:img.attachment},finance),'akses ditolak');
    fail(()=>read('csv',{...filters,outlet:s.b},finance),'akses ditolak');
    fail(()=>make('MANUAL',1,{},staff),'ditolak');fail(()=>make('MANUAL',1,{},owner),'ditolak');
    fail(()=>read('post',{id:b.id,version:1,requestId:uid_()},'U3'),'ditolak');
    return 'Unduh bukti, akses langsung lintas outlet, ekspor, laporan, Owner, HR, staf ditolak menulis jurnal';
  }
  if(stage===5){
    const pos={source:'POS-010',lines:[{account:'CASH',amount:250},{account:'BANK',amount:250},{account:'QR',amount:500}]};
    book('POS',0,pos);fail(()=>make('POS',0,pos),'sudah tercatat');
    const before=read('dashboard',filters);
    book('QRIS',0,{lines:[{amount:500,debit:10}]});
    const after=read('dashboard',filters),t=trial();
    assert(after.sales===before.sales && after.expense===before.expense+10 && after.cash===before.cash+490 && t.find(x=>x.code==='1103').end===0,'QRIS bruto-neto');
    fail(()=>make('MANUAL',0,{lines:[{account:'A1104',debit:1},{account:'A3101',credit:1}]}),'akun kontrol');
    fail(()=>make('MANUAL',0,{lines:[{account:'A5101',debit:50},{account:'A1105',credit:40}]}),'seimbang');
    book('MANUAL',0,{lines:[{account:'A5101',debit:50},{account:'A1105',credit:50}]});
    return 'Rekap POS unik, pencairan QRIS, pengakuan HPP dan validasi jurnal';
  }
  if(stage===6){
    const open=book('OPEN_AP',300,{due:'2024-02-01',party:s.supplier});
    const bill=book('BILL',0,{due:'2024-02-02',party:s.supplier,lines:[{category:'STOCK',amount:900}]});
    book('PAY',0,{party:s.supplier,lines:[{bill:open.id,amount:200},{bill:bill.id,amount:400}]});
    const ap=report('ap');assert(ap.footer.balance===600 && ap.summary[2][1]===0,'utang awal dan multi alokasi');
    const opening=book('OPEN_AR',120,{due:'2024-01-31',party:s.customer});
    assert(report('ar').summary[2][1]===0,'saldo awal piutang');
    const rev=send('reverse',{id:opening.id,version:opening.version,date:'2024-02-01',reason:'Koreksi saldo awal'});
    assert(report('ar').rows.some(r=>r.doc===opening.id) && !report('ar',{to:'2024-02-29'}).rows.some(r=>r.doc===opening.id),'tagihan dibalik pada tanggal efektif');
    assert(read('detail',{id:rev.id}).entries.length===2,'jurnal pembalik saldo awal');
    assert(report('balance').summary[3][1]===0,'persamaan neraca');
    return 'Saldo awal per tagihan, multi-alokasi dan rekonsiliasi neraca';
  }
  if(stage===7){
    send('close',{outlet:a,month:'2024-01'},finance);
    fail(()=>make('IN',0,{lines:[{category:'SALES',amount:1}]}),'dikunci');
    fail(()=>send('reverse',{id:s.invoice,version:read('detail',{id:s.invoice}).doc.version,date:jan,reason:'Uji'}),'dikunci');
    fail(()=>make('IN',0,{date:'2023-12-01',lines:[{category:'SALES',amount:1}]}),'dikunci');
    const before=load_(s.id).Journals.length;installTables_(s.id,s.owner,'Badan Usaha Uji','Asia/Jakarta',true);
    assert(load_(s.id).Journals.length===before,'setup mempertahankan data');
    return 'Kunci periode per outlet, tanggal mundur, pembalikan ditolak, setup pascatransaksi';
  }
  if(stage===11){
    const date=financeToday_(load_(s.id)),outlet='OUT-01',number='OTA-'+s.id.slice(-8);
    const r=send('otaPlan',{outlet,date,expected:date,number,customer:'Tamu pengujian',gross:1000000,
      shares:[{kind:'Vila',name:'Vila uji',amount:800000,delay:3},{kind:'Merchant',name:'Add-on uji',amount:50000,delay:2}]});
    const booking=r.id,detail=()=>read('otaDetail',{booking});
    assert(detail().received===0,'reservasi tanpa penerimaan');
    const pay=(amount,reference)=>send('otaInstallment',{booking,version:detail().booking.version,date,amount,wallet:'MONETA',reference});
    pay(400000,'DP-'+number);fail(()=>pay(700000,'X-'+number),'sisa');pay(600000,'FULL-'+number);
    send('otaCheckout',{booking,version:detail().booking.version,date});
    const data=detail();assert(data.commission===150000 && data.shares[0].due===otaDue_(date,3),'komisi dan H+3');
    s.testBooking=booking;s.testReceipt='DP-'+number;s.testDate=date;return 'Booking, DP, pelunasan, hak vila/merchant dan H+3';
  }
  if(stage===12){
    const outlet='OUT-01',date=s.testDate,reference=s.testReceipt;
    const row=send('bankRecord',{outlet,date,wallet:'MONETA',direction:'Masuk',amount:400000,reference});
    const info=read('bankReview',{statement:row.id}),line=info.candidates.find(l=>l.memo.includes(reference));
    assert(line,'jurnal pembayaran ditemukan');send('bankMatch',{statement:row.id,line:line.id});
    assert(read('bankReview',{statement:row.id}).row.line===line.id,'mutasi cocok');
    fail(()=>read('bankReview',{statement:row.id},'U5'),'ditolak');
    return 'Rekonsiliasi bank, transaksi tunggal dan pembatasan akses';
  }
  if(stage>=8)return testWorkStage_(s,stage,read,send,assert,fail);

}
function testFile_(){return {mime:'image/png',name:'bukti.png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKNsAAAAASUVORK5CYII='};}
function testWorkStage_(s,stage,read,send,assert,fail){
  const st='U5',hr='U3',head='U4',finance='U2',outlet='OUT-01',owner='U1';
  if(stage===8){
    const m=send('clockIn',{outlet},st);assert(send('clockIn',{outlet},st).id===m.id,'absen ganda');
    const before=read('workDetail',{kind:'attendance',id:m.id},st).row;
    fail(()=>send('correct',{id:m.id,start:before.actualIn,end:before.actualIn},st),'ditutup');
    fail(()=>send('startOvertime',{id:m.id},finance),'ditolak');
    send('clockOut',{id:m.id},st);
    const after=read('workDetail',{kind:'attendance',id:m.id},st).row;
    assert(after.originalIn===before.originalIn && after.actualOut===after.originalOut && after.overtimeMinutes===0,'pulang biasa memakai jam asli');
    return 'Absensi ganda, pembatasan akses dan pulang biasa tanpa lembur';
  }
  if(stage===9){
    const project=send('projectSave',{name:'Promosi Bali',division:'MKT',outlet,start:'2024-04-01',end:'2024-04-30',manager:head,members:[st],status:'Aktif'},head).id;
    const t=send('taskSave',{name:'Siapkan materi promosi outlet Bali',project,pic:st,start:'2024-04-10',end:'2024-04-15',priority:'Tinggi'},head).id;
    send('taskUpdate',{id:t,version:1,work:'Draft selesai, menunggu foto produk',obstacle:'Foto belum tersedia',status:'Terkendala'},st);
    assert(read('overview',{view:'Kepala'},head).blocked===1,'kendala di dashboard kepala');
    send('comment',{id:t,body:'Foto produk akan dikirim.'},head);
    send('taskUpdate',{id:t,version:2,work:'Materi final tersedia',status:'Selesai',file:testFile_()},st);
    const detail=read('workDetail',{kind:'task',id:t},st);
    assert(detail.history.length===3&&detail.row.status==='Selesai'&&detail.files.length===1,'riwayat dan hasil kerja');
    assert(read('workList',{kind:'tasks',from:'2024-04-12',to:'2024-04-13'},st).count===1,'rentang kalender beririsan');
    fail(()=>read('workFile',{id:detail.files[0].id},'U6'),'akses ditolak');s.task=t;s.project=project;
    return 'Proyek → tugas → dua update → komentar, hasil terlampir dan rentang kalender';
  }
  const form={user:'U6',outlet,date:'2024-04-12',purpose:'Transportasi materi promosi',task:s.task,project:s.project,
    lines:[{date:'2024-04-12',category:'TRANSPORT',amount:150000,note:'Transportasi'}],file:testFile_()};
  const c=send('claimSave',form,st),get=()=>read('workDetail',{kind:'claim',id:c.id},st);
  assert(get().row.user===st,'identitas pemilik dari sesi');
  const file=get().files[0].id;fail(()=>read('workDetail',{kind:'claim',id:c.id},'U6'),'akses ditolak');fail(()=>read('workFile',{id:file},'U6'),'akses ditolak');
  send('claimSubmit',{id:c.id,version:c.version},st);
  const before=load_(s.id).Journals.length;send('claimReview',{id:c.id,version:get().row.version,decision:'Disetujui HR'},hr);
  assert(get().row.status==='Menunggu Pembukuan'&&load_(s.id).Journals.length===before,'HR tidak menjurnal');
  const bookedToday=get().row.date;
  const f={from:bookedToday,to:bookedToday,outlet,report:'trial'};
  const mutation=(code)=>{const r=read('table',f,finance).rows.find(x=>x.code===code);return r.debit-r.credit;};
  const exp0=mutation('6104'),bank0=mutation('1102');
  const p={id:c.id,version:get().row.version,date:bookedToday,requestId:uid_()};
  const acc=send('claimAccrue',p,finance);assert(send('claimAccrue',p,finance).doc===acc.doc,'retry pembukuan klaim');
  assert(mutation('6104')===exp0+150000&&mutation('2102')===-150000,'beban dan kewajiban');
  send('claimPay',{id:c.id,version:get().row.version,date:bookedToday,wallet:'BANK',reference:'UJI-TRF'},finance);
  assert(get().row.status==='Dibayar'&&mutation('2102')===0&&mutation('1102')===bank0-150000&&mutation('6104')===exp0+150000,'utang lunas, beban sekali');
  assert(read('workFile',{id:file},finance).name==='bukti.png','bukti sama tersedia untuk Finance');
  return 'Reimburse Rp150.000, persetujuan HR tanpa jurnal, pengakuan beban, pembayaran dan bukti terjaga';
}

function testStaffSeed_(){
  const names=['owner.demo','finance.demo','hr.demo','kepala.marketing','staf.marketing','staf.operasional'],users=names.map((username,i)=>({id:'U'+(i+1),username,name:['Owner Demo','Finance Demo','HR Demo','Kepala Marketing','Staf Marketing','Staf Operasional'][i],active:true,authVersion:1}));
  const division=['PUSAT','PUSAT','PUSAT','MKT','MKT','OPS'],extra=['Owner','Finance','HR','Kepala','',''];
  const assignments=[];
  users.forEach((u,i)=>{
    assignments.push({id:u.id+'-personal',user:u.id,role:'Karyawan',division:division[i],outlet:i===5?'OUT-02':'OUT-01',active:true});
    if(extra[i])assignments.push({id:u.id+'-jabatan',user:u.id,role:extra[i],division:i===3?'MKT':'*',outlet:'*',active:true});
  });
  return {Users:users,Employees:users.map((u,i)=>({id:u.id,user:u.id,division:division[i]})),Assignments:assignments};
}
