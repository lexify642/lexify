/* eslint-disable */
// Lexifyi Drafting Engine core — ported verbatim from LEXIFYI DATABASE RESOURSES/DRAFTING ENGINE/Lexifyi Drafting Engine.html.
// Logic is unchanged; only the data source (fetched engines.json) and the start-up hook differ.
export function initEngine(ENGINES, startId) {

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const topLevel = true;
const UI = {
 en: {copy:'Copy clean text', exp:'Export parameters', imp:'Load parameters', print:'Print / Save as PDF', notes:'Show practice notes', clear:'Clear all', reset:'Reset to sample', sample:'Opened with sample details for illustration.', add:'+ Add partner', rem:'Remove', choices:'Clause choices', partners:'Partners', std:'standard clause', blanks:n=>`${n} required detail${n>1?'s are':' is'} still blank (highlighted in the draft).`, pend:'English – translation pending', pendN:n=>`${n} clause(s) have no ${''}translation yet and are shown in English.`, curated:'Curated – legally checked', auto:'Auto-draft from clause bank – verify', copied:'Copied', select:'— select —', selp:'— select partner —', firm:'Firm and execution', applicant:'Applicant', clause:'Clause details', signing:'Signing', case:'Case details', witnesses:'Witnesses', law:'Law', risk:'Risk', autoinfo:'Auto-drafted from the clause bank: each option is an existing clause, not yet vetted. Fill the blanks and check every clause before use.'},
 hi: {copy:'साफ़ पाठ कॉपी करें', exp:'मानदंड निर्यात', imp:'मानदंड लोड करें', print:'प्रिंट / पीडीएफ', notes:'टिप्पणियाँ दिखाएँ', clear:'सब साफ़ करें', reset:'नमूना पुनः', sample:'उदाहरण हेतु नमूना विवरण भरे हैं।', add:'+ भागीदार जोड़ें', rem:'हटाएँ', choices:'खंड विकल्प', partners:'भागीदार', std:'मानक खंड', blanks:n=>`${n} आवश्यक विवरण अभी खाली हैं (प्रारूप में चिह्नित)।`, pend:'अंग्रेज़ी – अनुवाद शेष', pendN:n=>`${n} खंडों का अनुवाद अभी नहीं है; वे अंग्रेज़ी में दिखाए गए हैं।`, curated:'विधिक जाँच सहित', auto:'खंड बैंक से स्वचालित प्रारूप – जाँचें', copied:'कॉपी हुआ', select:'— चुनें —', selp:'— भागीदार चुनें —', firm:'फर्म एवं निष्पादन', applicant:'आवेदक', clause:'खंड विवरण', signing:'हस्ताक्षर', case:'मामले का विवरण', witnesses:'साक्षी', law:'विधि', risk:'जोखिम', autoinfo:'खंड बैंक से स्वचालित प्रारूप: प्रत्येक विकल्प मौजूदा खंड है, अभी जाँचा नहीं गया। उपयोग से पहले रिक्त स्थान भरें और हर खंड जाँचें।'},
 mr: {copy:'स्वच्छ मजकूर कॉपी करा', exp:'माहिती निर्यात', imp:'माहिती लोड करा', print:'प्रिंट / पीडीएफ', notes:'टिपा दाखवा', clear:'सर्व पुसा', reset:'नमुना पुन्हा', sample:'उदाहरणासाठी नमुना माहिती भरली आहे.', add:'+ भागीदार जोडा', rem:'काढा', choices:'कलम पर्याय', partners:'भागीदार', std:'नेहमीचे कलम', blanks:n=>`${n} आवश्यक माहिती अजून रिकामी आहे (मसुद्यात दर्शविली).`, pend:'इंग्रजी – भाषांतर बाकी', pendN:n=>`${n} कलमांचे भाषांतर अजून नाही; ती इंग्रजीत दाखविली आहेत.`, curated:'कायदेशीर तपासणीसह', auto:'कलम बँकेतून स्वयंचलित मसुदा – तपासा', copied:'कॉपी झाले', select:'— निवडा —', selp:'— भागीदार निवडा —', firm:'फर्म व करारनामा', applicant:'अर्जदार', clause:'कलम तपशील', signing:'सही', case:'प्रकरण तपशील', witnesses:'साक्षीदार', law:'कायदा', risk:'जोखीम', autoinfo:'कलम बँकेतून स्वयंचलित मसुदा: प्रत्येक पर्याय विद्यमान कलम आहे, अजून तपासलेला नाही. वापरण्यापूर्वी रिकाम्या जागा भरा व प्रत्येक कलम तपासा.'},
 gu: {copy:'સ્વચ્છ લખાણ કૉપિ કરો', exp:'વિગતો નિકાસ', imp:'વિગતો લોડ કરો', print:'પ્રિન્ટ / પીડીએફ', notes:'નોંધ બતાવો', clear:'બધું સાફ કરો', reset:'નમૂનો ફરી', sample:'ઉદાહરણ માટે નમૂનાની વિગતો ભરી છે.', add:'+ ભાગીદાર ઉમેરો', rem:'દૂર કરો', choices:'ખંડ વિકલ્પો', partners:'ભાગીદારો', std:'સામાન્ય ખંડ', blanks:n=>`${n} જરૂરી વિગતો હજુ ખાલી છે (મુસદ્દામાં દર્શાવી).`, pend:'અંગ્રેજી – અનુવાદ બાકી', pendN:n=>`${n} ખંડોનો અનુવાદ હજુ નથી; તે અંગ્રેજીમાં બતાવ્યા છે.`, curated:'કાનૂની ચકાસણી સાથે', auto:'ખંડ બેંકમાંથી સ્વયંચાલિત મુસદ્દો – ચકાસો', copied:'કૉપિ થયું', select:'— પસંદ કરો —', selp:'— ભાગીદાર પસંદ કરો —', firm:'પેઢી અને ખત', applicant:'અરજદાર', clause:'ખંડ વિગતો', signing:'સહી', case:'કેસની વિગતો', witnesses:'સાક્ષીઓ', law:'કાયદો', risk:'જોખમ', autoinfo:'ખંડ બેંકમાંથી સ્વયંચાલિત મુસદ્દો: દરેક વિકલ્પ હાલનો ખંડ છે, હજુ ચકાસાયો નથી. ઉપયોગ પહેલાં ખાલી જગ્યા ભરો અને દરેક ખંડ ચકાસો.'}};
const GROUP_KEY = {'Firm & execution':'firm','Partners':'partners','Clause details':'clause','Witnesses':'witnesses','Applicant':'applicant','Signing':'signing','Case details':'case'};

/* ---------- language helpers ---------- */
const MON = {en:['January','February','March','April','May','June','July','August','September','October','November','December'],
 hi:['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'],
 mr:['जानेवारी','फेब्रुवारी','मार्च','एप्रिल','मे','जून','जुलै','ऑगस्ट','सप्टेंबर','ऑक्टोबर','नोव्हेंबर','डिसेंबर'],
 gu:['જાન્યુઆરી','ફેબ્રુઆરી','માર્ચ','એપ્રિલ','મે','જૂન','જુલાઈ','ઑગસ્ટ','સપ્ટેમ્બર','ઑક્ટોબર','નવેમ્બર','ડિસેમ્બર']};
const sfx = d => (d % 10 === 1 && d !== 11) ? 'st' : (d % 10 === 2 && d !== 12) ? 'nd' : (d % 10 === 3 && d !== 13) ? 'rd' : 'th';
function dlong(v, lang, dayOf) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); if (!m) return null; const d = +m[3], mo = MON[lang][+m[2] - 1];
  return lang === 'en' ? d + sfx(d) + (dayOf ? ' day of ' : ' ') + mo + ', ' + m[1] : d + ' ' + mo + ', ' + m[1] }
const dshort = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null };
const W = {
 en: {ones:['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'], tens:['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'], h:' Hundred', t:' Thousand', l:' Lakh', c:' Crore', pre:'Rupees ', post:' only'},
 hi: {n99:'एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे', h:' सौ', t:' हज़ार', l:' लाख', c:' करोड़', pre:'रुपये ', post:' मात्र'},
 mr: {n99:'एक दोन तीन चार पाच सहा सात आठ नऊ दहा अकरा बारा तेरा चौदा पंधरा सोळा सतरा अठरा एकोणीस वीस एकवीस बावीस तेवीस चोवीस पंचवीस सव्वीस सत्तावीस अठ्ठावीस एकोणतीस तीस एकतीस बत्तीस तेहेतीस चौतीस पस्तीस छत्तीस सदतीस अडतीस एकोणचाळीस चाळीस एक्केचाळीस बेचाळीस त्रेचाळीस चव्वेचाळीस पंचेचाळीस सेहेचाळीस सत्तेचाळीस अठ्ठेचाळीस एकोणपन्नास पन्नास एक्कावन्न बावन्न त्रेपन्न चोपन्न पंचावन्न छप्पन्न सत्तावन्न अठ्ठावन्न एकोणसाठ साठ एकसष्ट बासष्ट त्रेसष्ट चौसष्ट पासष्ट सहासष्ट सदुसष्ट अडुसष्ट एकोणसत्तर सत्तर एक्काहत्तर बाहत्तर त्र्याहत्तर चौऱ्याहत्तर पंच्याहत्तर शहात्तर सत्याहत्तर अठ्ठ्याहत्तर एकोणऐंशी ऐंशी एक्याऐंशी ब्याऐंशी त्र्याऐंशी चौऱ्याऐंशी पंच्याऐंशी शहाऐंशी सत्त्याऐंशी अठ्ठ्याऐंशी एकोणनव्वद नव्वद एक्याण्णव ब्याण्णव त्र्याण्णव चौऱ्याण्णव पंच्याण्णव शहाण्णव सत्त्याण्णव अठ्ठ्याण्णव नव्व्याण्णव', h:'शे', t:' हजार', l:' लाख', c:' कोटी', pre:'रुपये ', post:' फक्त', hjoin:true},
 gu: {n99:'એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર તેર ચૌદ પંદર સોળ સત્તર અઢાર ઓગણીસ વીસ એકવીસ બાવીસ ત્રેવીસ ચોવીસ પચ્ચીસ છવ્વીસ સત્તાવીસ અઠ્ઠાવીસ ઓગણત્રીસ ત્રીસ એકત્રીસ બત્રીસ તેત્રીસ ચોત્રીસ પાંત્રીસ છત્રીસ સાડત્રીસ આડત્રીસ ઓગણચાલીસ ચાલીસ એકતાલીસ બેતાલીસ તેતાલીસ ચુંમાલીસ પિસ્તાલીસ છેતાલીસ સુડતાલીસ અડતાલીસ ઓગણપચાસ પચાસ એકાવન બાવન ત્રેપન ચોપન પંચાવન છપ્પન સત્તાવન અઠ્ઠાવન ઓગણસાઠ સાઠ એકસઠ બાસઠ ત્રેસઠ ચોસઠ પાંસઠ છાસઠ સડસઠ અડસઠ ઓગણસિત્તેર સિત્તેર એકોતેર બોતેર તોતેર ચુંમોતેર પંચોતેર છોતેર સિત્યોતેર ઇઠ્યોતેર ઓગણએંસી એંસી એક્યાસી બ્યાસી ત્યાસી ચોર્યાસી પંચાસી છ્યાસી સિત્યાસી ઇઠ્યાસી નેવ્યાસી નેવું એકાણું બાણું ત્રાણું ચોરાણું પંચાણું છન્નું સત્તાણું અઠ્ઠાણું નવ્વાણું', h:' સો', t:' હજાર', l:' લાખ', c:' કરોડ', pre:'રૂપિયા ', post:' પૂરા'}};
function w99(n, lang) { if (!n) return ''; const w = W[lang]; if (lang === 'en') return n < 20 ? w.ones[n] : w.tens[Math.floor(n / 10)] + (n % 10 ? '-' + w.ones[n % 10] : ''); return w.n99.split(' ')[n - 1] }
function w999(n, lang) { const w = W[lang]; const h = Math.floor(n / 100), r = n % 100; let s = '';
  if (h) s = w99(h, lang) + (w.hjoin ? w.h : w.h) + (r ? ' ' : ''); return s + (r ? w99(r, lang) : '') }
function words(n, lang) { n = Math.floor(n); if (!n) return lang === 'en' ? 'Zero' : '0'; const w = W[lang], p = [];
  const cr = Math.floor(n / 1e7); n %= 1e7; if (cr) p.push((cr >= 1000 ? words(cr, lang) : w999(cr, lang)) + w.c);
  const l = Math.floor(n / 1e5); n %= 1e5; if (l) p.push(w99(l, lang) + w.l);
  const t = Math.floor(n / 1e3); n %= 1e3; if (t) p.push(w99(t, lang) + w.t);
  if (n) p.push(w999(n, lang)); return p.join(' ') }
const inr = n => Number(n).toLocaleString('en-IN', {maximumFractionDigits: 2});
const money = (v, lang) => inr(v) + '/- (' + W[lang].pre + words(+v, lang) + W[lang].post + ')';
const ORD = {en:['First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth'], hi:['प्रथम','द्वितीय','तृतीय','चतुर्थ','पंचम','षष्ठ','सप्तम','अष्टम','नवम','दशम'],
 mr:['प्रथम','द्वितीय','तृतीय','चतुर्थ','पंचम','षष्ठ','सप्तम','अष्टम','नवम','दशम'], gu:['પ્રથમ','દ્વિતીય','તૃતીય','ચતુર્થ','પંચમ','ષષ્ઠ','સપ્તમ','અષ્ટમ','નવમ','દશમ']};
const ordWord = (n, lang) => n <= 10 ? ORD[lang][n - 1] : ({en: n + 'th', hi: n + 'वाँ', mr: n + ' वा', gu: n + ' મો'})[lang];
const AND = {en:' and ', hi:' और ', mr:' व ', gu:' અને '};
const list = (a, lang) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + AND[lang] + a[a.length - 1];
const PAN = {en:', holding PAN ', hi:', पैन ', mr:', पॅन ', gu:', પાન '};
const tr = (o, lang) => o ? (o[lang] || o.en || '') : '';

/* ---------- state ---------- */
let E, S, LANG = 'en';
const KEY = id => 'lexifyi-engine-' + id;
const SAMPLES = {
 'PD-001': {doc: {firm_name: 'M/s. Deshmukh Kulkarni Agro Traders', business: 'trading in agricultural produce, seeds and fertilisers', place: 'Shop No. 4, Market Yard, Akola – 444001, Maharashtra', exec_place: 'Akola', exec_date: '2026-11-24', commencement: '2026-12-01', capital_each: '500000', interest_rate: '12', remun_split: 'equally', drawing_limit: '30000', retire_notice: '3', lockin_years: '3', settle_months: '6', seat: 'Akola, Maharashtra', arb_language: 'English', mediation_days: '30', working_partners: [0, 1], managing_partner: 0},
   partners: [{p_name: 'Rohan Vijay Deshmukh', p_relation: 'son of', p_relative: 'Vijay Deshmukh', p_age: '38', p_address: 'Gaurakshan Road, Akola – 444004', p_capital: '500000', p_share: '50'}, {p_name: 'Sneha Amit Kulkarni', p_relation: 'wife of', p_relative: 'Amit Kulkarni', p_age: '34', p_address: 'Jathar Peth, Akola – 444005', p_capital: '500000', p_share: '50'}]},
 'BAIL-001': {doc: {court_name: 'Court of the Judicial Magistrate First Class', court_place: 'Akola', state: 'Maharashtra', fir_no: '412/2026', fir_date: '2026-10-28', police_station: 'City Kotwali', district: 'Akola', sections: 'sections 318(4) and 316(2) of the Bharatiya Nyaya Sanhita, 2023', prosecution_case: 'the applicant took an advance of ₹2,50,000 from the complainant for supply of soyabean seed and did not supply the seed.', applicant_name: 'Ramesh Shankar Patil', applicant_relation: 'son of', applicant_relative: 'Shankar Patil', applicant_age: '41', applicant_occupation: 'trader', applicant_address: 'Ward No. 7, Barshitakli, District Akola', arrest_date: '2026-11-02', custody_place: 'District Prison, Akola', chargesheet_date: '2026-11-20', advocate: '', sign_place: 'Akola', sign_date: '2026-11-25'}, partners: []}};
function defaults(st) {
  st.doc = st.doc || {}; st.partners = st.partners || []; st.choice = st.choice || {};
  E.slots.forEach(s => { const c = st.choice[s.id]; const ids = s.options.map(o => o.id);
    if (s.multi) { if (!Array.isArray(c)) st.choice[s.id] = (s.default || []).slice() } else if (!c || !ids.includes(c)) st.choice[s.id] = s.default || ids[0] });
  E.fields.forEach(f => { if (f.scope === 'doc' && f.default != null && (st.doc[f.id] == null || st.doc[f.id] === '')) st.doc[f.id] = String(f.default) });
  if (E.partners) { if (!Array.isArray(st.doc.working_partners)) st.doc.working_partners = []; if (st.partners.length < 2) while (st.partners.length < 2) st.partners.push({}) }
  return st }
const sample = () => JSON.parse(JSON.stringify(SAMPLES[E.id] || {doc: {}, partners: []}));
function loadEngine(id) {
  E = ENGINES.find(e => e.id === id) || ENGINES[0]; S = null;
  try { const sv = JSON.parse(localStorage.getItem(KEY(E.id))); if (sv) S = defaults(sv) } catch (e) {}
  $('sampleNote').textContent = '';
  if (!S) { S = defaults(sample()); if (SAMPLES[E.id]) $('sampleNote').textContent = UI[LANG].sample }
  $('kindTag').textContent = E.kind === 'curated' ? UI[LANG].curated : UI[LANG].auto; $('kindTag').className = 'kind' + (E.kind === 'auto' ? ' auto' : '');
  renderJump(); refresh(true) }
const save = () => { try { localStorage.setItem(KEY(E.id), JSON.stringify(S)); localStorage.setItem('lexifyi-engine-last', JSON.stringify({id: E.id, lang: LANG})) } catch (e) {} };
const F = () => Object.fromEntries(E.fields.map(f => [f.id, f]));
const OPT = () => { const m = {}; E.slots.forEach(s => s.options.forEach(o => m[o.id] = Object.assign(o, {slot: s.id}))); return m };
const chosenSet = () => { const s = new Set(); Object.values(S.choice).forEach(v => Array.isArray(v) ? v.forEach(x => s.add(x)) : s.add(v)); return s };
const visible = f => !f.needed_by || f.needed_by.some(o => chosenSet().has(o));
const pname = i => { const p = S.partners[i]; return p && p.p_name ? p.p_name : null };
const wpList = () => (S.doc.working_partners || []).filter(i => i < S.partners.length).sort((a, b) => a - b);
function capitalTotal() { const c = S.choice.CAP;
  if (c === 'CAP-A') return S.doc.capital_each ? +S.doc.capital_each * S.partners.length : null;
  if (c === 'CAP-B') { let t = 0; for (const p of S.partners) { if (!p.p_capital) return null; t += +p.p_capital } return t } return null }
let pending = 0;
function optText(o, field) { const t = o[field || 'text']; if (!t) return null; if (t[LANG]) return t[LANG]; if (LANG !== 'en') pending++; return t.en }
function relText(val, rel) { const f = E.fields.find(x => x.id === 'p_relation' || x.id === 'applicant_relation'); const c = f && f.choices.find(x => x.value === val);
  return c ? tr(c.label, LANG).replace('{r}', rel || '') : (val ? val + ' ' + (rel || '') : null) }

/* ---------- template filling ---------- */
function val(key, P, idx) {
  const FF = F(); const B = label => ({h: '<span class="blank">[' + esc(label) + ']</span>', t: '__________'}); const T = s => ({h: esc(s), t: s});
  const lab = id => FF[id] ? tr(FF[id].short ? {en: FF[id].short} : FF[id].label, LANG).replace(/ \(.*\)$/, '') : id;
  if (key.startsWith('clause:')) { const ids = clauseOrder(); const n = ids.indexOf(key.slice(7)) + 1; return T(n ? String(n) : '__') }
  if (key.startsWith('part:')) { const [sl, part] = key.slice(5).split('.'); const o = OPT()[S.choice[sl]]; const t = o && o.parts && o.parts[part]; return t ? fill(t[LANG] || t.en) : T('') }
  switch (key) {
    case 'PARTIES': { const out = S.partners.map((p, i) => fill(tr(E.fixed.party_line, LANG), p, i)); return {h: out.map(o => o.h).join('</p><p>'), t: out.map(o => o.t).join('\n\n')} }
    case 'n': return T(String(idx + 1));
    case 'ordinal': return T(ordWord(idx + 1, LANG));
    case 'p_pan_txt': return P && P.p_pan ? T(PAN[LANG] + P.p_pan.toUpperCase()) : T('');
    case 'p_rel': { const r = P && relText(P.p_relation, P.p_relative); return r && P.p_relative ? T(r) : B(lab('p_relative')) }
    case 'applicant_rel': { const r = relText(S.doc.applicant_relation, S.doc.applicant_relative); return r && S.doc.applicant_relative ? T(r) : B(lab('applicant_relative')) }
    case 'court_name_up': return S.doc.court_name ? T(S.doc.court_name.toUpperCase()) : B(lab('court_name'));
    case 'court_place_up': return S.doc.court_place ? T(S.doc.court_place.toUpperCase()) : B(lab('court_place'));
    case 'exec_date_long': return dlong(S.doc.exec_date, LANG, true) ? T(dlong(S.doc.exec_date, LANG, true)) : B(lab('exec_date'));
    case 'commencement_long': return dlong(S.doc.commencement, LANG) ? T(dlong(S.doc.commencement, LANG)) : B(lab('commencement'));
    case 'capital_as_on_long': return dlong(S.doc.capital_as_on, LANG) ? T(dlong(S.doc.capital_as_on, LANG)) : B(lab('capital_as_on'));
    case 'capital_total': { const t = capitalTotal(); return t ? T(money(t, LANG)) : B('₹') }
    case 'CAPITAL_TABLE': case 'SHARE_TABLE': { const cap = key === 'CAPITAL_TABLE'; const rows = S.partners.map((p, i) => {
        const nm = p.p_name ? T(p.p_name) : B(tr(E.document.party_label, LANG) + ' ' + (i + 1));
        const v = cap ? (p.p_capital ? T('₹' + money(p.p_capital, LANG)) : B('₹')) : (p.p_share ? T(p.p_share + '%') : B('%'));
        const l = '(' + String.fromCharCode(97 + (i % 26)) + ') '; return {h: l + nm.h + ' – ' + v.h, t: l + nm.t + ' – ' + v.t} });
      return {h: '<span class="tbl">' + rows.map(r => r.h).join('<br>') + '</span>', t: rows.map(r => r.t).join('\n')} }
    case 'WORKING_PARTNERS': { const w = wpList().map(pname).filter(Boolean); return w.length ? T(list(w, LANG)) : B(lab('working_partners')) }
    case 'managing_partner': { const i = S.doc.managing_partner; return i !== '' && i != null && pname(+i) ? T(pname(+i)) : B(lab('managing_partner')) }
    case 'SIGNATURES': { const pl = tr(E.document.party_label, LANG);
      const s = S.partners.map((p, i) => ({h: '<div>' + (p.p_name ? esc(p.p_name) : '<span class="blank">[' + esc(lab('p_name')) + ']</span>') + '<br>(' + ordWord(i + 1, LANG) + ' ' + pl + ')</div>', t: '______________________\n' + (p.p_name || '__________') + '\n(' + ordWord(i + 1, LANG) + ' ' + pl + ')'}));
      return {h: '<div class="sig">' + s.map(x => x.h).join('') + '</div>', t: s.map(x => x.t).join('\n\n')} }
  }
  const f = FF[key]; let v = P && f && f.scope === 'partner' ? P[key] : S.doc[key];
  if (v == null || v === '') return (key === 'w1' || key === 'w2' || key === 'advocate') ? {h: '______________________', t: '______________________'} : B(lab(key));
  if (f && f.type === 'money') return T(money(v, LANG));
  if (f && f.type === 'date') return T(dshort(v));
  if (f && f.type === 'select' && f.choices) { const c = f.choices.find(x => (x.value || x) === v); if (c && c.label) return T(tr(c.label, LANG)) }
  return T(String(v)) }
const BLANKRUN = /(_{4,}|\.{4,}|…{2,})/g;
function fill(text, P, idx) {
  let h = '', t = '', last = 0; const re = /\{\{([\w:.]+)\}\}/g; let m; text = text || '';
  const lit = s => s.split(BLANKRUN).map((x, k) => k % 2 ? '<span class="blank">' + esc(x) + '</span>' : esc(x)).join('');
  while ((m = re.exec(text))) { const L = text.slice(last, m.index); h += lit(L); t += L; const v = val(m[1], P, idx); h += v.h; t += v.t; last = re.lastIndex }
  const L = text.slice(last); h += lit(L); t += L;
  return {h: h.replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>'), t} }
function clauseOrder() { const c = E.layout.find(b => b.t === 'clauses'); return c ? c.slots : [] }

/* ---------- draft ---------- */
function note(o) { if (!o) return ''; const risk = o.risk || ''; const rc = /^High/.test(risk) ? 'hi' : /^(Medium|Unverified)/.test(risk) ? 'md' : '';
  return '<div class="note"><span class="r">' + esc(tr(o.label, LANG)) + '</span>' + (o.note ? ' — ' + esc(o.note.replace(/\{\{clause:(\w+)\}\}/g, (q, k) => String(clauseOrder().indexOf(k) + 1))) : '') +
    (o.basis ? '<br><span class="r">' + UI[LANG].law + ':</span> ' + esc(o.basis) : '') + (risk ? ' · <span class="r ' + rc + '">' + UI[LANG].risk + ':</span> <span class="' + rc + '">' + esc(risk) + '</span>' : '') + '</div>' }
function renderDeed() {
  pending = 0; const O = OPT(); let h = '', t = '', pn = 0;
  const pend = o => (LANG !== 'en' && o && o.text && !o.text[LANG]) ? '<span class="pend">' + UI[LANG].pend + '</span>' : '';
  for (const b of E.layout) {
    if (b.t === 'fixed') { const r = fill(tr(E.fixed[b.k], LANG)); const cls = b.s || '';
      h += cls ? `<div class="${cls}"><p>${r.h}</p></div>` : `<p>${r.h}</p>`; t += r.t + '\n\n' }
    else if (b.t === 'paras') {
      for (const it of b.items) {
        if (it.fixed) { const r = fill(tr(E.fixed[it.fixed], LANG)); pn++; h += `<p class="pn" id="fx-${it.fixed}">${pn}. ${r.h}</p>`; t += pn + '. ' + r.t + '\n\n'; continue }
        const s = E.slots.find(x => x.id === it.slot); const sel = s.multi ? S.choice[s.id] : [S.choice[s.id]];
        h += `<div class="cl" id="cl-${s.id}">`;
        s.options.filter(o => sel.includes(o.id)).forEach(o => { const r = fill(optText(o)); pn++; h += `<p class="pn" data-slot="${s.id}">${pn}. ${r.h}${pend(o)}</p>` + note(o); t += pn + '. ' + r.t + '\n\n' });
        h += '</div>' } }
    else if (b.t === 'clauses') {
      b.slots.forEach((sid, i) => { const s = E.slots.find(x => x.id === sid); const o = O[S.choice[sid]]; const body = fill(optText(o)); const suf = s.suffix ? fill(tr(s.suffix, LANG)) : null;
        h += `<div class="cl" id="cl-${sid}"><h4 data-slot="${sid}">${i + 1}. ${esc(tr(s.title, LANG))}</h4><p>${body.h}${pend(o)}</p>` + (suf ? `<p>${suf.h}</p>` : '') + note(o) + '</div>';
        t += (i + 1) + '. ' + tr(s.title, LANG).toUpperCase() + '\n' + body.t + (suf ? '\n' + suf.t : '') + '\n\n' }) } }
  $('deed').innerHTML = h; return t.trim() + '\n' }

/* ---------- checks ---------- */
function runChecks() {
  const out = []; const C = Object.fromEntries(E.checks.map(c => [c.id, c])); const ch = chosenSet(); const add = id => C[id] && out.push({level: C[id].level, message: tr(C[id].message, LANG)});
  if (E.id === 'PD-001') { const n = S.partners.length;
    if (n < 2) add('C1'); if (n > 50) add('C2'); if (S.partners.some(p => p.p_age && +p.p_age < 18)) add('C3');
    if (ch.has('PL-B') && S.partners.every(p => p.p_share)) { const tt = S.partners.reduce((a, p) => a + +p.p_share, 0); if (Math.abs(tt - 100) > 0.001) out.push({level: 'error', message: tr(C.C4.message, LANG) + ' (' + tt + '%)'}) }
    if (ch.has('INT-B') && +S.doc.interest_rate > 12) add('C5'); if ((ch.has('REM-B') || ch.has('REM-C')) && !wpList().length) add('C6');
    if ((ch.has('REM-B') || ch.has('REM-C') || ch.has('INT-B') || ch.has('INT-C')) && S.doc.commencement && S.doc.exec_date && S.doc.commencement < S.doc.exec_date) add('C11');
    if (ch.has('TERM-A')) add('C7'); if (ch.has('EXP-A')) add('C8'); }
  if (E.id === 'BAIL-001') { const d = S.doc;
    if (d.applicant_age && +d.applicant_age < 18) add('B1');
    if (ch.has('KIND-C') && /magistrate/i.test(d.court_name || '')) add('B2');
    if (ch.has('KIND-D') && d.arrest_date) { const days = (Date.now() - new Date(d.arrest_date)) / 864e5; if (days < +(d.default_days || 60)) add('B3') }
    if (ch.has('KIND-C') && (ch.has('G-LONG') || ch.has('G-DEFAULT'))) add('B4');
    if (/\b(IPC|I\.P\.C|Penal Code|CrPC|Cr\.P\.C)/i.test(d.sections || '')) add('B5'); }
  let miss = 0;
  E.fields.forEach(f => { if (!f.required || !visible(f)) return;
    if (f.scope === 'partner') S.partners.forEach(p => { if (p[f.id] == null || p[f.id] === '') miss++ });
    else if (f.type === 'partner_multi') { if (!wpList().length) miss++ } else if (S.doc[f.id] == null || S.doc[f.id] === '') miss++ });
  if (miss) out.unshift({level: 'warning', message: UI[LANG].blanks(miss)});
  if (pending) out.push({level: 'info', message: UI[LANG].pendN(pending)});
  if (E.kind === 'auto') out.unshift({level: 'warning', message: UI[LANG].autoinfo});
  E.checks.filter(c => c.rule === 'always').forEach(c => add(c.id));
  $('checks').innerHTML = out.map(c => '<div class="' + c.level + '">' + esc(c.message) + '</div>').join('') }

/* ---------- form ---------- */
function input(f, v, attrs) { const a = attrs + ' aria-label="' + esc(tr(f.label, LANG)) + '"';
  if (f.type === 'textarea') return '<textarea ' + a + ' placeholder="' + esc(f.placeholder || '') + '">' + esc(v || '') + '</textarea>';
  if (f.type === 'select') return '<select ' + a + '><option value="">' + UI[LANG].select + '</option>' + (f.choices || []).map(c => { const val = c.value || c; const lb = c.label ? tr(c.label, LANG).replace(' {r}', '').replace('{r} ', '') : c; return '<option value="' + esc(val) + '"' + (val === v ? ' selected' : '') + '>' + esc(lb) + '</option>' }).join('') + '</select>';
  if (f.type === 'partner_select') return '<select ' + a + '><option value="">' + UI[LANG].selp + '</option>' + S.partners.map((p, i) => '<option value="' + i + '"' + (String(v) === String(i) ? ' selected' : '') + '>' + esc(p.p_name || tr(E.document.party_label, LANG) + ' ' + (i + 1)) + '</option>').join('') + '</select>';
  const type = f.type === 'date' ? 'date' : (f.type === 'text' ? 'text' : 'number');
  const extra = f.type === 'percent' ? ' min="0" max="100" step="0.01"' : (f.type === 'money' || f.type === 'number') ? ' min="0" step="1"' : '';
  return '<input type="' + type + '"' + extra + ' ' + a + ' value="' + esc(v || '') + '" placeholder="' + esc(f.placeholder || '') + '">' }
const lab = (f, inner) => '<label class="f"><span>' + esc(tr(f.label, LANG)) + (f.required ? ' <b class="req">*</b>' : '') + '</span>' + inner + '</label>';
function docField(f) {
  if (f.type === 'partner_multi') return '<div class="f"><span class="lbl">' + esc(tr(f.label, LANG)) + ' <b class="req">*</b></span>' + S.partners.map((p, i) => '<label class="chk"><input type="checkbox" data-wp="' + i + '"' + (wpList().includes(i) ? ' checked' : '') + '> ' + esc(p.p_name || tr(E.document.party_label, LANG) + ' ' + (i + 1)) + '</label>').join('') + '</div>';
  return lab(f, input(f, S.doc[f.id], 'data-doc="' + f.id + '"')) }
function partnerTable(f) { return '<span class="lbl">' + esc(tr(f.label, LANG)) + ' <b class="req">*</b></span><div class="ptab">' + S.partners.map((p, i) => '<span>' + esc(p.p_name || tr(E.document.party_label, LANG) + ' ' + (i + 1)) + '</span>' + input(f, p[f.id], 'data-p="' + i + '" data-k="' + f.id + '"')).join('') + '</div>' }
function slotNumber(sid) { const co = clauseOrder(); const i = co.indexOf(sid); return i >= 0 ? (i + 1) + '.' : '•' }
function renderForm() {
  const U = UI[LANG]; let h = '';
  const groups = []; E.fields.forEach(f => { if (f.scope === 'doc' && !f.needed_by && !groups.includes(f.group)) groups.push(f.group) });
  const top = groups.filter(g => g !== 'Witnesses' && g !== 'Signing');
  top.forEach(g => { h += '<section class="grp"><h2>' + esc(U[GROUP_KEY[g]] || g) + '</h2>' + E.fields.filter(f => f.group === g && f.scope === 'doc' && !f.needed_by).map(docField).join('') + '</section>' });
  if (E.partners) {
    const pf = Object.fromEntries(E.fields.filter(f => f.group === 'Partners').map(f => [f.id, f]));
    h += '<section class="grp"><h2>' + U.partners + ' (' + S.partners.length + ')</h2>';
    S.partners.forEach((p, i) => { const a = k => 'data-p="' + i + '" data-k="' + k + '"';
      h += '<div class="pcard"><div class="ph"><span>' + esc(ordWord(i + 1, LANG) + ' ' + tr(E.document.party_label, LANG)) + '</span>' + (S.partners.length > 2 ? '<button class="x" data-del="' + i + '">' + U.rem + '</button>' : '') + '</div>';
      h += lab(pf.p_name, input(pf.p_name, p.p_name, a('p_name'))) + '<div class="row2">' + lab(pf.p_relation, input(pf.p_relation, p.p_relation, a('p_relation'))) + lab(pf.p_age, input(pf.p_age, p.p_age, a('p_age'))) + '</div>';
      h += lab(pf.p_relative, input(pf.p_relative, p.p_relative, a('p_relative'))) + lab(pf.p_address, input(pf.p_address, p.p_address, a('p_address'))) + lab(pf.p_pan, input(pf.p_pan, p.p_pan, a('p_pan'))) + '</div>' });
    h += (S.partners.length < 50 ? '<button class="btn" id="addP">' + U.add + '</button>' : '') + '</section>' }
  h += '<section class="grp"><h2>' + U.choices + '</h2>';
  const O = OPT();
  E.slots.forEach(s => {
    h += '<div class="slot" id="sl-' + s.id + '"><h3><span class="n">' + slotNumber(s.id) + '</span><span>' + esc(tr(s.title, LANG)) + '</span></h3>';
    let chosenOpts;
    if (s.multi) { chosenOpts = s.options.filter(o => S.choice[s.id].includes(o.id));
      h += s.options.map(o => '<label class="chk"><input type="checkbox" data-mslot="' + s.id + '" value="' + o.id + '"' + (S.choice[s.id].includes(o.id) ? ' checked' : '') + '> ' + esc(tr(o.label, LANG)) + '</label>').join('') }
    else { chosenOpts = [O[S.choice[s.id]]];
      if (s.options.length > 1) h += '<select data-slot="' + s.id + '" aria-label="' + esc(tr(s.title, LANG)) + '">' + s.options.map(x => '<option value="' + x.id + '"' + (x.id === S.choice[s.id] ? ' selected' : '') + '>' + esc(tr(x.label, LANG)) + '</option>').join('') + '</select>';
      else h += '<div style="font-size:14px">' + esc(tr(chosenOpts[0].label, LANG)) + ' <span style="color:var(--mute)">(' + U.std + ')</span></div>' }
    const ids = new Set(chosenOpts.map(o => o.id));
    const cf = E.fields.filter(f => f.needed_by && f.needed_by.some(x => ids.has(x)));
    if (cf.length) h += '<div class="cond">' + cf.map(f => f.scope === 'partner' ? partnerTable(f) : docField(f)).join('') + '</div>';
    const help = s.multi ? tr(s.help, LANG) : (chosenOpts[0] && chosenOpts[0].note) || tr(s.help, LANG);
    if (help) h += '<p class="hint">' + esc(String(help).replace(/\{\{clause:(\w+)\}\}/g, (q, k) => String(clauseOrder().indexOf(k) + 1))) + '</p>';
    h += '</div>' });
  h += '</section>';
  ['Signing', 'Witnesses'].forEach(g => { const fs = E.fields.filter(f => f.group === g && f.scope === 'doc'); if (fs.length) h += '<section class="grp"><h2>' + esc(U[GROUP_KEY[g]]) + '</h2>' + fs.map(docField).join('') + '</section>' });
  $('form').innerHTML = h }
function renderJump() { const co = clauseOrder();
  $('jump').innerHTML = E.slots.map(s => '<button data-jump="' + s.id + '">' + (co.includes(s.id) ? (co.indexOf(s.id) + 1) + '. ' : '') + esc(tr(s.jump || s.title, LANG)) + '</button>').join('') }
function chrome() { const U = UI[LANG];
  $('bCopy').textContent = U.copy; $('bExport').textContent = U.exp; $('bImport').textContent = U.imp; $('bPrint').textContent = U.print; $('lNotes').textContent = U.notes;
  $('bClear').textContent = U.clear; $('bReset').textContent = U.reset; document.documentElement.lang = LANG;
  $('selDoc').innerHTML = ENGINES.map(e => '<option value="' + e.id + '"' + (E && e.id === E.id ? ' selected' : '') + '>' + (e.kind === 'curated' ? '★ ' : '') + esc(tr(e.document.name, LANG)) + '</option>').join('') }

let plain = '';
function refresh(form) { if (form) renderForm(); plain = renderDeed(); runChecks(); save() }
function flash(el) { if (!el) return; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1300) }
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2000) }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast(UI[LANG].copied) } catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(UI[LANG].copied) } catch (x) {} ta.remove() } }

$('form').addEventListener('input', e => { const el = e.target;
  if (el.dataset.doc) S.doc[el.dataset.doc] = el.value; else if (el.dataset.p != null && el.dataset.k) S.partners[+el.dataset.p][el.dataset.k] = el.value; else return;
  refresh(false);
  if (el.dataset.k === 'p_name') { clearTimeout(window._nt); window._nt = setTimeout(() => { const a = document.activeElement, id = a && a.dataset.p, k = a && a.dataset.k, pos = a && a.selectionStart; renderForm(); const n = document.querySelector('[data-p="' + id + '"][data-k="' + k + '"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos) } catch (x) {} } }, 700) } });
$('form').addEventListener('change', e => { const el = e.target;
  if (el.dataset.slot) { S.choice[el.dataset.slot] = el.value; refresh(true); const d = $('cl-' + el.dataset.slot); d && d.scrollIntoView({block: 'nearest', behavior: 'smooth'}); flash(d); const s = document.querySelector('select[data-slot="' + el.dataset.slot + '"]'); s && s.focus() }
  else if (el.dataset.mslot) { const set = new Set(S.choice[el.dataset.mslot]); el.checked ? set.add(el.value) : set.delete(el.value); const s = E.slots.find(x => x.id === el.dataset.mslot); S.choice[s.id] = s.options.map(o => o.id).filter(i => set.has(i)); refresh(true); const c = document.querySelector('[data-mslot="' + s.id + '"][value="' + el.value + '"]'); c && c.focus() }
  else if (el.dataset.wp != null) { const i = +el.dataset.wp; const w = new Set(wpList()); el.checked ? w.add(i) : w.delete(i); S.doc.working_partners = [...w]; refresh(false) }
  else if (el.dataset.doc && el.tagName === 'SELECT') refresh(false) });
$('form').addEventListener('click', e => {
  if (e.target.id === 'addP') { S.partners.push({}); refresh(true); const c = document.querySelectorAll('.pcard'); c[c.length - 1].scrollIntoView({block: 'center'}); c[c.length - 1].querySelector('input').focus() }
  const d = e.target.dataset.del; if (d != null) { const i = +d; S.partners.splice(i, 1); S.doc.working_partners = wpList().filter(x => x !== i).map(x => x > i ? x - 1 : x);
    if (S.doc.managing_partner !== '' && S.doc.managing_partner != null) { const m = +S.doc.managing_partner; S.doc.managing_partner = m === i ? '' : (m > i ? m - 1 : m) } refresh(true) } });
$('jump').addEventListener('click', e => { const id = e.target.dataset.jump; if (!id) return; const d = $('cl-' + id); d && d.scrollIntoView({block: 'start', behavior: 'smooth'}); flash(d); const sl = $('sl-' + id); sl && sl.scrollIntoView({block: 'nearest', behavior: 'smooth'}); flash(sl) });
$('deed').addEventListener('click', e => { const id = e.target.closest('[data-slot]') && e.target.closest('[data-slot]').dataset.slot; if (!id) return; const sl = $('sl-' + id); sl.scrollIntoView({block: 'center', behavior: 'smooth'}); flash(sl) });
$('tNotes').addEventListener('change', e => document.body.classList.toggle('hidenotes', !e.target.checked));
$('bCopy').addEventListener('click', () => copy(plain));
$('bClear').addEventListener('click', () => { S = defaults({doc: {}, partners: [], choice: {}}); $('sampleNote').textContent = ''; refresh(true) });
$('bReset').addEventListener('click', () => { S = defaults(sample()); $('sampleNote').textContent = SAMPLES[E.id] ? UI[LANG].sample : ''; refresh(true) });
$('selDoc').addEventListener('change', e => loadEngine(e.target.value));
$('selLang').addEventListener('change', e => { LANG = e.target.value; chrome(); $('kindTag').textContent = E.kind === 'curated' ? UI[LANG].curated : UI[LANG].auto; renderJump(); refresh(true) });
if (topLevel) { $('bPrint').hidden = false; $('dDownload').hidden = false }
$('bPrint').addEventListener('click', () => { try { window.print() } catch (e) {} });
const dlg = $('dlg');
const params = () => JSON.stringify({engine: E.id, language: LANG, saved: new Date().toISOString().slice(0, 10), choice: S.choice, doc: S.doc, partners: S.partners}, null, 1);
$('bExport').addEventListener('click', () => { $('dTitle').textContent = UI[LANG].exp; $('dHelp').textContent = ''; $('dText').value = params(); $('dOk').hidden = true; $('dFile').hidden = true; $('dCopy').hidden = false; dlg.showModal() });
$('bImport').addEventListener('click', () => { $('dTitle').textContent = UI[LANG].imp; $('dHelp').textContent = ''; $('dText').value = ''; $('dOk').hidden = false; $('dFile').hidden = false; $('dCopy').hidden = true; $('dDownload').hidden = true; dlg.showModal() });
$('dClose').addEventListener('click', () => { dlg.close(); if (topLevel) $('dDownload').hidden = false });
$('dCopy').addEventListener('click', () => copy($('dText').value));
$('dDownload').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('dText').value], {type: 'application/json'})); a.download = E.id + '.json'; a.click() });
$('dFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) f.text().then(t => $('dText').value = t) });
$('dOk').addEventListener('click', () => { try { const j = JSON.parse($('dText').value); if (!j.doc) throw 0;
  if (j.engine && j.engine !== E.id) { E = ENGINES.find(x => x.id === j.engine) || E; renderJump() }
  if (j.language) { LANG = j.language; $('selLang').value = LANG }
  S = defaults({doc: j.doc, partners: j.partners || [], choice: j.choice || {}}); chrome(); refresh(true); dlg.close(); toast('OK') } catch (e) { $('dHelp').textContent = '✗' } });
let last = {}; try { last = JSON.parse(localStorage.getItem('lexifyi-engine-last')) || {} } catch (e) {}
LANG = last.lang || 'en'; $('selLang').value = LANG;
E = ENGINES.find(e => e.id === startId) || ENGINES.find(e => e.id === last.id) || ENGINES[0]; chrome(); loadEngine(E.id); chrome();
return { plain: () => plain, title: () => tr(E.document.name, LANG), engineId: () => E.id, lang: () => LANG };

}
