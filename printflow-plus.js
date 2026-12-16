(() => {
const read = k => JSON.parse(localStorage.getItem(k));
let firstRun = !read('pf_payments');
let payments = read('pf_payments') || [];
let expenses = read('pf_expenses') || [];
const $ = id => document.getElementById(id);

// تاريخ محلي بدل UTC
getToday = (offset = 0) => {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// حماية من إدخال أكواد HTML
const safe = s => s.replace(/[<>"'`]/g, c => ({'<':'‹','>':'›','"':'”',"'":'’','`':'’'}[c]));
function clean(o) {
  for (const k in o) {
    if (typeof o[k] === 'string') o[k] = safe(o[k]);
    else if (o[k] && typeof o[k] === 'object') clean(o[k]);
  }
}

// تسجيل كل تغيير في المدفوعات داخل الصندوق
function sync() {
  payments.forEach(p => { if (!orders.some(o => o.id === p.orderId)) p.orderId = null; });
  orders.forEach(o => {
    const paid = payments.filter(p => p.orderId === o.id).reduce((s, p) => s + p.amount, 0);
    const diff = (Number(o.advance) || 0) - paid;
    if (diff) payments.push({ orderId: o.id, client: o.client, amount: diff, date: firstRun ? '' : getToday() });
  });
  firstRun = false;
  localStorage.setItem('pf_payments', JSON.stringify(payments));
  localStorage.setItem('pf_expenses', JSON.stringify(expenses));
}
const baseSave = saveAll;
saveAll = () => { [settings, products, orders, payments, expenses].forEach(clean); sync(); baseSave(); };

// إصلاح الشرائح: لا تدفع أكثر من ثمن الشريحة الأكبر
const basePrice = calculateOrderPrice;
calculateOrderPrice = (prod, qty, w, h, sides, fin, disc) => {
  let base = basePrice(prod, qty, w, h, 'recto', 0, 0);
  if (prod && prod.type === 'tiers') (prod.tiers || '').split(',').forEach(t => {
    const [q, price] = t.split(':').map(Number);
    if (q >= qty && price) base = Math.min(base, price);
  });
  if (prod && sides === 'recto_verso') base += Math.round(base * (prod.versoPct || 0) / 100);
  return Math.max(0, base + Number(fin || 0) - Number(disc || 0));
};

// الطلبية القديمة تحتفظ بسعرها ما لم تتغير مواصفاتها
const editing = () => orders.find(o => o.id === Number($('ordId').value));
const changed = o => [['productId','ordProduct'],['qty','ordQty'],['width','ordWidth'],['height','ordHeight'],['sides','ordSides'],['finitionCost','ordFinitionCost'],['discount','ordDiscount']]
  .some(([k, id]) => String(o[k] || 0) !== String($(id).value || 0));
const baseCalc = calcPrice;
calcPrice = () => {
  let total = baseCalc();
  const o = editing();
  if (o && !changed(o)) {
    total = o.total;
    $('showTotal').innerText = money(total);
    $('showRest').innerText = money(Math.max(0, total - $('ordAdvance').value));
  }
  return total;
};

// قفل BAT والمدفوعات
const baseSaveOrder = saveOrder;
saveOrder = () => {
  const o = editing();
  if (o && o.batApproved && (changed(o) || o.finition !== $('ordFinition').value.trim()) && $('ordBatApproved').checked) {
    if (!confirm('تغيرت المواصفات. هل وافق الزبون على BAT الجديد؟')) return;
  }
  const bat = $('ordBatSent').checked && $('ordBatApproved').checked && $('ordBatName').value.trim();
  if ($('ordStatus').value !== 'wait' && !bat) return alert('⛔ لا طباعة ولا تسليم بدون موافقة BAT بالاسم.');
  if (Number($('ordAdvance').value) > calcPrice()) return alert('المبلغ المدفوع أكبر من الإجمالي.');
  baseSaveOrder();
};

window.pay = id => {
  const o = orders.find(x => x.id === id), rest = o.total - o.advance;
  if (rest <= 0) return alert('الطلبية مدفوعة بالكامل.');
  const v = Number(prompt('المبلغ المقبوض (الباقي ' + money(rest) + ')', rest));
  if (v > 0 && v <= rest) { o.advance += v; saveAll(); }
};

window.addExpense = () => {
  const label = $('expLabel').value.trim(), amount = Number($('expAmount').value);
  if (!label || !(amount > 0)) return alert('أدخل البيان والمبلغ.');
  expenses.push({ label, amount, date: getToday() });
  $('expLabel').value = $('expAmount').value = '';
  saveAll();
};

// تبويب الصندوق والزبائن
document.querySelector('nav').insertAdjacentHTML('beforeend', `<button onclick="showTab('cash', this)">💰 الصندوق والزبائن</button>`);
document.querySelector('.container').insertAdjacentHTML('beforeend', `
<div id="cash" class="section">
  <div class="card"><div class="card-header"><h2>💰 الصندوق</h2>
    <select id="period" style="width:160px"><option value="day">اليوم</option><option value="month">هذا الشهر</option><option value="all">الكل</option></select></div>
    <div id="cashSum" class="stats-grid"></div>
    <div class="form-grid"><input id="expLabel" placeholder="مصروف: ورق، حبر، كهرباء..."><input id="expAmount" type="number" placeholder="المبلغ">
    <button class="btn btn-warning" onclick="addExpense()">+ تسجيل مصروف</button></div>
    <div class="table-wrap"><table id="moves"></table></div></div>
  <div class="card"><div class="card-header"><h2>👥 الزبائن والديون</h2></div><div class="table-wrap"><table id="clients"></table></div></div>
</div>`);

function renderCash() {
  const p = $('period').value, today = getToday();
  const inP = x => p === 'all' || (p === 'day' ? x.date === today : x.date.startsWith(today.slice(0, 7)));
  const ins = payments.filter(inP), outs = expenses.filter(inP);
  const sum = a => a.reduce((s, x) => s + x.amount, 0);
  $('cashSum').innerHTML = [['المقبوضات', sum(ins)], ['المصاريف', sum(outs)], ['الصافي', sum(ins) - sum(outs)]]
    .map(([t, v]) => `<div class="stat-card"><span>${t}</span><strong>${money(v)}</strong></div>`).join('');
  const rows = [...ins.map(x => [x.date, x.client, x.amount]), ...outs.map(x => [x.date, x.label, -x.amount])]
    .sort((a, b) => b[0].localeCompare(a[0]));
  $('moves').innerHTML = '<tr><th>التاريخ</th><th>البيان</th><th>المبلغ</th></tr>' +
    rows.map(r => `<tr><td>${r[0] || 'رصيد سابق'}</td><td>${r[1]}</td><td dir="ltr">${money(r[2])}</td></tr>`).join('');
  const c = {};
  orders.forEach(o => {
    const x = c[o.client] ||= { phone: o.phone, n: 0, total: 0, rest: 0 };
    x.n++; x.total += o.total; x.rest += Math.max(0, o.total - o.advance);
  });
  $('clients').innerHTML = '<tr><th>الزبون</th><th>الهاتف</th><th>الطلبيات</th><th>المجموع</th><th>الدين</th></tr>' +
    Object.entries(c).sort((a, b) => b[1].rest - a[1].rest)
    .map(([n, x]) => `<tr><td>${n}</td><td>${x.phone || ''}</td><td>${x.n}</td><td>${money(x.total)}</td><td>${money(x.rest)}</td></tr>`).join('');
}
$('period').onchange = renderCash;

const baseOrders = renderOrders;
renderOrders = () => {
  baseOrders();
  document.querySelectorAll('#ordersTable tr').forEach(tr => {
    const id = Number(tr.cells[0].textContent.replace('#', ''));
    tr.lastElementChild.insertAdjacentHTML('afterbegin', `<button class="btn btn-success btn-sm" onclick="pay(${id})" title="قبض دفعة">💵</button> `);
  });
};

const baseBoard = renderWorkshop;
renderWorkshop = () => {
  baseBoard();
  const col = $('workshopBoard').children[1];
  col.querySelectorAll('.ticket.late').forEach(t => t.remove());
  col.querySelector('h3').textContent = `🖨️ قيد الطباعة والتشطيب (${col.querySelectorAll('.ticket').length})`;
};

const baseAll = renderAll;
renderAll = () => { baseAll(); renderCash(); };

// النسخ الاحتياطي يشمل الصندوق والمصاريف
exportData = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ settings, products, orders, payments, expenses })], { type: 'application/json' }));
  a.download = `printflow-backup-${getToday()}.json`;
  a.click();
};
importData = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(d.orders) || !Array.isArray(d.products)) throw 0;
    settings = d.settings || settings; products = d.products; orders = d.orders;
    payments = d.payments || []; expenses = d.expenses || []; firstRun = !d.payments;
    saveAll(); alert('تم الاستيراد.');
  } catch { alert('ملف غير صالح!'); }
  e.target.value = '';
};
const baseClear = clearAllData;
clearAllData = () => {
  baseClear();
  if (!orders.length && !products.length) { payments = []; expenses = []; saveAll(); }
};
resetDemoData = () => {
  if (!confirm('ستُستعاد البيانات التجريبية ويُمسح الصندوق والمصاريف. متابعة؟')) return;
  payments = []; expenses = []; firstRun = true;
  settings = { ...defaultSettings };
  products = structuredClone(defaultProducts);
  orders = structuredClone(defaultOrders);
  saveAll();
};

saveAll();
})();
