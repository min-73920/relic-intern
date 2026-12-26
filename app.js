'use strict';
const $ = id => document.getElementById(id);
const KEY = 'relic-intern-v3';
const MARK = '★ 気になった'; // 何も書かずに「残す」を押した時の印

/* ---- 保存：会社ごとに、会社の話(lines)と自分のメモ(notes)。どちらも時刻(at)を持つ ---- */
const newTalk = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), company: '', date: new Date().toLocaleDateString('ja-JP'), lines: [], notes: [] });
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.talks) && s.talks.length) return s;
  } catch { /* 壊れていたら新しく始める */ }
  const t = newTalk(); return { talks: [t], current: t.id };
}
const state = load();
const talk = id => state.talks.find(t => t.id === id);
if (!talk(state.current)) state.current = state.talks[0].id;
const now = () => talk(state.current);
const nameOf = t => t.company.trim() || '会社名なし';
const used = t => t.lines.length || t.notes.length;
const clock = at => new Date(at).toTimeString().slice(0, 5);
const say = s => { $('status').textContent = s; };
const show = v => { document.body.dataset.view = v; };
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { say('保存できませんでした。メモをコピーして控えてください。'); }
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const lineEl = l => { const p = el('p', 'ln'); p.append(el('time', '', clock(l.at)), el('span', '', l.s)); return p; };
const noteEl = n => { const p = el('p', 'nt'); p.append(el('span', '', n.s || MARK), el('time', '', clock(n.at))); return p; };

/* ---- 聞いている画面：話とメモを時刻順に挟む ---- */
// 文字は話より遅れて届くが、話され始めた時刻で並べるので、先に書いたメモの上に入る
function insert(node, at) {
  const box = $('scroll'), bottom = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
  node.dataset.at = at; $('empty').hidden = true;
  let after = $('flow').lastElementChild;
  while (after && +after.dataset.at > at) after = after.previousElementSibling;
  if (after) after.after(node); else $('flow').prepend(node);
  if (bottom) box.scrollTop = box.scrollHeight;
}
function render() {
  const t = now(); $('company').value = t.company; $('flow').replaceChildren();
  for (const l of t.lines) insert(flowLine(l), l.at);
  for (const n of t.notes) insert(noteEl(n), placeOf(t, n));
  waiting.length = 0; drawQueue(); setReply(null);
  $('empty').hidden = !!used(t);
}
function append(id, s, at) {
  s = s.trim(); const t = talk(id);
  if (!s || !t) return;
  const l = { at, s }; t.lines.push(l); t.lines.sort((a, b) => a.at - b.at); save();
  if (id !== state.current) return;
  insert(flowLine(l), at); flush();
}
// 返信のメモは相手の話の時刻、ふつうのメモは書き始めた時刻に入れる
const placeOf = (t, n) => t.lines.some(l => l.at === n.to) ? n.to : n.at;
const waiting = []; // 書いたが、その時の話がまだ文字になっていないメモ（保存は済んでいる）
function drawQueue() {
  $('queue').replaceChildren(...waiting.map(w => { const p = el('p'); p.append(el('time', '', clock(w.n.at)), el('span', '', `${w.n.s || MARK}（文字起こし待ち）`)); return p; }));
}
function land(n) { const e = noteEl(n); e.classList.add('land'); insert(e, placeOf(now(), n)); }
function flush() { while (waiting.length) { const w = waiting.shift(); clearTimeout(w.timer); land(w.n); } drawQueue(); }
function wait(n) {
  const w = { n }; waiting.push(w); drawQueue();
  // 誰も話していない時は、待っても文字は来ない
  const check = () => { if (!speaking) { waiting.splice(waiting.indexOf(w), 1); drawQueue(); land(n); } else w.timer = setTimeout(check, 1000); };
  w.timer = setTimeout(check, 4000);
}
let replyTo = null;
function setReply(l) {
  replyTo = l; $('replying').hidden = !l; $('note').placeholder = l ? 'この話へのメモを書く' : 'ここにメモを書く';
  tick();
  $('replying').firstElementChild.textContent = l ? `「${l.s}」へのメモ` : '';
}
$('noReply').onclick = () => { setReply(null); $('note').focus(); };
function flowLine(l) {
  const p = lineEl(l), b = el('button', 'reply', 'ここにメモ'); b.type = 'button';
  b.onclick = () => { setReply(l); $('note').focus(); }; p.append(b); return p;
}
let speaking = false; // いま話の途中か
function showInterim(s, at) {
  const p = $('interim'); speaking = !!s;
  p.classList.toggle('idle', !s); p.firstElementChild.textContent = s ? clock(at) : '';
  p.lastElementChild.textContent = s || (wanted ? '次の話を待っています' : '会社の話がここに出ます');
  p.lastElementChild.scrollTop = 1e6;
}
let typedAt = 0; // 書き始めた時刻。書き終わる頃には話が次に進んでいるため
$('note').oninput = e => { if (!e.target.value) typedAt = 0; else typedAt ||= Date.now(); tick(); };
// メモが入る時刻。書き始めたら、その時刻で止める
function tick() { $('noteTime').textContent = clock(replyTo ? replyTo.at : typedAt || Date.now()); }
setInterval(tick, 1000);
$('noteForm').onsubmit = e => {
  e.preventDefault(); const s = $('note').value.trim(), t = now();
  if (!s && !t.lines.length && !wanted) return say('録音開始を押すと、書いたメモの横に話が残ります。');
  const n = { at: typedAt || Date.now(), s }; typedAt = 0;
  t.notes.push(n); t.notes.sort((a, b) => a.at - b.at); save();
  if (replyTo) { n.to = replyTo.at; save(); land(n); setReply(null); }
  else if (wanted) wait(n); else land(n);
  $('note').value = ''; $('note').focus(); tick();
  if (!wanted) say('メモは残しましたが、いまは録音していません。');
};

/* ---- 見返す画面 ---- */
// メモの横に付ける話：書き始めた時に話されていた文と、その前後
function around(t, n) {
  let i = t.lines.findLastIndex(l => l.at <= placeOf(t, n));
  i = Math.min(t.lines.length - 1, Math.max(0, i + (n.shift || 0)));
  return { i, near: t.lines.slice(Math.max(0, i - 1), i + 2), hit: t.lines[i] };
}
function review() {
  const t = now(); $('title').textContent = nameOf(t); $('done').textContent = ''; $('answer').replaceChildren(); $('q').value = '';
  $('copy').disabled = !t.notes.length; renderNotes(); show('review'); $('body').scrollTop = 0;
}
function renderNotes() {
  const t = now();
  if (!t.notes.length) return $('notes').replaceChildren(el('p', '', 'メモはまだありません。書かなくても、話は全部残っています。'));
  $('notes').replaceChildren(...t.notes.map(n => {
    const c = el('div', 'card'), { i, near, hit } = around(t, n); c.append(noteEl(n));
    for (const l of near) { const p = lineEl(l); if (l === hit) p.classList.add('hit'); c.append(p); }
    if (t.lines.length > 1) {
      const m = el('div', 'move');
      for (const [label, d, ok] of [['もっと前の話', -1, i > 0], ['もっと後の話', 1, i < t.lines.length - 1]]) {
        if (!ok) continue;
        const b = el('button', '', label); b.type = 'button';
        b.onclick = () => { n.shift = (n.shift || 0) + d; save(); renderNotes(); }; m.append(b);
      }
      c.append(m);
    }
    return c;
  }));
}
$('copyNow').onclick = async () => { const t = now(); say(!used(t) ? 'まだ何もありません。' : await copy(allText(t)) ? 'コピーしました。' : 'コピーできませんでした。'); };
$('finish').onclick = () => { stop(); review(); };
$('back').onclick = () => { render(); show('talk'); $('scroll').scrollTop = $('scroll').scrollHeight; };

/* ---- 後から聞く：話の中から近い所を探す ---- */
const STOP = /(って|どうだった|どんな|なんだっけ|だっけ|ですか|について|教えて|話|こと|何|は|が|の|を|に|で|と|も|か|？|\?|、|。|\s)+/g;
function find(t, q) {
  const words = q.replace(STOP, ' ').split(' ').filter(Boolean);
  const keys = [...new Set(words.flatMap(w => w.length < 3 ? [w] : [w, ...Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2))]))];
  return t.lines.map((l, i) => ({ l, i, score: keys.reduce((n, k) => n + (l.s.includes(k) ? k.length : 0), 0) }))
    .filter(x => x.score).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, 3).sort((a, b) => a.i - b.i);
}
$('askForm').onsubmit = e => {
  e.preventDefault(); const q = $('q').value.trim(), t = now();
  if (!q) return $('q').focus();
  const hits = find(t, q);
  if (!hits.length) return $('answer').replaceChildren(el('p', '', t.lines.length ? 'その言葉は見つかりませんでした。話の全部はこちらです。' : '話はまだありません。'), ...t.lines.map(lineEl));
  const memo = hits.some(h => t.notes.some(n => around(t, n).near.includes(h.l)));
  $('answer').replaceChildren(el('p', '', memo ? 'こう話していました' : 'メモには書いていませんが、こう話していました'), ...hits.map(h => lineEl(h.l)));
};

/* ---- 持ち出す ---- */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 下の方法で試す */ }
  const t = document.createElement('textarea');
  t.value = text; document.body.append(t); t.select();
  const ok = document.execCommand('copy'); t.remove();
  return ok;
}
const noteBlock = (t, n) => `■ ${n.s || MARK}\n${around(t, n).near.map(l => `　${clock(l.at)} ${l.s}`).join('\n')}`;
const memoText = t => `${nameOf(t)}（${t.date}）\n\n${t.notes.map(n => noteBlock(t, n)).join('\n\n')}`;
const allText = t => `${nameOf(t)}（${t.date}）\n\n` + [...t.lines.map(l => ({ at: l.at, s: `${clock(l.at)} ${l.s}` })), ...t.notes.map(n => ({ at: placeOf(t, n), s: `　■ ${clock(n.at)} メモ：${n.s || MARK}` }))].sort((a, b) => a.at - b.at).map(x => x.s).join('\n');
const out = async text => { $('done').textContent = await copy(text) ? 'コピーしました' : 'コピーできませんでした。.mdで保存を使ってください。'; };
$('copy').onclick = () => out(memoText(now()));
$('copyAll').onclick = () => out(allText(now()));
$('md').onclick = () => {
  const t = now(), a = el('a');
  a.href = URL.createObjectURL(new Blob([`# ${memoText(t)}\n\n## 話の全部\n\n${allText(t)}\n`], { type: 'text/markdown' }));
  a.download = `${nameOf(t)}_${t.date}`.replace(/[\\/:*?"<>|]/g, '-') + '.md';
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/* ---- 会社 ---- */
function fresh() { // 空の会社があれば使い回す
  if (!used(now())) return;
  const t = newTalk(); state.talks.unshift(t); state.current = t.id; save();
}
function renderPast() {
  const list = state.talks.filter(t => used(t) || t.company);
  if (!list.length) return $('past').replaceChildren(el('li', '', 'まだありません。'));
  $('past').replaceChildren(...list.map(t => {
    const li = el('li'), s = el('span', '', nameOf(t)); s.append(el('small', '', `${t.date} メモ${t.notes.length}個`));
    const open = el('button', 'line', '見る'), del = el('button', 'line', '消す'); open.type = del.type = 'button';
    open.onclick = () => { if (t.id !== state.current) stop(); state.current = t.id; save(); render(); review(); $('dPast').close(); };
    del.onclick = () => {
      if (!confirm(`「${nameOf(t)}」の話とメモを消しますか？ 元に戻せません。`)) return;
      if (t.id === state.current) stop();
      state.talks = state.talks.filter(x => x !== t);
      if (!state.talks.length) state.talks.push(newTalk());
      if (!talk(state.current)) state.current = state.talks[0].id;
      save(); render(); renderPast();
    };
    li.append(s, open, del); return li;
  }));
}
$('menu').onclick = () => { renderPast(); $('dPast').showModal(); };
$('company').oninput = e => { now().company = e.target.value; save(); };
$('new').onclick = () => { stop(); fresh(); render(); show('talk'); say(''); $('dPast').close(); };

/* ---- 貼り付け ---- */
$('openPaste').onclick = () => { stop(); $('dPast').close(); $('dPaste').showModal(); };
$('pasteNo').onclick = () => $('dPaste').close();
$('pasteForm').onsubmit = e => {
  e.preventDefault(); const day = new Date().setHours(0, 0, 0, 0); let last = Date.now() - 3600e3;
  const lines = $('pasteText').value.split(/\n+/).map(x => {
    const m = x.replace(/^>\s*/, '').trim().match(/^(?:(\d{1,2}):(\d{2})(?::(\d{2}))?\s+)?(.*)$/);
    last = m[1] ? Math.max(day + (m[1] * 3600 + m[2] * 60 + +(m[3] || 0)) * 1e3, last - 3600e3 * 24) : last + 5000;
    return { at: last, s: m[4].trim() };
  }).filter(l => l.s);
  if (!lines.length) return $('pasteText').focus();
  fresh(); now().lines = lines.sort((a, b) => a.at - b.at); $('pasteText').value = '';
  save(); render(); $('dPaste').close(); review();
};

/* ---- 文字起こし ---- */
let rec = null, wanted = false, fails = 0, wake = null;
let sound = null; // オンラインの時に文字にする、PCで鳴っている音。nullならマイク
// 音を直接渡せるのは新しいPC版Chromeだけ。古い物は黙ってマイクに切り替わるので、ボタンを出さない
const canPc = !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad/i.test(navigator.userAgent) && 'processLocally' in (window.SpeechRecognition || window.webkitSpeechRecognition || Object).prototype;
// 音が来ていないのに録音中と見せ続けないよう、最後に文字が届いてからの時間を見る
let lastHeard = 0, watch = 0;
function heard() {
  lastHeard = Date.now(); $('status').classList.remove('warn'); $('usePc').hidden = true;
  if (wanted) say(sound ? '録音中です。説明会の音を文字にしています。' : '録音中です。');
}
// 録音はいつもマイクで始める。イヤホンだと何も届かないので、10秒文字が来ない時だけ切り替えを出す
const offerPc = () => { $('usePc').hidden = !canPc || !!sound; };
function quiet() {
  const gap = Date.now() - lastHeard;
  if (gap > 10000) offerPc();
  if (gap < 40000) return;
  $('status').classList.add('warn'); say('40秒以上、話が届いていません。'); offerPc();
}
async function pickSound() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { suppressLocalAudioPlayback: false }, systemAudio: 'include', windowAudio: 'system', selfBrowserSurface: 'exclude' });
  const track = stream.getAudioTracks()[0];
  stream.getVideoTracks().forEach(t => t.stop()); // 映像は使わない
  if (track) track.onended = () => { if (sound === track) stop('説明会の音が止まったので、録音を止めました。'); };
  return track;
}
function listen(id) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const r = new SR(); let pending = '', began = 0; // began：その文が話され始めた時刻
  r.lang = 'ja-JP'; r.interimResults = true;
  r.continuous = !/Android/i.test(navigator.userAgent); // Androidのつなぎっぱなしは同じ文が重なるため、1文ごとに聞き直す
  r.onresult = e => {
    pending = ''; began ||= Date.now();
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const s = e.results[i][0].transcript;
      if (e.results[i].isFinal) { append(id, s, began); began = Date.now(); } else pending += s;
    }
    if (!pending) began = 0;
    heard(); fails = 0; if (rec === r) showInterim(pending, began);
  };
  r.onerror = e => {
    if (rec !== r) return;
    if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) {
      stop(e.error === 'audio-capture' ? 'マイクが見つかりません。' : e.error === 'language-not-supported' ? 'このブラウザは日本語の文字起こしに対応していません。' : 'マイクが使えません。ブラウザの設定でマイクを許可してください。');
    } else if (e.error === 'network' && ++fails >= 5) stop('文字起こしにつながりません。Chromeで開いているか、通信が切れていないかを確かめてください。');
  };
  r.onend = () => {
    append(id, pending, began || Date.now()); pending = '';
    if (rec !== r) return;
    showInterim('');
    if (wanted) setTimeout(() => { if (wanted && rec === r) listen(id); }, 200 + fails * 500);
  };
  rec = r;
  try { sound ? r.start(sound) : r.start(); } catch { stop('始められませんでした。もう一度押してください。'); }
}
function stop(message) {
  if (!wanted) return;
  wanted = false; clearInterval(watch); $('status').classList.remove('warn'); const r = rec; rec = null;
  try { r?.stop(); } catch { /* もう止まっている */ }
  const s = sound; sound = null; s?.stop(); $('usePc').hidden = true;
  wake?.release().catch(() => {}); wake = null;
  showInterim(''); flush();
  $('rec').classList.remove('on'); $('rec').textContent = '録音開始';
  say(message || '録音を止めました。話とメモは残っています。');
}
async function keepAwake() {
  try { const w = await navigator.wakeLock.request('screen'); if (wanted) wake = w; else w.release(); } catch { /* 使えない端末では何もしない */ }
}
function startListening() {
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) return say('このブラウザは文字起こしに対応していません。PCかAndroidのChromeで開いてください。');
  if (navigator.brave) return say('Braveでは文字起こしが動きません。Chromeで開いてください。'); // 音声認識のサーバーにつながらず、必ずnetworkエラーになる
  wanted = true; fails = 0;
  $('rec').classList.add('on'); $('rec').textContent = '録音停止';
  heard(); showInterim(''); watch = setInterval(quiet, 2000);
  listen(state.current); keepAwake();
  if (matchMedia('(hover:hover)').matches) $('note').focus(); // スマホではキーボードで画面が隠れるので入れない
}
$('usePc').onclick = async () => {
  const id = state.current; let track;
  $('usePc').disabled = true;
  try { track = await pickSound(); } catch { return say('画面が選ばれなかったので、マイクのまま録音しています。'); } finally { $('usePc').disabled = false; }
  if (!track) return say('音が入っていません。もう一度押して、窓の「音声も共有」をオンにしてください。');
  if (!wanted || id !== state.current) return track.stop();
  sound = track; const old = rec; rec = null; old?.abort?.();
  heard(); listen(id);
};
$('rec').onclick = () => wanted ? stop() : startListening();
document.addEventListener('visibilitychange', () => { if (wanted && !document.hidden) keepAwake(); });

if (now().date !== new Date().toLocaleDateString('ja-JP')) fresh(); // 日をまたいだら新しく始める
render(); showInterim('');
