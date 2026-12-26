'use strict';
const $ = id => document.getElementById(id);
const KEY = 'relic-intern-v1';
const QUESTIONS = [
  'この会社に、私が質問するとよいことを3つ教えて。理由も付けて。',
  '前に聞いた会社と、どこが違う？',
  '私に合いそうな所と、合わなそうな所は？',
  'いまの話を一言で。分かりにくい言葉も説明して。',
];
const AIS = {
  Gemini: 'https://gemini.google.com/app',
  Claude: 'https://claude.ai/new',
  ChatGPT: 'https://chatgpt.com/',
};

const newTalk = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), company: '', text: '', date: new Date().toLocaleDateString('ja-JP'), use: true });
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.talks) && s.talks.length) return s;
  } catch { /* 壊れていたら新しく始める */ }
  const t = newTalk();
  return { talks: [t], current: t.id, profile: '', question: QUESTIONS[0], ai: 'Gemini', range: 'all' };
}
const state = load();
const talk = id => state.talks.find(t => t.id === id);
if (!talk(state.current)) state.current = state.talks[0].id;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { $('status').textContent = '保存できませんでした。文字をコピーして控えてください。'; }
  showPreview();
}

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
function buildPrompt() {
  const now = talk(state.current);
  const past = state.talks.filter(t => t.id !== now.id && t.use && t.text.trim());
  const parts = [
    '私は就活生です。下の「聞いた話」は会社の説明を文字起こししたもので、聞き間違いが混ざっています。意味が通らない所は推測で埋めず、怪しいと言ってください。数字や名前は勝手に直さないでください。一般論ではなく、聞いた話と私のことを根拠に答えてください。',
    '# 聞きたいこと\n' + (state.question.trim() || QUESTIONS[0]),
    `# いま聞いている話（${now.company || '会社名なし'}・${now.date}${state.range === '5' ? '・直近5分' : ''}）\n` + ((state.range === '5' ? lastFive(now.text) : now.text).trim() || '（まだありません）'),
  ];
  if (state.profile.trim()) parts.push('# 私のこと\n' + state.profile.trim());
  if (past.length) parts.push('# 前に聞いた話\n' + past.map(t => `## ${t.company || '会社名なし'}（${t.date}）\n${t.text.trim()}`).join('\n\n'));
  return parts.join('\n\n');
}
function showPreview() {
  const p = buildPrompt();
  $('preview').textContent = p;
  $('count').textContent = p.length.toLocaleString();
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 下の方法で試す */ }
  const t = document.createElement('textarea');
  t.value = text; document.body.append(t); t.select();
  const ok = document.execCommand('copy'); t.remove();
  return ok;
}
function hasTalk() {
  const ok = talk(state.current).text.trim() || state.talks.some(t => t.use && t.text.trim());
  if (!ok) $('result').textContent = 'まだ聞いた話がありません。先に「聞きはじめる」を押してください。';
  return ok;
}
$('share').hidden = !(navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent));
$('share').onclick = async () => {
  if (!hasTalk()) return;
  try { await navigator.share({ text: buildPrompt() }); $('result').textContent = '渡しました。'; }
  catch (e) { if (e.name !== 'AbortError') $('result').textContent = '共有できませんでした。「コピーして開く」を使ってください。'; }
};
$('md').onclick = () => {
  const now = talk(state.current);
  if (!now.text.trim()) { $('status').textContent = 'まだ保存する話がありません。'; return; }
  const name = now.company || '会社名なし', a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`# ${name}（${now.date}）\n\n${now.text.trim()}\n`], { type: 'text/markdown' }));
  a.download = `${name}_${now.date}`.replace(/[\\/:*?"<>|]/g, '-') + '.md';
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('give').onclick = async () => {
  if (!hasTalk()) return;
  if (!await copy(buildPrompt())) {
    $('result').textContent = 'コピーできませんでした。「渡す中身を見る」から選んでコピーしてください。'; return;
  }
  const w = window.open(AIS[state.ai], '_blank');
  if (w) w.opener = null;
  $('result').textContent = w ? `コピーしました。${state.ai}に貼り付けて送ってください。` : `コピーしました。${state.ai}を開いて貼り付けてください。`;
};

/* ---- 画面 ---- */
function render() {
  const now = talk(state.current);
  $('company').value = now.company;
  $('text').value = now.text;
  $('profile').value = state.profile;
  $('question').value = state.question;
  renderChips(); renderPast(); showPreview();
}
function renderChips() {
  $('chips').replaceChildren(...QUESTIONS.map(q => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = q;
    b.setAttribute('aria-pressed', String(q === state.question));
    b.onclick = () => { state.question = q; $('question').value = q; renderChips(); save(); };
    return b;
  }));
}
function renderPast() {
  const list = state.talks.filter(t => t.id !== state.current);
  if (!list.length) { const li = document.createElement('li'); li.textContent = '「次の会社のノートへ」を押すと、ここにたまります。'; $('past').replaceChildren(li); return; }
  $('past').replaceChildren(...list.map(t => {
    const li = document.createElement('li'), label = document.createElement('label');
    const box = document.createElement('input'); box.type = 'checkbox'; box.checked = t.use;
    box.onchange = () => { t.use = box.checked; save(); };
    const name = document.createElement('span'); name.textContent = t.company || '会社名なし';
    const info = document.createElement('small'); info.textContent = ` ${t.date}・${t.text.length.toLocaleString()}文字`;
    name.append(info); label.append(box, name);
    const open = document.createElement('button'); open.type = 'button'; open.textContent = '開く';
    open.onclick = () => { stop(); state.current = t.id; render(); save(); };
    const del = document.createElement('button'); del.type = 'button'; del.textContent = '消す';
    del.onclick = () => {
      if (!confirm(`「${t.company || '会社名なし'}」の話を消しますか？ 元に戻せません。`)) return;
      state.talks = state.talks.filter(x => x !== t); renderPast(); save();
    };
    li.append(label, open, del); return li;
  }));
}
for (const name of Object.keys(AIS)) {
  const l = document.createElement('label'), r = document.createElement('input');
  r.type = 'radio'; r.name = 'ai'; r.checked = name === state.ai;
  r.onchange = () => { state.ai = name; save(); };
  l.append(r, name); $('ais').append(l);
}
for (const r of document.querySelectorAll('[name=range]')) {
  r.checked = r.value === (state.range || 'all');
  r.onchange = () => { state.range = r.value; save(); };
}
$('company').oninput = e => { talk(state.current).company = e.target.value; save(); };
$('text').oninput = e => { talk(state.current).text = e.target.value; save(); };
$('profile').oninput = e => { state.profile = e.target.value; save(); };
$('question').oninput = e => { state.question = e.target.value; renderChips(); save(); };
$('file').onchange = async e => {
  for (const f of e.target.files) state.profile += (state.profile.trim() ? '\n\n' : '') + (await f.text()).trim();
  e.target.value = ''; $('profile').value = state.profile; save();
};
$('new').onclick = () => {
  const now = talk(state.current);
  if (!now.text.trim()) { $('status').textContent = '今の会社の話がまだ空なので、このまま使えます。'; $('company').focus(); return; }
  stop();
  const t = newTalk(); state.talks.unshift(t); state.current = t.id;
  render(); save(); $('company').focus();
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
  $('rec').setAttribute('aria-pressed', 'false'); $('rec').textContent = '聞きはじめる';
  $('status').textContent = message || '止めました。文字は保存されています。';
}
async function keepAwake() {
  try { const w = await navigator.wakeLock.request('screen'); if (wanted) wake = w; else w.release(); } catch { /* 使えない端末では何もしない */ }
}
$('rec').onclick = () => {
  if (wanted) return stop();
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) {
    $('status').textContent = 'このブラウザは文字起こしに対応していません。PCかAndroidのChromeで開いてください。'; return;
  }
  wanted = true; fails = 0;
  $('rec').setAttribute('aria-pressed', 'true'); $('rec').textContent = '聞くのをやめる';
  $('status').textContent = '聞いています。このページを開いたままにしてください。';
  listen(state.current); keepAwake();
};
document.addEventListener('visibilitychange', () => { if (wanted && !document.hidden) keepAwake(); });

render();
