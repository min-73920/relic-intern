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
const lineEl = l => { const p = el('p', 'ln'); const s = el('span'); s.append(el('u', '', l.s)); p.append(el('time', '', clock(l.at)), s); return p; };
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
  if (id !== state.current) return l;
  insert(flowLine(l), at); flush();
  return l;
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
  const p = lineEl(l), b = el('button', 'reply', 'ここにメモ'); b.type = 'button'; p.line = l;
  b.onclick = () => { setReply(l); $('note').focus(); }; p.append(b); return p;
}
let speaking = false; // いま話の途中か
function showInterim(s, at) {
  const p = $('interim'); speaking = !!s;
  if (s) $('empty').hidden = true;
  p.classList.toggle('idle', !s); p.firstElementChild.textContent = s ? clock(at) : '';
  p.lastElementChild.textContent = s || (wanted ? '次の話を待っています' : '話してることがここに文字で出ます');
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
  $('answer').replaceChildren(el('p', '', memo ? 'こう話していました' : 'メモしていませんが、こう話していました'), ...hits.map(h => lineEl(h.l)));
};

/* ---- 持ち出す ---- */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 下の方法で試す */ }
  const t = document.createElement('textarea');
  t.value = text; document.body.append(t); t.select();
  const ok = document.execCommand('copy'); t.remove();
  return ok;
}
// 貼った先のAIが、どれが話でどれが自分のメモか、メモがどの話に付くかを迷わないように、読み方を最初に書く
const headText = (t, body) => `# 説明会${t.company.trim() ? '：' + t.company.trim() : ''}（${t.date}）

説明会で話されたことの文字起こしに、聞いていた私のメモを挟んだものです。
- 時刻で始まる行は、その時刻に話されたことです。自動の文字起こしなので、聞き間違いがあります。
- 「→ 私のメモ」の行は、私が聞きながら気になって書いたことです。かっこの中は書き始めた時刻で、すぐ上の行の話に対するメモです（まだ文字になっていないと書いてある物は別です）。${body}`;
const lineText = l => `${clock(l.at)} ${l.s}`;
const memoLine = n => `→ 私のメモ（${clock(n.at)}）：${n.s || MARK}`;
// 見返しで付け直した位置も効くように、時刻ではなく画面で付いている行の下に入れる
const isWaiting = n => waiting.some(w => w.n === n);
const withNotes = (t, lines, notes) => [
  ...lines.flatMap(l => [lineText(l), ...notes.filter(n => !isWaiting(n) && around(t, n).hit === l).map(memoLine)]),
  ...notes.filter(isWaiting).map(n => `${memoLine(n)}（この時の話は、まだ文字になっていません）`),
].join('\n');
function nearNotes(t) { // 近いメモどうしで同じ話が2回出ないように、行をまとめてから並べる
  const keep = new Set(t.notes.flatMap(n => around(t, n).near)), parts = [];
  t.lines.forEach((l, i) => { if (!keep.has(l)) return; if (i && keep.has(t.lines[i - 1])) parts.at(-1).push(l); else parts.push([l]); });
  return parts.map((ls, i) => withNotes(t, ls, t.notes.filter(n => isWaiting(n) ? i === parts.length - 1 : ls.includes(around(t, n).hit)))).join('\n\n（間の話は省いています）\n\n');
}
const memoText = t => headText(t, `

## メモと、その前後の話

${t.lines.length ? nearNotes(t) : t.notes.map(memoLine).join('\n')}`);
const allText = t => headText(t, `

## 話とメモの全部

${t.lines.length ? withNotes(t, t.lines, t.notes) : t.notes.map(memoLine).join('\n')}`);
const out = async text => { $('done').textContent = await copy(text) ? 'コピーしました' : 'コピーできませんでした。.mdで保存を使ってください。'; };
$('copy').onclick = () => out(memoText(now()));
$('copyAll').onclick = () => out(allText(now()));
$('md').onclick = () => {
  const t = now(), a = el('a');
  a.href = URL.createObjectURL(new Blob([`${allText(t)}\n`], { type: 'text/markdown' }));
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
  if (gap > 7000 && loudAt > lastHeard + 4000) return say('声は届いています。文字起こしをつなぎ直しています。');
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
function rewrite(id, l, text) { // 文が空なら行ごと消す
  const t = talk(id), p = id === state.current && [...$('flow').querySelectorAll('.ln')].find(n => n.line === l);
  if (text) { l.s = text; if (p) p.querySelector('u').textContent = text; }
  else if (t) { t.lines = t.lines.filter(x => x !== l); p?.remove(); }
  save();
}
const bare = s => s.replace(/\s/g, '');
function listen(id) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const r = new SR(), seen = new Set(); // seen：もう残した文の番号
  let pending = '', began = 0, over = false, closing = 0, heardAt = Date.now(), changedAt = heardAt; // began：その文が話され始めた時刻
  r.lang = 'ja-JP'; r.interimResults = true;
  r.continuous = !/Android/i.test(navigator.userAgent); // Androidのつなぎっぱなしは同じ文が重なるため、1文ごとに聞き直す
  // Chromeは話が続くと20秒近く確定しない。待たずに、文の切れ目が来たら一覧に入れ、言い直されたらその行を書き換える
  let grown = [], rows = [], dropped = false; // grown：文が何文字まで伸びたのがいつか。rows：まだ書き換わるかもしれない行
  const split = text => text.trim().split(/\s+/).filter(Boolean).reduce((ps, w) => { if (ps.length && ps.at(-1).length < 6) ps[ps.length - 1] += w; else ps.push(w); return ps; }, []);
  const timeOf = n => grown.find(g => g.n > n)?.t || began || Date.now();
  function put(parts) {
    let n = 0;
    parts.forEach((w, i) => { if (!rows[i]) rows[i] = append(id, w, timeOf(n)); else if (rows[i].s !== w) rewrite(id, rows[i], w); n += w.length; });
    for (const l of rows.splice(parts.length)) rewrite(id, l, '');
  }
  // 確定の時に、画面に出ていた文が丸ごと抜けることがある。似た文が無ければ、その行は消さずに残す
  function fix(parts) {
    const like = (a, b) => { const g = [...bare(a)].slice(1).map((c, i) => bare(a)[i] + c); return g.filter(x => bare(b).includes(x)).length / (g.length || 1) > .3; };
    rows = rows.filter(l => bare(l.s).length < 5 || parts.some(w => like(l.s, w)));
    put(parts);
  }
  function next(text) { // 前に取り消された文の言い直しでなければ、残した行はそのまま確定にする
    if (dropped && text && !bare(text).startsWith(bare(rows[0]?.s || '').slice(0, 4))) { rows = []; grown = []; began = Date.now(); }
    if (text) dropped = false;
  }
  r.onresult = e => {
    if (over) return;
    const t = Date.now(); let p = '', fixed = false; began ||= t;
    for (let i = 0; i < e.results.length; i++) {
      const s = e.results[i][0].transcript;
      if (!e.results[i].isFinal) p += s;
      else if (!seen.has(i)) { seen.add(i); fixed = true; next(s); fix(split(s)); rows = []; grown = []; began = t; }
    }
    // 雑音や声の重なりで、確定しないまま文が取り消されることがある。長い文が急に消えたら残しておく
    if (!fixed && bare(pending).length >= 5 && bare(p).length < bare(pending).length / 3) { put(split(pending)); dropped = true; }
    next(p);
    if (bare(p).length > (grown.at(-1)?.n || 0)) grown.push({ n: bare(p).length, t });
    const parts = split(p);
    const done = Math.max(parts.length - 1, Math.min(rows.length, parts.length)); // 黙った時に先に残した行は、消さずに書き換える
    if (!dropped) put(parts.slice(0, done));
    heardAt = t; if (p !== pending) changedAt = t;
    pending = p; if (!p && !dropped) { began = 0; grown = []; }
    heard(); fails = 0;
    if (rec === r) showInterim(dropped ? '' : parts[done] || '', timeOf(parts.slice(0, done).join('').length));
  };
  r.onerror = e => {
    if (rec !== r) return;
    if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) {
      stop(e.error === 'audio-capture' ? 'マイクが見つかりません。' : e.error === 'language-not-supported' ? 'このブラウザは日本語の文字起こしに対応していません。' : NO_MIC);
    } else if (e.error === 'network' && ++fails >= 5) stop('文字起こしにつながりません。Chromeで開いているか、通信が切れていないかを確かめてください。');
  };
  function finish() { // 言いかけの文も残してから、すぐ聞き直す
    if (over) return;
    over = true; clearInterval(guard);
    if (pending) put(split(pending));
    pending = '';
    if (rec !== r) return;
    showInterim('');
    if (wanted) setTimeout(() => { if (wanted && rec === r) listen(id); }, fails * 500);
  }
  r.onend = finish;
  // Chromeの文字起こしは、終わりを知らせずに黙ることがある。声がしているのに文字が来なければ区切って聞き直す
  const guard = setInterval(() => {
    const t = Date.now();
    if (closing) { if (t - closing > 2000) { try { r.abort(); } catch { /* もう止まっている */ } finish(); } return; }
    if (pending && !dropped && t - changedAt > 2000 && rows.length < split(pending).length) { put(split(pending)); if (rec === r) showInterim(''); } // 話が途切れたら、確定を待たずに残す
    const quietFor = t - Math.max(heardAt, changedAt); // 聞き直す間は音を取りこぼすので、声がしているのに止まった時だけにする
    const stuck = quietFor > (loudAt > heardAt + 3000 ? 7000 : 60000);
    if (stuck) { closing = t; try { r.stop(); } catch { finish(); } }
  }, 500);
  rec = r;
  const track = sound || mic;
  try { track ? r.start(track) : r.start(); } catch { over = true; clearInterval(guard); stop('始められませんでした。もう一度押してください。'); }
}
const NO_MIC = 'マイクが使えません。ブラウザの設定でマイクを許可してください。';

/* ---- 音の大きさ ---- */
let mic = null, level = 0, loudAt = 0, meter = null;
function measure(track) {
  meter?.close().catch(() => {}); meter = null; level = 0; $('wave').hidden = !track;
  if (!track) return;
  const ac = meter = new AudioContext(), an = ac.createAnalyser(), buf = new Float32Array(an.fftSize = 1024);
  ac.createMediaStreamSource(new MediaStream([track])).connect(an);
  const t = setInterval(() => {
    if (meter !== ac) return clearInterval(t);
    an.getFloatTimeDomainData(buf); level = Math.sqrt(buf.reduce((n, x) => n + x * x, 0) / buf.length);
    if (level > .015) loudAt = Date.now();
    $('wave').style.setProperty('--l', Math.min(1, Math.sqrt(level) * 2.6).toFixed(2));
  }, 100);
}
function stop(message) {
  if (!wanted) return;
  wanted = false; clearInterval(watch); $('status').classList.remove('warn'); const r = rec; rec = null;
  try { r?.stop(); } catch { /* もう止まっている */ }
  const s = sound; sound = null; s?.stop(); mic?.stop(); mic = null; measure(null); $('usePc').hidden = true;
  wake?.release().catch(() => {}); wake = null;
  showInterim(''); flush();
  $('rec').classList.remove('on'); $('rec').textContent = '録音開始';
  say(message || '録音を止めました。話とメモは残っています。');
}
async function keepAwake() {
  try { const w = await navigator.wakeLock.request('screen'); if (wanted) wake = w; else w.release(); } catch { /* 使えない端末では何もしない */ }
}
async function startListening() {
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) return say('このブラウザは文字起こしに対応していません。PCかAndroidのChromeで開いてください。');
  if (navigator.brave) return say('Braveでは文字起こしが動きません。Chromeで開いてください。'); // 音声認識のサーバーにつながらず、必ずnetworkエラーになる
  wanted = true; fails = 0;
  $('rec').classList.add('on'); $('rec').textContent = '録音停止';
  heard(); showInterim(''); watch = setInterval(quiet, 2000);
  const id = state.current; keepAwake();
  if (canPc) {
    try {
      // エコー除去を入れると、PCのスピーカーから出た会社の声まで消える
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
      if (!wanted || id !== state.current) return st.getTracks().forEach(t => t.stop());
      mic = st.getAudioTracks()[0]; measure(mic);
    } catch (e) {
      if (e.name === 'NotAllowedError') return stop(NO_MIC);
      if (!wanted) return; // ほかの失敗は、ブラウザ任せのマイクで始める
    }
  }
  listen(id);
  if (matchMedia('(hover:hover)').matches) $('note').focus(); // スマホではキーボードで画面が隠れるので入れない
}
$('usePc').onclick = async () => {
  const id = state.current; let track;
  $('usePc').disabled = true;
  try { track = await pickSound(); } catch { return say('画面が選ばれなかったので、マイクのまま録音しています。'); } finally { $('usePc').disabled = false; }
  if (!track) return say('音が入っていません。もう一度押して、窓の「音声も共有」をオンにしてください。');
  if (!wanted || id !== state.current) return track.stop();
  sound = track; measure(track); const old = rec; rec = null; old?.abort?.();
  heard(); listen(id);
};
$('rec').onclick = () => wanted ? stop() : startListening();
document.addEventListener('visibilitychange', () => { if (wanted && !document.hidden) keepAwake(); });

if (now().date !== new Date().toLocaleDateString('ja-JP')) fresh(); // 日をまたいだら新しく始める
render(); showInterim('');
