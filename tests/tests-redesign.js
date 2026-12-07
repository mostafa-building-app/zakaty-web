// jsdom test suite for the visual redesign (neutral palette), 6 Dec 2026.
// Covers: summary hero + zakat steps + quick actions, kind-card grid
// (replaces the kind <select>), karat chips + live pure-gold equivalent,
// currency card, option-card radios, settings cards + segmented
// nisab-mode control + link rows, header (Hijri date + gear), palette guard.
// Drives the REAL rendered DOM and the page's own calc()/state.
const fs = require('fs');
const { bootApp, ev, $, click, setInput, setSelect, pickRadio, text, check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window, basis) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'gold',nisabBasis:'${basis || 'gold'}',goldPrice:'',grams:'85',manualNisab:'',hawlStart:'2025-06-15'};
    S.assets=[]; S.pays=[]; S.incomes=[];
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:null,collectible:'sure',investPurpose:'trade',holdMethod:null,zakatRatio:'',shareCount:'',zakatPerShare:'',homePurpose:'personal',totalBalance:'',digital:false,cryptoConfirm:false};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:null,collectible:'sure',investPurpose:'trade',holdMethod:null,zakatRatio:'',shareCount:'',zakatPerShare:'',homePurpose:'personal',totalBalance:'',digital:false,cryptoConfirm:false};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.sellId=null; S.sellForm={addCash:true,amount:'',date:today(),datePick:null}; S.sellErr=''; S.sellMsg=''; S.tab='sum'; S.detailKind=null; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function assets(window) { return JSON.parse(ev(window, 'JSON.stringify(S.assets)')); }
function approx(a, b) { return Math.abs(a - b) < 0.01; }
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }
function chooseHawl(window, document, prefix, yes) {
  const radio = document.querySelector(`input[name="${prefix}_hawlToday"][value="${yes ? 'yes' : 'no'}"]`);
  if (!radio) throw new Error('missing hawl radio: ' + prefix + ' ' + (yes ? 'yes' : 'no'));
  radio.click();
}

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');

  // Live-ish rates: gold 3766.67 USD/oz, silver 46.4855 USD/oz, EGP 48 per USD.
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  const g24 = ev(window, 'goldGram(24)');
  console.log('goldGram(24) =', g24);

  const DUE_CASH = `S.assets=[{id:'a1',kind:'cash',name:'حساب',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`;

  // ============ R1. SUMMARY HERO ============
  console.log('\n-- R1. summary hero replaces the old big fact --');
  fresh(window, 'gold');
  ev(window, DUE_CASH);
  let c = calc(window);
  check('R1a due 15000 (setup)', c.due === 15000 && c.left === 15000, JSON.stringify(c));
  check('R1b hero exists, old .fact.big is gone', !!document.querySelector('.hero') && !document.querySelector('.fact.big'));
  check('R1c hero label is الزكاة المستحقة', /الزكاة المستحقة/.test(text(document, '.hero') || ''));
  check('R1d hero value is 15,000 جنيه', /15,000 جنيه/.test(text(document, '.hero') || ''), text(document, '.hero'));
  check('R1e hero subline mentions الصافي الخاضع and النصاب', /الصافي الخاضع/.test(text(document, '.hero') || '') && /النصاب/.test(text(document, '.hero') || ''));
  fresh(window, 'gold');
  check('R1f empty account: hero value is 0 جنيه', /0 جنيه/.test(text(document, '.hero') || ''), text(document, '.hero'));

  // ============ R2. ZAKAT STEPS ============
  console.log('\n-- R2. zakat steps stepper --');
  fresh(window, 'gold');
  let steps = [...document.querySelectorAll('.step')];
  check('R2a empty account: 4 steps, first is current', steps.length === 4 && steps[0].className.includes('now') && !steps[0].className.includes('done'));
  check('R2b step labels in order', JSON.stringify(steps.map(s => s.querySelector('.lbl').textContent.trim())) === JSON.stringify(['تسجيل المال', 'بلوغ النصاب', 'اكتمال الحول', 'السداد']), JSON.stringify(steps.map(s => s.querySelector('.lbl').textContent.trim())));
  check('R2f stepper card precedes the hero (top of the page)', (() => { const st = document.querySelector('.steps'), he = document.querySelector('.hero'); return !!st && !!he && (st.compareDocumentPosition(he) & 4) !== 0; })());
  check('R2g quick actions also precede the hero, right after the stepper', (() => { const qa = document.querySelector('.qa'), he = document.querySelector('.hero'), st = document.querySelector('.steps'); return !!qa && !!he && !!st && (st.compareDocumentPosition(qa) & 4) !== 0 && (qa.compareDocumentPosition(he) & 4) !== 0; })());
  ev(window, DUE_CASH);
  steps = [...document.querySelectorAll('.step')];
  check('R2c due account: first 3 done, السداد is current', steps[0].className.includes('done') && steps[1].className.includes('done') && steps[2].className.includes('done') && steps[3].className.includes('now'), JSON.stringify(steps.map(s => s.className)));
  ev(window, `S.pays=[{id:'p1',amount:15000,ccy:'EGP',date:today()}]; render();`);
  c = calc(window);
  check('R2d fully paid: calc left=0', c.left === 0, JSON.stringify(c));
  steps = [...document.querySelectorAll('.step')];
  check('R2e fully paid: all 4 steps done', steps.every(s => s.className.includes('done')), JSON.stringify(steps.map(s => s.className)));

  // ============ R3. QUICK ACTIONS ============
  console.log('\n-- R3. quick actions navigate --');
  fresh(window, 'gold');
  check('R3a three quick-action buttons', document.querySelectorAll('.qa-btn').length === 3);
  click(document, '#qaGold');
  check('R3b إضافة ذهب opens savings with kind gold', ev(window, 'S.tab') === 'sav' && document.querySelector('input[name="sv_kind"][value="gold"]').checked && !!document.querySelector('#sv_grams'));
  fresh(window, 'gold');
  click(document, '#qaCash');
  check('R3c إضافة مال opens savings with kind cash', ev(window, 'S.tab') === 'sav' && document.querySelector('input[name="sv_kind"][value="cash"]').checked && !!document.querySelector('#sv_amount'));
  fresh(window, 'gold');
  click(document, '#qaPays');
  check('R3d تسجيل دفعة opens the pays tab', ev(window, 'S.tab') === 'pay');

  // ============ R4. KIND-CARD GRID ============
  console.log('\n-- R4. kind selector is a card grid, not a dropdown --');
  fresh(window, 'gold');
  click(document, '[data-tab="sav"]');
  check('R4a savings form: no #sv_kind select', !document.querySelector('#sv_kind'));
  check('R4b savings form: 5 kind cards (cash/gold/silver/invest/owed)', JSON.stringify([...document.querySelectorAll('input[name="sv_kind"]')].map(o => o.value)) === JSON.stringify(['cash', 'gold', 'silver', 'invest', 'owed']));
  check('R4c kind cards show icons + labels', document.querySelectorAll('.kind-card .kind-ic svg').length === 5 && /ذهب/.test(document.body.textContent || ''));
  pickRadio(document, 'sv_kind', 'gold');
  check('R4d tapping the gold card switches the form to gold fields', !!document.querySelector('#sv_grams') && document.querySelector('.kind-card.on input[value="gold"]').checked);
  click(document, '[data-tab="prop"]');
  check('R4e properties form: no #pr_kind select', !document.querySelector('#pr_kind'));
  check('R4f properties form: 4 kind cards incl. عقارات and سيارات', JSON.stringify([...document.querySelectorAll('input[name="pr_kind"]')].map(o => o.value)) === JSON.stringify(['home', 'car', 'trade', 'debt']));
  pickRadio(document, 'pr_kind', 'car');
  check('R4g tapping the car card shows the purpose selector', !!document.querySelector('#pr_homePurpose'));

  // ============ R5. KARAT CHIPS + PURE-GOLD EQUIVALENT ============
  console.log('\n-- R5. karat chips + live pure-gold equivalent --');
  fresh(window, 'gold');
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'gold');
  check('R5a karat select is gone, 3 chips (24/21/18)', !document.querySelector('#sv_karat') && JSON.stringify([...document.querySelectorAll('[data-karat]')].map(o => o.getAttribute('data-karat'))) === JSON.stringify(['24', '21', '18']));
  const p875 = ev(window, 'fmt(87.5)');
  check('R5b purity badge shows 87.5% for 21k (default)', text(document, '.purity-badge') === 'نقاء ' + p875 + '%', text(document, '.purity-badge'));
  check('R5c pure-equivalent readout present, empty before weight', /— جرام/.test(text(document, '#sv_pureEq') || ''));
  setInput(window, document, '#sv_grams', '40');
  const f35 = ev(window, 'fmt(35)');
  check('R5d typing 40g 21k updates the readout live to 35g pure', (text(document, '#sv_pureEq') || '').includes(f35), text(document, '#sv_pureEq'));
  document.querySelector('[data-karat="24"]').click();
  const p100 = ev(window, 'fmt(100)');
  check('R5e tapping the 24K chip: badge 100%, readout 40g pure', text(document, '.purity-badge') === 'نقاء ' + p100 + '%' && (text(document, '#sv_pureEq') || '').includes(ev(window, 'fmt(40)')), text(document, '.purity-badge') + ' / ' + text(document, '#sv_pureEq'));

  // ============ R6. CURRENCY CARD ============
  console.log('\n-- R6. currency card with change link --');
  fresh(window, 'gold');
  click(document, '[data-tab="sav"]');
  check('R6a currency card shows EGP — جنيه مصري', (text(document, '#sv_ccyVal') || '') === 'EGP — جنيه مصري', text(document, '#sv_ccyVal'));
  check('R6b currency picker hidden until تغيير', document.querySelector('#sv_ccyPick').classList.contains('hidden'));
  click(document, '#sv_ccyChange');
  check('R6c تغيير reveals the picker', !document.querySelector('#sv_ccyPick').classList.contains('hidden'));
  setSelect(window, document, '#sv_ccy', 'USD');
  check('R6d picking USD updates the card and hides the picker', (text(document, '#sv_ccyVal') || '') === ev(window, "ccyLabel('USD')") && document.querySelector('#sv_ccyPick').classList.contains('hidden'), text(document, '#sv_ccyVal'));

  // ============ R7. OPTION CARDS + EXPANDABLE HINT ============
  console.log('\n-- R7. option cards + expandable fiqh hint --');
  fresh(window, 'gold');
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'invest');
  setSelect(window, document, '#sv_investPurpose', 'hold');
  check('R7a hold methods render as option cards (6)', document.querySelectorAll('.optcard').length === 6);
  check('R7b full-value card carries the موصى به badge', (document.querySelector('.rec-badge') || {}).textContent === 'موصى به');
  pickRadio(document, 'sv_kind', 'gold');
  check('R7c gold jewelry fiqh note is an expandable hint', !!document.querySelector('details.xhint') && /حكم زكاة حلي الاستعمال/.test(text(document, 'details.xhint summary') || ''));
  check('R7d hawl question renders as option cards', document.querySelectorAll('input[name="sv_hawlToday"]').length === 2 && !!document.querySelector('input[name="sv_hawlToday"]').closest('.hawlq'));

  // ============ R8. SETTINGS CARDS ============
  console.log('\n-- R8. settings grouped in cards --');
  fresh(window, 'gold');
  check('R8x tabs bar shows 6 tabs, no Settings/Privacy buttons', document.querySelectorAll('.tabs [data-tab]').length === 6 && !document.querySelector('[data-tab="set"]') && !document.querySelector('[data-tab="priv"]'));
  click(document, '#hdrSettings');
  const hijri = ev(window, 'hijriToday()');
  check('R8a Hijri card shows today\'s Hijri date', (document.querySelector('.card .info-v') || {}).textContent === hijri, (document.querySelector('.card .info-v') || {}).textContent + ' vs ' + hijri);
  check('R8b nisab mode is a segmented control (no #st_mode select)', !document.querySelector('#st_mode') && document.querySelectorAll('[data-nisabmode]').length === 2);
  check('R8c gold segment is active by default', document.querySelector('[data-nisabmode="gold"]').classList.contains('on'));
  document.querySelector('[data-nisabmode="manual"]').click();
  check('R8d tapping manual switches mode + shows manual nisab input', ev(window, 'S.st.mode') === 'manual' && !!document.querySelector('#st_manualNisab'));
  document.querySelector('[data-nisabmode="gold"]').click();
  check('R8e tapping gold back restores the gold fields', ev(window, 'S.st.mode') === 'gold' && !!document.querySelector('#st_nisabBasis'));
  const aboutCard = [...document.querySelectorAll('.card')].find(c2 => c2.textContent.includes('حول التطبيق'));
  check('R8f about card rows: version 1.0, rate 2.5%, nisab 85g', !!aboutCard && /1\.0/.test(aboutCard.textContent) && /2\.5%/.test(aboutCard.textContent) && /85 جم/.test(aboutCard.textContent), aboutCard ? aboutCard.textContent.slice(0, 120) : 'no card');
  click(document, '#setAbout');
  check('R8g about link row opens the About tab', ev(window, 'S.tab') === 'about');
  click(document, '#hdrSettings');
  click(document, '#setPriv');
  check('R8h privacy link row opens the Privacy tab', ev(window, 'S.tab') === 'priv');

  // ============ R9. HEADER ============
  console.log('\n-- R9. header: Hijri date + gear, no moon emoji --');
  fresh(window, 'gold');
  check('R9a brand moon is an SVG, no 🌙 emoji in the header', !!document.querySelector('.brand .moon svg') && !(document.querySelector('header.top') || {}).textContent.includes('🌙'));
  check('R9b header shows today\'s Hijri date', (text(document, '.hijri') || '') === hijri, text(document, '.hijri'));
  check('R9c gear button exists', !!document.querySelector('#hdrSettings'));
  click(document, '#hdrSettings');
  check('R9d gear opens the Settings tab', ev(window, 'S.tab') === 'set');
  check('R9e who-line shows the signed-in email', /test@example\.com/.test(text(document, '.who-line') || ''));

  // ============ R10. END-TO-END SAVE VIA THE NEW CONTROLS ============
  console.log('\n-- R10. save a gold item through chips + cards --');
  fresh(window, 'gold');
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'gold');
  document.querySelector('[data-karat="24"]').click();
  setInput(window, document, '#sv_grams', '40');
  document.querySelector('input[name="sv_goldPurpose"][value="save"]').click();
  check('R10a save button carries the save icon', !!document.querySelector('#sv_add svg'));
  click(document, '#sv_add');
  await tick();
  let a = assets(window);
  check('R10b item saved with karat 24 and 40 grams', a.length === 1 && a[0].kind === 'gold' && Number(a[0].karat) === 24 && Number(a[0].grams) === 40, JSON.stringify(a));
  c = calc(window);
  check('R10c zakatable = 40 x 24k gram price', approx(c.zakatable, 40 * g24), JSON.stringify(c) + ' expected ' + (40 * g24));

  // ============ R11. PALETTE GUARD ============
  console.log('\n-- R11. neutral palette: no old gold hexes --');
  const styleText = document.querySelector('style').textContent;
  check('R11a old gold hexes are gone', !styleText.includes('#b8860b') && !styleText.includes('#f7ead1') && !styleText.includes('#fff8e6'));
  check('R11b muted-teal accent is the single accent', styleText.includes('#3f7d74'));

  process.exit(summary('visual redesign (neutral palette)') ? 1 : 0);
})();
