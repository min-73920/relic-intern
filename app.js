'use strict';
const $ = id => document.getElementById(id);
const KEY = 'relic-intern-v1';
const QUESTIONS = [
  { label: '何を質問する？', ask: 'この会社に私が質問するとよいことを3つ教えて。理由も付けて。' },
  { label: '今の話の意味は？', ask: '今の話を一言でまとめて。分かりにくい言葉があれば説明して。' },
  { label: '私に合いそう？', ask: 'この会社の私に合いそうな所と合わなそうな所を教えて。', needs: 'me' },
  { label: '前の会社とどう違う？', ask: '前に聞いた会社とどこが違うか教えて。', needs: 'past' },
];
const AIS = { Gemini: 'https://gemini.google.com/app', Claude: 'https://claude.ai/new', ChatGPT: 'https://chatgpt.com/' };

const newTalk = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), company: '', text: '', date: new Date().toLocaleDateString('ja-JP'), use: true });
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.talks) && s.talks.length) return s;
  } catch { /* 壊れていたら新しく始める */ }
  const t = newTalk();
  return { talks: [t], current: t.id, profile: '', ai: 'Gemini', range: 'all' };
}
const state = load();
const talk = id => state.talks.find(t => t.id === id);
if (!talk(state.current)) state.current = state.talks[0].id;
if (!AIS[state.ai]) state.ai = 'Gemini';
const say = s => { $('status').textContent = s; };
const pastTalks = () => state.talks.filter(t => t.id !== state.current && t.text.trim());

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { say('保存できませんでした。文字をコピーして控えてください。'); }
}
function show(view) { document.body.dataset.view = view; }

/* ---- AIに渡す文 ---- */
// 各行の頭の時刻を見て、最後の発言から5分前までを残す。時刻の無い（貼り付けた）文は全部渡す
function lastFive(text) {
  const lines = text.split('\n');
  const mins = lines.map(l => { const m = l.match(/^(\d{1,2}):(\d{2}) /); return m ? m[1] * 60 + +m[2] : null; });
  const end = mins.findLast(m => m !== null);
  if (end === undefined) return text;
  const from = mins.findIndex(m => m !== null && (end - m + 1440) % 1440 <= 5);
  return lines.slice(from).join('\n');
}
function buildPrompt(ask) {
  const now = talk(state.current), five = state.range === '5';
  const past = pastTalks().filter(t => t.use);
  const parts = [
    '私は就活生です。下の「聞いた話」は会社の説明を文字起こししたもので、聞き間違いが混ざっています。意味が通らない所は推測で埋めず、怪しいと言ってください。数字や名前は勝手に直さないでください。一般論ではなく、聞いた話と私のことを根拠に答えてください。',
    '# 聞きたいこと\n' + ask,
    `# いま聞いている話（${now.company || '会社名なし'}・${now.date}${five ? '・直近5分' : ''}）\n` + ((five ? lastFive(now.text) : now.text).trim() || '（まだありません）'),
  ];
  if (state.profile.trim()) parts.push('# 私のこと\n' + state.profile.trim());
  if (past.length) parts.push('# 前に聞いた話\n' + past.map(t => `## ${t.company || '会社名なし'}（${t.date}）\n${t.text.trim()}`).join('\n\n'));
  return parts.join('\n\n');
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 下の方法で試す */ }
  const t = document.createElement('textarea');
  t.value = text; document.body.append(t); t.select();
  const ok = document.execCommand('copy'); t.remove();
  return ok;
}
let given = '';
function done(title, how, prompt, open) {
  given = prompt;
  $('result').textContent = title; $('how').textContent = how;
  $('preview').textContent = prompt; $('count').textContent = prompt.length.toLocaleString();
  $('previewBox').open = open;
  $('again').textContent = `${state.ai}を開く`; $('again').href = AIS[state.ai];
  if (!$('dDone').open) $('dDone').showModal();
}
async function give(ask) {
  if (!talk(state.current).text.trim()) return say('まだ話が文字になっていません。');
  const prompt = buildPrompt(ask);
  if (!await copy(prompt)) return done('コピーできませんでした', '下の文を選んでコピーし、AIに貼り付けてください。', prompt, true);
  const w = window.open(AIS[state.ai], '_blank');
  if (w) w.opener = null;
  done('コピーしました', `${state.ai}に貼り付けて送ってください。今の話も一緒に入っています。`, prompt, false);
}
$('share').hidden = !(navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent));
$('share').onclick = async () => {
  try { await navigator.share({ text: given }); }
  catch (e) { if (e.name !== 'AbortError') $('how').textContent = '共有できませんでした。AIを開いて貼り付けてください。'; }
};

/* ---- 画面 ---- */
$('questions').append(...QUESTIONS.map(q => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = q.label;
  b.onclick = () => {
    if (q.needs === 'me' && !state.profile.trim()) return $('dMe').showModal();
    if (q.needs === 'past' && !pastTalks().some(t => t.use)) return say(pastTalks().length ? '会社一覧で、比べる会社に印を付けてください。' : '前に聞いた会社がまだありません。2社目から比べられます。');
    give(q.ask);
  };
  return b;
}));
$('free').onsubmit = e => {
  e.preventDefault(); const q = $('question').value.trim();
  if (q) give(q); else $('question').focus();
};
function render() {
  const now = talk(state.current);
  $('company').value = now.company; $('text').value = now.text; $('profile').value = state.profile;
  $('range').value = state.range === '5' ? '5' : 'all';
  $('openPast').hidden = !state.talks.some(t => t.text.trim());
  $('openMe').textContent = state.profile.trim() ? '自分のこと（入力済み）' : '自分のこと（まだ）';
  $('openPast2').textContent = `前の会社（${pastTalks().filter(t => t.use).length}社）`;
  renderPast();
}
function renderPast() {
  const list = state.talks.filter(t => t.text.trim() || t.company);
  if (!list.length) { const li = document.createElement('li'); li.textContent = 'まだありません。'; $('past').replaceChildren(li); return; }
  $('past').replaceChildren(...list.map(t => {
    const current = t.id === state.current, name = t.company || '会社名なし';
    const li = document.createElement('li'), label = document.createElement('label'), text = document.createElement('span');
    text.textContent = name;
    const info = document.createElement('small'); info.textContent = `${t.date} ${t.text.length.toLocaleString()}文字${current ? '（今の話）' : ''}`;
    text.append(info);
    if (!current) {
      const box = document.createElement('input'); box.type = 'checkbox'; box.checked = t.use;
      box.onchange = () => { t.use = box.checked; save(); render(); };
      label.append(box);
    }
    label.append(text);
    const open = document.createElement('button'); open.type = 'button'; open.className = 'line'; open.textContent = '開く';
    open.onclick = () => { if (!current) stop(); state.current = t.id; save(); render(); show('talk'); $('dPast').close(); };
    const del = document.createElement('button'); del.type = 'button'; del.className = 'line'; del.textContent = '消す';
    del.onclick = () => {
      if (!confirm(`「${name}」の話を消しますか？ 元に戻せません。`)) return;
      if (current) stop();
      state.talks = state.talks.filter(x => x !== t);
      if (!state.talks.length) state.talks.push(newTalk());
      if (current) { state.current = state.talks[0].id; }
      save(); render();
    };
    li.append(label, open, del); return li;
  }));
}
for (const name of Object.keys(AIS)) $('ai').append(new Option(name, name, false, name === state.ai));
$('ai').onchange = e => { state.ai = e.target.value; save(); };
$('range').onchange = e => { state.range = e.target.value; save(); };
$('company').oninput = e => { talk(state.current).company = e.target.value; save(); };
$('text').oninput = e => { talk(state.current).text = e.target.value; save(); };
$('profile').oninput = e => { state.profile = e.target.value; save(); };
$('file').onchange = async e => {
  for (const f of e.target.files) state.profile += (state.profile.trim() ? '\n\n' : '') + (await f.text()).trim();
  e.target.value = ''; $('profile').value = state.profile; save();
};
$('dMe').onclose = render;
$('openMe').onclick = () => $('dMe').showModal();
for (const id of ['openPast', 'openPast2', 'menu']) $(id).onclick = () => { render(); $('dPast').showModal(); };
$('openPreview').onclick = () => done('AIに渡す文', '質問を押すと、この文がコピーされます。', buildPrompt('（押した質問が入ります）'), true);
function fresh() { // 空の会社があれば使い回す
  if (!talk(state.current).text.trim()) return;
  const t = newTalk(); state.talks.unshift(t); state.current = t.id; save();
}
$('new').onclick = () => { stop(); fresh(); render(); say(''); show('talk'); $('dPast').close(); $('company').focus(); };
$('paste').onclick = () => { fresh(); render(); show('talk'); say('聞いた話の文字をここに貼り付けてください。'); $('text').focus(); };
$('md').onclick = () => {
  const now = talk(state.current);
  if (!now.text.trim()) return alert('まだ保存する話がありません。');
  const name = now.company || '会社名なし', a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`# ${name}（${now.date}）\n\n${now.text.trim()}\n`], { type: 'text/markdown' }));
  a.download = `${name}_${now.date}`.replace(/[\\/:*?"<>|]/g, '-') + '.md';
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/* ---- 文字起こし ---- */
let rec = null, wanted = false, fails = 0, wake = null;
function append(id, s) {
  s = s.trim(); const t = talk(id);
  if (!s || !t) return;
  t.text += (t.text && !t.text.endsWith('\n') ? '\n' : '') + new Date().toTimeString().slice(0, 5) + ' ' + s;
  if (id === state.current) {
    const box = $('text'), bottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    const a = box.selectionStart, b = box.selectionEnd;
    box.value = t.text;
    if (document.activeElement === box) box.setSelectionRange(a, b);
    if (bottom) box.scrollTop = box.scrollHeight;
  }
  save();
}
function listen(id) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const r = new SR(); let pending = '';
  r.lang = 'ja-JP'; r.interimResults = true;
  r.continuous = !/Android/i.test(navigator.userAgent); // Androidのつなぎっぱなしは同じ文が重なるため、1文ごとに聞き直す
  r.onresult = e => {
    pending = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const s = e.results[i][0].transcript;
      if (e.results[i].isFinal) append(id, s); else pending += s;
    }
    fails = 0; if (rec === r) $('interim').textContent = pending;
  };
  r.onerror = e => {
    if (rec !== r) return;
    if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) {
      stop(e.error === 'audio-capture' ? 'マイクが見つかりません。' : e.error === 'language-not-supported' ? 'このブラウザは日本語の文字起こしに対応していません。' : 'マイクが使えません。ブラウザの設定でマイクを許可してください。');
    } else if (e.error === 'network' && ++fails >= 5) stop('文字起こしにつながりません。通信を確かめて、もう一度押してください。');
  };
  r.onend = () => {
    append(id, pending); pending = '';
    if (rec !== r) return;
    $('interim').textContent = '';
    if (wanted) setTimeout(() => { if (wanted && rec === r) listen(id); }, 200 + fails * 500);
  };
  rec = r;
  try { r.start(); } catch { stop('始められませんでした。もう一度押してください。'); }
}
function stop(message) {
  if (!wanted) return;
  wanted = false; const r = rec; rec = null;
  try { r?.stop(); } catch { /* もう止まっている */ }
  wake?.release().catch(() => {}); wake = null;
  $('interim').textContent = '';
  $('rec').setAttribute('aria-pressed', 'false'); $('rec').textContent = '続きを聞く';
  say(message || '止めました。文字は残っています。');
}
async function keepAwake() {
  try { const w = await navigator.wakeLock.request('screen'); if (wanted) wake = w; else w.release(); } catch { /* 使えない端末では何もしない */ }
}
function startListening() {
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) return say('このブラウザは文字起こしに対応していません。PCかAndroidのChromeで開いてください。');
  wanted = true; fails = 0;
  $('rec').setAttribute('aria-pressed', 'true'); $('rec').textContent = '止める';
  say('聞いています。この画面を開いたままにしてください。');
  listen(state.current); keepAwake();
}
$('rec').onclick = () => wanted ? stop() : startListening();
$('begin').onclick = () => { fresh(); render(); show('talk'); startListening(); };
document.addEventListener('visibilitychange', () => { if (wanted && !document.hidden) keepAwake(); });

render();
