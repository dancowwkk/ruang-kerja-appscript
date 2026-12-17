import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';

let auth;
const provider = new GoogleAuthProvider();
provider.setCustomParameters({prompt:'select_account'});

async function observe(changed) {
  const r = await fetch('/__/firebase/init.json', {cache:'no-store'});
  if (!r.ok) throw Error('Konfigurasi Firebase Hosting belum tersedia.');
  const config = await r.json();
  if (!config.apiKey || !config.authDomain || !config.projectId)
    throw Error('Daftarkan Web App di proyek Firebase Hosting ini.');
  auth = getAuth(initializeApp(config));
  return onAuthStateChanged(auth, user => changed(user?.uid || ''));
}

async function signIn() {
  if (!auth) throw Error('Muat ulang halaman untuk menyambung ke Firebase.');
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user.uid;
  } catch (error) {
    const msg = {
      'auth/popup-closed-by-user':'Pemilihan akun dibatalkan.',
      'auth/popup-blocked':'Izinkan pop-up untuk situs ini lalu klik Masuk dengan Google.',
      'auth/unauthorized-domain':'Master perlu mendaftarkan domain ini di Firebase Authentication.',
      'auth/operation-not-allowed':'Master perlu mengaktifkan penyedia Google di Firebase Authentication.'
    };
    throw Error(msg[error.code] || 'Google belum bisa dihubungi. Periksa koneksi lalu coba lagi.');
  }
}

async function call(action, payload, expectedUser, room) {
  const user = auth?.currentUser;
  if (!user || user.uid !== expectedUser) throw Error('SESI: Akun berubah. Masuk kembali.');
  const token = await user.getIdToken();
  if (auth.currentUser?.uid !== expectedUser) throw Error('SESI: Akun berubah. Masuk kembali.');
  let response;
  try {
    response = await fetch('/api/rpc', {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+token},
      body:JSON.stringify({action,payload,room}), cache:'no-store', credentials:'omit'});
  } catch {throw Error('Koneksi terputus. Coba simpan lagi dengan isian yang sama.');}
  if (!response.headers.get('content-type')?.includes('application/json'))
    throw Error('Server belum menjawab. Coba lagi dengan isian yang sama.');
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Permintaan belum berhasil.');
  if (auth.currentUser?.uid !== expectedUser) throw Error('SESI: Akun berubah. Masuk kembali.');
  return result.data;
}

window.rkFirebase = { observe, signIn, signOut:() => signOut(auth), call };

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
