// Everything works without this file except the search, the reading options and "Rezar devagar".
(function () {
  let root = document.documentElement;
  let $ = function (id) { return document.getElementById(id); };
  let save = function (k, v) { try { localStorage.setItem(k, v); } catch {} };
  let norm = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };

  const EN = root.lang === 'en';
  const say = function (pt, en) { return EN ? en : pt; };
  const read = function (k) { try { return localStorage.getItem(k); } catch { return null; } };
  const place = EN ? 'ler-en' : 'ler-pt';

  // Movement: none of it for people who ask their device for less.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = function (text) { return '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 4.5 4.5L19 7"/></svg>' + text; };

  // The phones on the app's page come in one after the other, the first time they are seen.
  if (!still && window.IntersectionObserver) {
    const seen = new IntersectionObserver(function (all) {
      all.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); seen.unobserve(x.target); } });
    }, { threshold: 0.08 });
    document.querySelectorAll('.shots li').forEach(function (x) {
      if (x.getBoundingClientRect().top > innerHeight - 160) { x.classList.add('wait'); seen.observe(x); }
    });
  }

  // Prayers: the morning one by day, the night one after 18h.
  let hour = new Date().getHours(), night = hour >= 18 || hour < 5;
  document.querySelectorAll('[data-hora]').forEach(function (x) { x.hidden = (x.dataset.hora === 'noite') !== night; });

  // The last chapter opened, to go on from the home page.
  const here = document.querySelector('[data-ler]');
  if (here) save(place, JSON.stringify([location.pathname.split('/').slice(EN ? -5 : -4).join('/'), here.dataset.ler]));
  const go = $('continuar');
  if (go && read(place)) {
    try {
      const last = JSON.parse(read(place));
      if (/^(en\/bible|biblia)\/[a-z0-9-]+\/\d+\/$/.test(last[0])) { go.href = go.dataset.raiz + last[0]; go.textContent = say('Continuar em ', 'Continue in ') + last[1]; }
    } catch { /* nothing saved that we can use */ }
  }

  // Share this page.
  const share = $('partilhar');
  if (share && (navigator.share || navigator.clipboard)) {
    const label = share.textContent;
    share.hidden = false;
    share.onclick = function () {
      const url = location.href.split('#')[0];
      if (navigator.share) navigator.share({ title: document.title, url: url }).catch(function () {});
      else navigator.clipboard.writeText(url).then(function () { share.innerHTML = tick(say('Link copiado', 'Link copied')); setTimeout(function () { share.textContent = label; }, 2000); }, function () {});
    };
  }

  // Listen: the phone's own voice, only when it has one in this language (European Portuguese on the Portuguese pages).
  let hush = function () {};
  const listen = $('ouvir');
  if (listen && window.speechSynthesis) {
    const label = listen.textContent;
    let voice = null, playing = 0;
    let lines = [];
    const find = function () {
      voice = speechSynthesis.getVoices().filter(function (v) { return (EN ? /^en/i : /^pt[-_]PT/i).test(v.lang); })[0] || null;
      listen.hidden = !voice;
    };
    const clear = function () { document.querySelectorAll('.t.now').forEach(function (e) { e.classList.remove('now'); }); };
    const stop = function () { playing++; speechSynthesis.cancel(); clear(); listen.textContent = label; };
    const say1 = function (n, turn) {
      if (turn !== playing) return;
      clear();
      if (n === lines.length) return stop();
      const line = lines[n], u = new SpeechSynthesisUtterance(line.textContent);
      line.classList.add('now');
      const box = line.getBoundingClientRect();
      if (box.top < 80 || box.bottom > innerHeight - 40) line.scrollIntoView({ block: 'center' });
      u.voice = voice; u.lang = voice.lang; u.rate = 0.92;
      u.onend = function () { say1(n + 1, turn); };
      u.onerror = function () { if (turn === playing) stop(); };
      speechSynthesis.speak(u);
    };
    find();
    speechSynthesis.onvoiceschanged = find;
    listen.onclick = function () {
      if (listen.textContent !== label) return stop();
      stop(); lines = document.querySelectorAll('.text .t'); listen.textContent = say('Parar', 'Stop'); say1(0, playing);
    };
    hush = stop;
    addEventListener('pagehide', stop);
  }

  // Verse of the day: the same count as the app (day of the year), with its own verses at Christmas.
  const day = $('dia');
  if (day) fetch(day.dataset.json).then(function (r) { return r.json(); }).then(function (all) {
    const now = new Date();
    const key = now.getMonth() + 1 + '-' + now.getDate();
    const plain = all.filter(function (v) { return !v.d; });
    const n = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000);
    const v = all.filter(function (x) { return x.d === key; })[0] || plain[n % plain.length];
    $('data').textContent = say('Versículo do dia, ', 'Verse of the day, ') + now.toLocaleDateString(root.lang, { day: 'numeric', month: 'long' });
    const words = v.t.split(' '), pace = Math.min(90, 1800 / words.length);
    day.querySelector('blockquote').replaceChildren.apply(day.querySelector('blockquote'), words.flatMap(function (w, i) {
      const s = document.createElement('span');
      s.className = 'word'; s.textContent = w; s.style.animationDelay = Math.round(300 + i * pace) + 'ms';
      return [s, ' '];
    }));
    const a = day.querySelector('a');
    a.href = day.dataset.up + v.p; a.textContent = v.r;
    day.hidden = false;
  }).catch(function () {});

  // Gospel of the day, one file for each month.
  const gospel = $('evangelho');
  if (gospel) {
    let at = 0;
    const show = function () {
      const turn = at, now = new Date();
      now.setDate(now.getDate() + at);
      const two = function (n) { return String(n).padStart(2, '0'); };
      const month = now.getFullYear() + '-' + two(now.getMonth() + 1);
      const none = function () {
        $('ev-ref').textContent = ''; $('ev-texto').textContent = ''; $('ev-cap').style.display = 'none';
        $('ev-fim').hidden = false;
        $('ev-data').textContent = say('Não encontrámos o Evangelho deste dia. Tenta outra vez mais tarde.', 'We could not find the Gospel for this day. Try again later.');
      };
      hush();
      fetch(gospel.dataset.json + month + '.json').then(function (r) { return r.json(); }).then(function (all) {
        if (turn !== at) return;
        const g = all[month + '-' + two(now.getDate())];
        if (!g) return none();
        $('ev-data').textContent = now.toLocaleDateString(root.lang, { weekday: 'long', day: 'numeric', month: 'long' });
        $('ev-ref').textContent = g[0];
        $('ev-texto').replaceChildren.apply($('ev-texto'), g[2].map(function (v) {
          const line = document.createElement('div'), n = document.createElement('sup'), t = document.createElement('span');
          line.className = 'v'; t.className = 't'; n.textContent = v[0]; t.textContent = v[1];
          line.append(n, t);
          return line;
        }));
        $('ev-cap').style.display = ''; $('ev-cap').href = gospel.dataset.up + g[1];
        $('ev-fim').hidden = false;
      }).catch(function () { if (turn === at) none(); });
    };
    $('ev-antes').onclick = function () { at--; show(); gospel.scrollIntoView(); };
    $('ev-depois').onclick = function () { at++; show(); gospel.scrollIntoView(); };
    show();
  }

  // The Bible in a year: the days read are kept on this device, the same ones for both languages.
  const year = $('ano');
  if (year) {
    let done = {};
    try { done = JSON.parse(read('ano')) || {}; } catch { /* nothing saved that we can use */ }
    const days = Array.from(document.querySelectorAll('[data-dia]'));
    const paint = function () {
      let next = null, n = 0;
      days.forEach(function (d) {
        const on = !!done[d.dataset.dia];
        d.querySelector('input').checked = on;
        if (on) n++; else next = next || d;
      });
      $('ano-conta').textContent = n ? n + say(' de 365 dias lidos', ' of 365 days read') : say('Começa por aqui', 'Start here');
      $('ano-dia').textContent = next ? next.querySelector('b').textContent : say('Leste a Bíblia toda!', 'You have read the whole Bible!');
      $('ano-ler').innerHTML = next ? next.querySelector('.reads').innerHTML : '';
      $('ano-feito').hidden = !next;
      year.dataset.agora = next ? next.dataset.dia : '';
    };
    const mark = function (d, on) {
      if (on) done[d] = 1; else delete done[d];
      save('ano', JSON.stringify(done));
      paint();
    };
    days.forEach(function (d) { d.querySelector('input').onchange = function (e) { mark(d.dataset.dia, e.target.checked); }; });
    const read1 = $('ano-feito'), label = read1.textContent;
    read1.onclick = function () {
      if (still) return mark(year.dataset.agora, true);
      // Kept at once; the next day comes in after the tick is drawn.
      done[year.dataset.agora] = 1; save('ano', JSON.stringify(done));
      read1.disabled = true; read1.innerHTML = tick(say('Dia lido', 'Day read'));
      setTimeout(function () { read1.disabled = false; read1.textContent = label; paint(); }, 1100);
    };
    paint();
    year.hidden = false;
  }

  // How long to read the Bible.
  const calc = $('calc');
  if (calc) {
    const count = function () {
      const n = Math.ceil(calc.elements.o.value / calc.elements.m.value);
      const end = new Date(); end.setDate(end.getDate() + n - 1);
      $('fim').textContent = end.toLocaleDateString(root.lang, { day: 'numeric', month: 'long', year: 'numeric' });
      $('dias').textContent = n + say(' dias', ' days');
    };
    calc.hidden = false; calc.onchange = count; count();
  }

  // Reading options: letter size and Papel/Noite, kept on this device.
  let menu = $('opcoes');
  if (menu && menu.showModal) {
    let size = function () { return parseInt(getComputedStyle(root).getPropertyValue('--fs'), 10) || 18; };
    let paint = function () {
      $('fs').textContent = size();
      let night = root.classList.contains('noite');
      $('papel').setAttribute('aria-pressed', !night);
      $('noite').setAttribute('aria-pressed', night);
    };
    let setSize = function (n) { n = Math.min(30, Math.max(15, n)); root.style.setProperty('--fs', n + 'px'); save('fs', n); paint(); };
    let setNight = function (on) { root.classList.toggle('noite', on); save('tema', on ? 'noite' : 'papel'); paint(); };
    $('aa').hidden = false;
    $('aa').onclick = function () { paint(); menu.showModal(); };
    $('menos').onclick = function () { setSize(size() - 1); };
    $('mais').onclick = function () { setSize(size() + 1); };
    $('papel').onclick = function () { setNight(false); };
    $('noite').onclick = function () { setNight(true); };
    menu.onclick = function (e) { if (e.target === menu) menu.close(); };
  }

  // Slow prayer: one verse at a time.
  let pray = $('rezar'), start = $('comecar');
  if (pray && start && pray.showModal) {
    let i = 0;
    let verses = [].map.call(document.querySelectorAll('.text .t'), function (e) { return e.textContent; }).filter(function (t) { return !/^(Ámen|Amen)\.$/.test(t); });
    let show = function () {
      let end = i === verses.length;
      $('conta').textContent = end ? say('Fim', 'The end') : i + 1 + say(' de ', ' of ') + verses.length;
      $('now').textContent = end ? say('Fica um momento em silêncio. Diz a Deus, por palavras tuas, o que levas daqui.', 'Stay in silence for a moment. Tell God, in your own words, what you take with you.') : verses[i];
      $('seguinte').textContent = end ? say('Ámen', 'Amen') : say('Continuar', 'Continue');
      $('atras').style.visibility = i ? 'visible' : 'hidden';
    };
    start.hidden = false;
    start.onclick = function () { i = 0; show(); pray.showModal(); $('seguinte').focus(); };
    $('seguinte').onclick = function () { if (i === verses.length) pray.close(); else { i++; show(); pray.scrollTop = 0; } };
    $('atras').onclick = function () { if (i) { i--; show(); } };
    $('fechar').onclick = function () { pray.close(); };
  }

  // Search: "salmo 91" or "João 3:16" goes to the place; anything else looks for the words in the whole Bible.
  let out = $('resultados');
  if (!out) return;
  let LIMIT = 100, bible = null;
  let q = (new URLSearchParams(location.search).get('q') || '').trim();
  $('q').value = q;
  if (!q) return;
  let status = $('estado');
  status.textContent = say('A procurar…', 'Searching…');
  fetch(out.dataset.json).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { bible = d; run(); })
    .catch(function () { status.textContent = say('Não foi possível procurar agora. Vê a tua ligação à internet e tenta outra vez.', 'We couldn’t search just now. Check your connection and try again.'); });

  function lookup() {
    let m = norm(q).match(/^(.*?[a-z.])\s*(\d+)?(?:\s*[:.,\s]\s*(\d+))?$/);
    if (!m) return null;
    let name = m[1].replace(/\./g, '').replace(/\s+/g, ' ').trim();
    let bare = name.replace(/\s/g, '');
    let find = function (f) { return bible.filter(f)[0]; };
    let b = find(function (x) { return norm(x.n) === name || norm(x.n).replace(/\s/g, '') === bare || norm(x.a) === bare; }) ||
      (/^(salmo|psalm|sl|ps)$/.test(name) && find(function (x) { return /^(salmos|psalms)$/.test(x.s); })) ||
      (/^(atos|actos)$/.test(name) && find(function (x) { return x.s === 'atos-dos-apostolos'; })) ||
      (/^(song of solomon|canticles)$/.test(name) && find(function (x) { return x.s === 'song-of-songs'; })) ||
      (m[2] && name.length > 2 && find(function (x) { return norm(x.n).indexOf(name) === 0; }));
    if (!b) return null;
    if (!m[2]) return out.dataset.biblia + b.s + '/';
    let ch = b.c[m[2] - 1];
    if (!ch) return null;
    return out.dataset.biblia + b.s + '/' + Number(m[2]) + '/' + (m[3] && ch.some(function (v) { return v[0] === Number(m[3]); }) ? '#v' + Number(m[3]) : '');
  }

  function run() {
    const to = lookup();
    if (to) return location.replace(to);
    if (q.length < 3) { status.textContent = say('Escreve pelo menos 3 letras.', 'Type at least 3 letters.'); return; }
    let want = norm(q), n = 0, list = document.createDocumentFragment();
    bible.some(function (b) {
      return b.c.some(function (ch, ci) {
        return ch.some(function (v) {
          let at = norm(v[1]).indexOf(want);
          if (at < 0) return false;
          if (++n > LIMIT) return true;
          let li = document.createElement('li'), a = document.createElement('a'), t = document.createElement('span'), r = document.createElement('b'), m = document.createElement('mark');
          li.className = 'hit';
          a.href = out.dataset.biblia + b.s + '/' + (ci + 1) + '/#v' + v[0];
          r.textContent = b.n + ' ' + (ci + 1) + ', ' + v[0];
          t.className = 't';
          m.textContent = v[1].substr(at, want.length);
          t.append(v[1].slice(0, at), m, v[1].slice(at + want.length));
          a.append(r, t); li.append(a); list.append(li);
          return false;
        });
      });
    });
    out.append(list);
    status.textContent = !n ? say('Não encontrámos «' + q + '». Experimenta só uma palavra, ou um lugar como «João 3».', 'We didn’t find “' + q + '”. Try a single word, or a place like “John 3”.')
      : n > LIMIT ? say('Mais de ' + LIMIT + ' versículos. Junta outra palavra para encontrares mais depressa.', 'More than ' + LIMIT + ' verses. Add another word to narrow it down.')
        : n === 1 ? say('1 versículo', '1 verse') : n + say(' versículos', ' verses');
  }
})();
