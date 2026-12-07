// jsdom test suite for the liquidation ("تسييل / بيع") feature, 4 Dec 2026.
// Design (user-approved, refined twice):
// - Every asset item (not debts, not already-sold) gets a "تسييل" action.
// - The sale form asks "تحب تضيف مبلغ التسييل / البيع للمدخرات كمبالغ نقدية؟"
//   (نعم/لا, hawl-question style) + sale amount (prefilled with the current
//   value) + sale date (dropdowns, default today). Under the question a note
//   explains: نعم adds the amount to savings as cash and its hawl STARTS
//   from the cash-entry date (the sale date); لا interrupts the hawl of
//   that item. (Corrected 4 Dec 2026: the first build kept the ORIGINAL
//   ownedDate so the hawl continued — Mohamed corrected that the proceeds
//   entering as cash start a NEW hawl from the sale date.)
// - On confirm the item stays visible struck-through with a "مبيع" badge and
//   exits the hawl and zakat calculation entirely. If نعم and an amount was
//   entered, a cash entry "تسييل: <name>" is created with the SALE date as
//   its ownedDate (new hawl from cash entry — pending, not due). نعم with
//   an empty amount = sold only.
// - "إلغاء البيع" restores the item and removes the linked cash entry, but
//   only if that cash entry is still exactly as created (not deleted/edited/
//   liquidated itself); otherwise it only unmarks the item and says so.
// Drives the REAL rendered DOM and the page's own calc()/state.
const fs = require('fs');
const { bootApp, ev, $, click, setInput, setSelect, text, check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window, basis) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'gold',nisabBasis:'${basis || 'gold'}',goldPrice:'',grams:'85',manualNisab:'',hawlStart:'2025-06-15'};
    S.assets=[]; S.pays=[]; S.incomes=[];
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',totalBalance:''};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',totalBalance:''};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.sellId=null; S.sellForm={addCash:true,amount:'',date:today(),datePick:null}; S.sellErr=''; S.sellMsg=''; S.tab='sum'; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function approx(a, b) { return Math.abs(a - b) < 0.01; }
function assets(window) { return JSON.parse(ev(window, 'JSON.stringify(S.assets)')); }
function setRadio(window, document, name, value) {
  const el = document.querySelector(`input[name="${name}"][value="${value}"]`);
  if (!el) throw new Error('missing radio: ' + name + '=' + value);
  el.checked = true;
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');

  // Live-ish rates: gold 3766.67 USD/oz, silver 46.4855 USD/oz, EGP 48 per USD.
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  const g24 = ev(window, 'goldGram(24)');
  const goldNisab = g24 * 85;
  const gold100 = 100 * g24;
  const todayIso = ev(window, 'today()');
  console.log('gold gram 24k =', g24, '| gold nisab (85g) =', goldNisab, '| 100g =', gold100, '| today =', todayIso);

  // ============ L1. LIQUIDATE GOLD, نعم + AMOUNT ============
  console.log('\n-- L1. liquidate gold item, نعم + 500,000 --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'g1',kind:'gold',name:'سبيكة',grams:100,karat:24,ownedDate:'2025-06-15',goldPurpose:'save'}]; render();`);
  let c = calc(window);
  check('L1a before: 100g gold due (hawl complete)', approx(c.zakatable, gold100) && c.due > 0 && approx(c.due, gold100 * 0.025), JSON.stringify(c));
  click(document, '[data-tab="sav"]');
  check('L1b تسييل button exists on the gold item', !!document.querySelector('[data-sellask="ast:g1"]'));
  click(document, '[data-sellask="ast:g1"]');
  const formText = document.body.textContent || '';
  check('L1c sell form asks the نعم/لا cash question', /تحب تضيف مبلغ التسييل \/ البيع للمدخرات كمبالغ نقدية؟/.test(formText));
  check('L1c sell form note: نعم hawl starts from cash-entry date, لا interrupts the hawl of the item', /بيبتدي من تاريخ دخوله كاش/.test(formText) && /فحول البند ده بينقطع/.test(formText), formText.slice(0, 900));
  check('L1c نعم is the default choice', !!document.querySelector('input[name="sell_addCash"][value="yes"]') && document.querySelector('input[name="sell_addCash"][value="yes"]').checked);
  const prefilled = document.querySelector('#sell_amount') ? document.querySelector('#sell_amount').value : null;
  check('L1c amount prefilled with the item current value', prefilled !== null && approx(parseFloat(prefilled), gold100), 'prefilled=' + prefilled + ' expected~' + gold100);
  check('L1c sale date defaults to today', document.querySelector('#sell_date') ? document.querySelector('#sell_date').value === todayIso : false);
  setInput(window, document, '#sell_amount', '500000');
  click(document, '#sell_confirm');
  let a = assets(window);
  const gold = a.find(x => x.id === 'g1');
  check('L1d gold item marked sold with date + amount + cash link', gold && gold.sold === true && gold.soldDate === todayIso && gold.soldAmount === 500000 && !!gold.soldCashId, JSON.stringify(gold));
  const cash = a.find(x => x.id === (gold && gold.soldCashId));
  check('L1d cash entry created from the sale', !!cash && cash.kind === 'cash' && cash.name === 'تسييل: سبيكة' && cash.amount === 500000 && cash.ccy === 'EGP', JSON.stringify(cash));
  check('L1d cash entry takes the SALE date as ownedDate (new hawl from cash entry)', !!cash && cash.ownedDate === todayIso, JSON.stringify(cash));
  c = calc(window);
  check('L1e sold gold excluded; cash PENDING 12,500 (new hawl from sale date), due 0', approx(c.zakatable, 500000) && c.due === 0 && c.pending === 12500 && c.pendingTotal === 12500 && c.hawlState === 'pending' && c.nodate === 0, JSON.stringify(c));
  check('L1e summary shows the pending callout (الحول لم يكتمل بعد)', /الحول لم يكتمل بعد/.test(document.body.textContent || '') && c.pending === 12500);
  const entry = document.querySelector('.entry.sold');
  check('L1f sold entry is struck-through with مبيع badge', !!entry && !!entry.querySelector('.strike') && /مبيع/.test(entry.textContent || ''));
  check('L1f sold entry shows sale date + amount', !!entry && /مبلغ البيع/.test(entry.textContent || '') && /500,000|500000/.test(entry.textContent || ''), entry ? entry.textContent : 'no sold entry');
  check('L1f no second تسييل action on a sold item', !document.querySelector('[data-sellask="ast:g1"]'));
  check('L1f no تعديل button on a sold item', !document.querySelector('[data-editask="ast:g1"]'));
  check('L1f إلغاء البيع action exists on a sold item', !!document.querySelector('[data-unsell="ast:g1"]'));

  // ============ L2. LIQUIDATE WITH لا ============
  console.log('\n-- L2. liquidate cash, choose لا --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'c1',kind:'cash',name:'حساب بنكي',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('L2a before: 600,000 due 15,000', c.due === 15000, JSON.stringify(c));
  click(document, '[data-tab="sav"]');
  click(document, '[data-sellask="ast:c1"]');
  setRadio(window, document, 'sell_addCash', 'no');
  check('L2b amount field hidden when لا is chosen', !document.querySelector('#sell_amount'));
  click(document, '#sell_confirm');
  a = assets(window);
  check('L2c item marked sold, no cash created', a.length === 1 && a[0].sold === true && a[0].soldAmount == null && !a[0].soldCashId, JSON.stringify(a));
  c = calc(window);
  check('L2c sold cash exits all figures (zakatable 0, due 0)', c.zakatable === 0 && c.due === 0 && c.net === 0 && c.exempt === 0, JSON.stringify(c));
  check('L2c sold entry shows بدون مبلغ بيع', /بدون مبلغ بيع/.test(document.body.textContent || ''));

  // ============ L3. نعم + EMPTY AMOUNT = SOLD ONLY ============
  console.log('\n-- L3. نعم with empty amount = sold only --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'i1',kind:'invest',name:'أسهم',amount:400000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'trade'}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-sellask="ast:i1"]');
  check('L3a amount prefilled with 400,000', document.querySelector('#sell_amount') && approx(parseFloat(document.querySelector('#sell_amount').value), 400000));
  setInput(window, document, '#sell_amount', '');
  click(document, '#sell_confirm');
  a = assets(window);
  check('L3b نعم + empty amount: sold only, no cash entry', a.length === 1 && a[0].sold === true && !a[0].soldCashId, JSON.stringify(a));
  c = calc(window);
  check('L3b invest excluded from figures', c.zakatable === 0 && c.due === 0, JSON.stringify(c));

  // ============ L4. UNDO RESTORES + REMOVES LINKED CASH ============
  console.log('\n-- L4. undo sale restores item, removes linked cash --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'g1',kind:'gold',name:'سبيكة',grams:100,karat:24,ownedDate:'2025-06-15',goldPurpose:'save'}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-sellask="ast:g1"]');
  setInput(window, document, '#sell_amount', '500000');
  click(document, '#sell_confirm');
  check('L4a setup: sold + cash created', assets(window).length === 2);
  click(document, '[data-unsell="ast:g1"]');
  a = assets(window);
  check('L4b undo: item restored, linked cash removed', a.length === 1 && a[0].id === 'g1' && !a[0].sold && !a[0].soldDate && !a[0].soldCashId, JSON.stringify(a));
  c = calc(window);
  check('L4b undo: figures back to gold due', approx(c.zakatable, gold100) && approx(c.due, gold100 * 0.025), JSON.stringify(c));
  check('L4b undo message says the cash was removed', /اتمسح مبلغ التسييل/.test(document.body.textContent || ''));
  check('L4b after undo the item has تسييل again', !!document.querySelector('[data-sellask="ast:g1"]'));

  // ============ L5. UNDO AFTER CASH DELETED MANUALLY ============
  console.log('\n-- L5. undo after the cash entry was deleted manually --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'g1',kind:'gold',name:'سبيكة',grams:100,karat:24,ownedDate:'2025-06-15',goldPurpose:'save'}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-sellask="ast:g1"]');
  setInput(window, document, '#sell_amount', '500000');
  click(document, '#sell_confirm');
  const cashId = JSON.parse(ev(window, 'JSON.stringify(S.assets)')).find(x => x.kind === 'cash').id;
  click(document, '[data-delask="ast:' + cashId + '"]');
  click(document, '[data-delgo="ast:' + cashId + '"]');
  check('L5a cash entry deleted manually first', assets(window).length === 1 && assets(window)[0].id === 'g1');
  click(document, '[data-unsell="ast:g1"]');
  a = assets(window);
  check('L5b undo only unmarks the item (nothing else to delete)', a.length === 1 && a[0].id === 'g1' && !a[0].sold, JSON.stringify(a));
  check('L5b undo message says the cash was already changed/deleted', /اتعدّل أو اتمسح/.test(document.body.textContent || ''), document.body.textContent.slice(0, 500));

  // ============ L5b. UNDO AFTER CASH EDITED ============
  console.log('\n-- L5b. undo after the cash entry was edited --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'g1',kind:'gold',name:'سبيكة',grams:100,karat:24,ownedDate:'2025-06-15',goldPurpose:'save'}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-sellask="ast:g1"]');
  setInput(window, document, '#sell_amount', '500000');
  click(document, '#sell_confirm');
  // edit the linked cash entry's amount via the edit form (spent part of it)
  const cashId2 = JSON.parse(ev(window, 'JSON.stringify(S.assets)')).find(x => x.kind === 'cash').id;
  click(document, '[data-editask="ast:' + cashId2 + '"]');
  setInput(window, document, '#sv_amount', '300000');
  click(document, '#sv_add');
  check('L5c cash entry edited to 300,000', assets(window).find(x => x.id === cashId2).amount === 300000);
  click(document, '[data-unsell="ast:g1"]');
  a = assets(window);
  check('L5d edited cash is KEPT (not deleted by undo)', a.some(x => x.id === cashId2 && x.amount === 300000), JSON.stringify(a));
  check('L5d item still restored', a.some(x => x.id === 'g1' && !x.sold));
  check('L5d undo message says the cash was changed', /اتعدّل أو اتمسح/.test(document.body.textContent || ''));

  // ============ L6. TRADE INVESTMENT + HOME LIQUIDATION ============
  console.log('\n-- L6. liquidate invest (trade) and home --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'i1',kind:'invest',name:'محفظة أسهم',amount:600000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'trade'}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-sellask="ast:i1"]');
  setInput(window, document, '#sell_amount', '600000');
  click(document, '#sell_confirm');
  c = calc(window);
  check('L6a invest liquidated: cash 600,000 PENDING 15,000 (new hawl), due 0', approx(c.zakatable, 600000) && c.due === 0 && c.pending === 15000, JSON.stringify(c));
  // home (exempt) sold: proceeds become zakatable cash
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'h1',kind:'home',name:'شقة',amount:1000000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('L6b before: home is exempt (1,000,000), zakatable 0', c.exempt === 1000000 && c.zakatable === 0, JSON.stringify(c));
  click(document, '[data-tab="prop"]');
  check('L6b تسييل button exists on a home item', !!document.querySelector('[data-sellask="ast:h1"]'));
  click(document, '[data-sellask="ast:h1"]');
  setInput(window, document, '#sell_amount', '1000000');
  click(document, '#sell_confirm');
  c = calc(window);
  check('L6c home sold: exempt 0, cash 1,000,000 zakatable, PENDING 25,000 (new hawl), due 0', c.exempt === 0 && approx(c.zakatable, 1000000) && c.due === 0 && c.pending === 25000, JSON.stringify(c));

  // ============ L7. DEBTS HAVE NO LIQUIDATE ACTION ============
  console.log('\n-- L7. debts have no تسييل action --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'d1',kind:'debt',name:'قرض',amount:100000,ccy:'EGP',totalBalance:500000,ownedDate:'2025-06-15'}]; render();`);
  click(document, '[data-tab="prop"]');
  check('L7a debt entry has تعديل/حذف but NO تسييل button', !!document.querySelector('[data-editask="ast:d1"]') && !document.querySelector('[data-sellask="ast:d1"]'));

  // ============ L8. PERSISTENCE + EXPORT ============
  console.log('\n-- L8. sold items survive reload + appear in export --');
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: { settings: { base:'EGP', karat:'24', mode:'gold', nisabBasis:'gold', goldPrice:'', grams:'85', manualNisab:'', hawlStart:'2025-06-15' }, incomes:[], assets:[{id:'g1',kind:'gold',name:'سبيكة',grams:100,karat:24,ownedDate:'2025-06-15',goldPurpose:'save',sold:true,soldDate:'2026-12-04',soldAmount:500000,soldCcy:'EGP',soldCashId:'c9'},{id:'c9',kind:'cash',name:'تسييل: سبيكة',amount:500000,ccy:'EGP',ownedDate:'2026-12-04'}], pays:[] } }, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  await ev(window, `loadState('test-user')`);
  ev(window, `render();`);
  c = calc(window);
  check('L8a after load: sold gold excluded, cash PENDING 12,500 (sale-date hawl), due 0', approx(c.zakatable, 500000) && c.due === 0 && c.pending === 12500, JSON.stringify(c));
  click(document, '[data-tab="sav"]');
  check('L8a loaded sold item renders struck-through with مبيع badge', !!document.querySelector('.entry.sold .strike') && /مبيع/.test(document.body.textContent || ''));
  check('L8a loaded sold item has إلغاء البيع, no تسييل', !!document.querySelector('[data-unsell="ast:g1"]') && !document.querySelector('[data-sellask="ast:g1"]'));
  ev(window, `window.__csv=null; window.downloadFile=(n,content,t)=>{window.__csv=content;};`);
  ev(window, `exportCSV();`);
  const csv = ev(window, 'window.__csv') || '';
  check('L8b CSV shows the sold status + sale amount', csv.includes('مبيع') && csv.includes('500000'), csv.slice(0, 600));
  check('L8b CSV totals exclude the sold gold (net 500,000)', csv.includes('الصافي الخاضع,500000'), csv.slice(0, 300));
  ev(window, `window.__saved=null; sb.from=()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})}), upsert: async (row)=>{window.__saved=row; return {error:null};}});`);
  await ev(window, `saveNow()`);
  const savedGold = JSON.parse(ev(window, 'JSON.stringify(window.__saved.data.assets)')).find(x => x.id === 'g1');
  check('L8c saveNow payload keeps sold fields', !!savedGold && savedGold.sold === true && savedGold.soldAmount === 500000 && savedGold.soldCashId === 'c9', JSON.stringify(savedGold));
  // restore the empty-cloud stub
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), upsert: async () => ({ error: null }) });`);

  // ============ L9. REGRESSION SPOT CHECK ============
  console.log('\n-- L9. regression spot check --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('L9 600,000 EGP dated 15 Jun 2025 -> due 15,000', c.due === 15000, JSON.stringify(c));
  ev(window, `S.pays=[{id:'p1',date:today(),to:'فقير',amount:5000,ccy:'EGP'}]; render();`);
  c = calc(window);
  check('L9 5,000 payment -> 10,000 remaining', c.left === 10000 && c.paid === 5000, JSON.stringify(c));

  dom.window.close();
  process.exitCode = summary('liquidation (تسييل)');
})().catch(e => { console.error(e); process.exit(1); });
