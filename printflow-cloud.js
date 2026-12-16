(async () => {
const V = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';

// شاشة الدخول
const gate = document.createElement('div');
gate.style.cssText = 'position:fixed;inset:0;z-index:5000;background:#f1f5f9;display:flex;align-items:center;justify-content:center;padding:20px';
gate.innerHTML = `<div class="card" style="width:100%;max-width:340px">
  <h2>🖨️ دخول المطبعة</h2>
  <label>الإيميل</label><input id="lgEmail" type="email" dir="ltr">
  <label>كلمة السر</label><input id="lgPass" type="password" dir="ltr">
  <button id="lgBtn" class="btn btn-primary" style="margin-top:12px" disabled>دخول</button>
  <p id="lgMsg">جاري الاتصال...</p></div>`;
document.body.appendChild(gate);
const $ = id => document.getElementById(id);

try {
  const [{ initializeApp }, A, F] = await Promise.all([import(V + 'app.js'), import(V + 'auth.js'), import(V + 'firestore.js')]);
  const app = initializeApp({
    apiKey: "AIzaSyDV_vVmc2Z-F-oVecAcqvgE1TUL63gg0wc",
    authDomain: "printflow-dz.firebaseapp.com",
    projectId: "printflow-dz",
    appId: "1:585455902305:web:bca8fa47e1a5c174dfd420"
  });
  const auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() });
  const ref = F.doc(db, 'shop', 'main');
  const keys = ['settings', 'products', 'orders', 'payments', 'expenses'];
  const local = () => JSON.stringify(Object.fromEntries(keys.map(k => [k, JSON.parse(localStorage.getItem('pf_' + k))])));
  let ready = false, stop, timer;

  const push = data => F.setDoc(ref, { data }).catch(() => alert('⛔ لم يتم الحفظ على السحابة!'));
  const baseSave = window.saveAll;
  window.saveAll = () => { baseSave(); if (ready) push(local()); };

  // استقبال تغييرات الأجهزة الأخرى
  function apply(data) {
    clearTimeout(timer);
    if (document.querySelector('.modal.open')) { timer = setTimeout(() => apply(data), 2000); return; }
    Object.entries(JSON.parse(data)).forEach(([k, v]) => localStorage.setItem('pf_' + k, JSON.stringify(v)));
    location.reload();
  }

  $('lgBtn').onclick = () => {
    const email = $('lgEmail').value.trim();
    A.signInWithEmailAndPassword(auth, email, $('lgPass').value)
      .catch(() => $('lgMsg').textContent = 'الإيميل أو كلمة السر خطأ، أو لا يوجد اتصال.');
  };

  A.onAuthStateChanged(auth, user => {
    if (stop) stop();
    ready = false;
    gate.style.display = 'flex';
    $('lgBtn').disabled = !!user;
    $('lgMsg').textContent = user ? 'جاري تحميل البيانات...' : '';
    if (!user) return;
    stop = F.onSnapshot(ref, { includeMetadataChanges: true }, snap => {
      if (snap.metadata.hasPendingWrites) return;
      if (!snap.exists()) {
        if (snap.metadata.fromCache) return;
        // أول تشغيل: بدون طلبيات وهمية
        const fresh = JSON.stringify({ settings, products: JSON.parse(localStorage.getItem('pf_products')), orders: [], payments: [], expenses: [] });
        push(fresh); apply(fresh); return;
      }
      const data = snap.data().data;
      if (data !== local()) return apply(data);
      ready = true;
      gate.style.display = 'none';
    }, () => $('lgMsg').textContent = 'هذا الحساب غير مسموح له. راجع قواعد Firestore.');
  });

  document.querySelector('nav').insertAdjacentHTML('beforeend', '<button id="lgOut">🚪 خروج</button>');
  $('lgOut').onclick = () => A.signOut(auth).then(() => location.reload());
  document.querySelector('[onclick="resetDemoData()"]')?.remove();
} catch (e) {
  $('lgMsg').textContent = 'تعذر الاتصال. تحقق من الإنترنت ثم أعد فتح الصفحة.';
}
})();
