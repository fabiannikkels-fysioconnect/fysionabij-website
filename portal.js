(function () {
  'use strict';
  var SUPABASE_URL = 'https://tjjvenxgxgauyfydywib.supabase.co';
  var PUBLISHABLE_KEY = 'sb_publishable_7lQGT_uWmtF05cGDOBAueA_ZSplmWg_';
  var client = window.supabase.createClient(SUPABASE_URL, PUBLISHABLE_KEY);

  var $ = function (id) { return document.getElementById(id); };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  // Alleen https-links worden een knop; alles anders wordt genegeerd.
  function safeUrl(value) {
    if (typeof value !== 'string') return null;
    try {
      var u = new URL(value);
      return u.protocol === 'https:' ? u.href : null;
    } catch (e) { return null; }
  }

  function videoButton(url) {
    var href = safeUrl(url);
    if (!href) return null;
    var a = el('a', 'btn btn-video', '▶ Bekijk video');
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  function showLogin() {
    $('view-home').hidden = true;
    $('view-login').hidden = false;
    $('logout').hidden = true;
    document.title = 'Inloggen – FysioNabij';
  }

  function showHome() {
    $('view-login').hidden = true;
    $('view-home').hidden = false;
    $('logout').hidden = false;
    document.title = 'Mijn oefeningen – FysioNabij';
  }

  function message(container, text) {
    container.appendChild(el('p', 'muted', text));
  }

  async function loadProfile(userId) {
    var res = await client.from('profiles')
      .select('role, full_name, practice_id, practices(name)')
      .eq('id', userId).maybeSingle();
    if (res.error) throw res.error;
    return res.data;
  }

  function renderPrograms(container, programs) {
    container.appendChild(el('h2', null, 'Mijn oefenprogramma’s'));
    if (!programs.length) {
      message(container, 'Je fysiotherapeut heeft nog geen oefenprogramma voor je klaargezet.');
      return;
    }
    programs.forEach(function (program) {
      var card = el('div', 'card');
      card.appendChild(el('h3', null, program.title || 'Oefenprogramma'));
      var items = (program.program_items || []).slice().sort(function (a, b) {
        return (a.sort_order || 0) - (b.sort_order || 0);
      });
      if (!items.length) message(card, 'Dit programma bevat nog geen oefeningen.');
      items.forEach(function (item) {
        var ex = item.exercises || {};
        var row = el('div', 'item');
        var head = el('h3', null, ex.title || 'Oefening');
        if (item.sets && item.reps) head.appendChild(el('span', 'pill', item.sets + ' × ' + item.reps));
        row.appendChild(head);
        if (ex.description) row.appendChild(el('p', 'muted', ex.description));
        var btn = videoButton(ex.video_url);
        if (btn) row.appendChild(btn);
        card.appendChild(row);
      });
      container.appendChild(card);
    });
  }

  function renderLibrary(container, exercises) {
    container.appendChild(el('h2', null, 'Oefeningen van je praktijk'));
    if (!exercises.length) {
      message(container, 'Er staan nog geen oefeningen in de bibliotheek. Voeg ze toe in de app via “Mijn oefeningen”.');
      return;
    }
    var card = el('div', 'card');
    exercises.forEach(function (ex) {
      var row = el('div', 'item');
      row.appendChild(el('h3', null, ex.title));
      if (ex.description) row.appendChild(el('p', 'muted', ex.description));
      var btn = videoButton(ex.video_url);
      if (btn) row.appendChild(btn);
      card.appendChild(row);
    });
    container.appendChild(card);
    container.appendChild(el('p', 'note', 'Oefeningen toevoegen of aanpassen en schema’s toewijzen doe je in de app.'));
  }

  // ---------- Behandeltraject ----------
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) {
    var n = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function progressPercent(start, goal, current) {
    if (current === null || current === undefined) return 0;
    var span = start - goal;
    if (span <= 0) return 0;
    var p = (start - current) / span;
    return Math.max(0, Math.min(1, p)) * 100;
  }
  function lerpColor(t) {
    var a = [0x0B, 0xB3, 0xBE], b = [0x06, 0x2B, 0x59];
    var c = a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); });
    return 'rgb(' + c.join(',') + ')';
  }
  function polar(cx, cy, r, deg) {
    var rad = (deg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  }
  function arcPath(cx, cy, r, a0, a1) {
    var p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a1);
    var large = (a1 - a0) > 180 ? 1 : 0;
    return 'M ' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2);
  }
  function ring(pct, size) {
    var stroke = size * 0.17, r = (size - stroke) / 2, c = size / 2;
    var svg = svgEl('svg', { width: size, height: size, viewBox: '0 0 ' + size + ' ' + size, role: 'img', 'aria-label': Math.round(pct) + ' procent' });
    var filled = pct / 10, gap = 4;
    for (var i = 0; i < 10; i++) {
      var a0 = i * 36 + gap / 2, a1 = (i + 1) * 36 - gap / 2;
      svg.appendChild(svgEl('path', { d: arcPath(c, c, r, a0, a1), fill: 'none', 'stroke-width': stroke, class: 'ring-track' }));
      var frac = Math.max(0, Math.min(1, filled - i));
      if (frac > 0) {
        svg.appendChild(svgEl('path', { d: arcPath(c, c, r, a0, a0 + (a1 - a0) * frac), fill: 'none', 'stroke-width': stroke, stroke: lerpColor(i / 9) }));
      }
    }
    var t = svgEl('text', { x: c, y: c, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': size * 0.26, class: 'ring-pct' });
    t.textContent = Math.round(pct) + '%';
    svg.appendChild(t);
    return svg;
  }
  function scoreLine(start, now, goal) {
    var row = el('div', 'scoreline');
    [['Begin', start], ['Nu', now], ['Doel', goal]].forEach(function (x, i) {
      if (i > 0) row.appendChild(el('span', 'muted', '→'));
      var d = el('div');
      d.appendChild(el('small', null, x[0]));
      d.appendChild(el('strong', null, x[1] === null || x[1] === undefined ? '–' : x[1]));
      row.appendChild(d);
    });
    return row;
  }
  function dmy(d) {
    return ('0' + d.getDate()).slice(-2) + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + d.getFullYear();
  }
  function parseDay(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

  async function renderPlan(container, userId) {
    var res = await client.from('treatment_plans')
      .select('id, title, start_date, weeks, nprs_start, nprs_goal, plan_activities(id, sort_order, name, start_score, goal_score)')
      .eq('patient_id', userId).eq('active', true)
      .order('created_at', { ascending: false }).limit(1);
    if (res.error) throw res.error;
    var plan = (res.data || [])[0];
    container.appendChild(el('h2', null, 'Mijn behandeltraject'));
    if (!plan) {
      message(container, 'Je fysiotherapeut heeft nog geen behandeltraject voor je ingesteld.');
      return;
    }
    var acts = (plan.plan_activities || []).slice().sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });
    var latest = {}, lastDate = null;
    if (acts.length) {
      var ci = await client.from('plan_checkins').select('activity_id, checked_on, score')
        .in('activity_id', acts.map(function (a) { return a.id; }))
        .order('checked_on', { ascending: false });
      if (ci.error) throw ci.error;
      (ci.data || []).forEach(function (c) {
        if (!(c.activity_id in latest)) latest[c.activity_id] = c.score;
        var d = parseDay(c.checked_on);
        if (!lastDate || d > lastDate) lastDate = d;
      });
    }
    var since = new Date(); since.setDate(since.getDate() - 6);
    var sinceStr = since.getFullYear() + '-' + ('0' + (since.getMonth() + 1)).slice(-2) + '-' + ('0' + since.getDate()).slice(-2);
    var lg = await client.from('program_logs').select('pain_score').eq('patient_id', userId).gte('logged_on', sinceStr);
    if (lg.error) throw lg.error;
    var scores = (lg.data || []).map(function (l) { return l.pain_score; }).filter(function (v) { return v !== null && v !== undefined; });
    var nprsNow = scores.length ? scores.reduce(function (a, b) { return a + b; }, 0) / scores.length : null;

    var start = parseDay(plan.start_date);
    var end = new Date(start); end.setDate(end.getDate() + plan.weeks * 7);
    var week = Math.max(1, Math.min(plan.weeks, Math.floor((new Date() - start) / 86400000 / 7) + 1));

    var card = el('div', 'card');
    var head = el('div', 'plan-head');
    head.appendChild(el('h3', null, plan.title));
    head.appendChild(el('span', 'pill', 'Week ' + week + ' van ' + plan.weeks));
    card.appendChild(head);
    card.appendChild(el('p', 'muted', dmy(start) + ' t/m ' + dmy(end)));

    if (acts.length) {
      var main = acts[0];
      var mp = progressPercent(main.start_score, main.goal_score, latest[main.id]);
      var box = el('div', 'ring-box');
      box.appendChild(el('p', 'ring-label', 'Hoofddoel'));
      box.appendChild(el('p', 'ring-title', main.name));
      box.appendChild(ring(mp, 200));
      box.appendChild(el('p', 'ring-left', mp >= 100 ? 'Doel bereikt!' : 'Nog ' + Math.round(100 - mp) + '% te gaan'));
      box.appendChild(scoreLine(main.start_score, latest[main.id], main.goal_score));
      card.appendChild(box);
    }
    var grid = el('div', 'mini-grid');
    acts.slice(1).forEach(function (a) {
      var b = el('div', 'ring-box');
      b.appendChild(ring(progressPercent(a.start_score, a.goal_score, latest[a.id]), 110));
      b.appendChild(el('p', 'ring-title', a.name));
      b.appendChild(scoreLine(a.start_score, latest[a.id], a.goal_score));
      grid.appendChild(b);
    });
    var nb = el('div', 'ring-box');
    nb.appendChild(ring(progressPercent(plan.nprs_start, plan.nprs_goal, nprsNow), 110));
    nb.appendChild(el('p', 'ring-title', 'Pijn (NPRS)'));
    nb.appendChild(scoreLine(plan.nprs_start, nprsNow === null ? null : Math.round(nprsNow * 10) / 10, plan.nprs_goal));
    grid.appendChild(nb);
    card.appendChild(grid);
    card.appendChild(el('p', 'note', 'Een lagere score is beter. Je vult je klachten in via de app.'));
    container.appendChild(card);
  }

  async function renderHome(user) {
    var content = $('content');
    content.replaceChildren();
    var profile = await loadProfile(user.id);
    if (!profile) {
      $('welcome').textContent = 'Welkom';
      $('practice').textContent = '';
      message(content, 'Je account is nog niet gekoppeld aan een praktijk. Maak je account eerst af in de app met je uitnodigingscode.');
      return;
    }
    $('welcome').textContent = 'Welkom' + (profile.full_name ? ', ' + profile.full_name : '');
    $('practice').textContent = profile.practices && profile.practices.name ? profile.practices.name : '';

    if (profile.role === 'patient') {
      var p = await client.from('programs')
        .select('id, title, created_at, program_items(id, sets, reps, sort_order, exercises(title, description, video_url))')
        .eq('patient_id', user.id).eq('active', true)
        .order('created_at', { ascending: false });
      if (p.error) throw p.error;
      renderPrograms(content, p.data || []);
      await renderPlan(content, user.id);
    } else if (profile.role === 'physiotherapist' || profile.role === 'practice_admin') {
      var e = await client.from('exercises')
        .select('id, title, description, video_url').order('title');
      if (e.error) throw e.error;
      renderLibrary(content, e.data || []);
    } else {
      message(content, 'Dit account heeft geen toegang tot oefeningen.');
    }
  }

  async function enter(session) {
    if (!session || !session.user) { showLogin(); return; }
    showHome();
    var content = $('content');
    content.replaceChildren(el('p', 'muted', 'Laden…'));
    try {
      await renderHome(session.user);
    } catch (err) {
      content.replaceChildren(el('p', 'error', 'Laden is niet gelukt. Probeer het later opnieuw.'));
    }
  }

  $('login-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var errBox = $('login-error');
    var btn = $('login-btn');
    errBox.hidden = true;
    var email = $('email').value.trim();
    var password = $('password').value;
    if (!email || !password) {
      errBox.textContent = 'Vul je e-mailadres en wachtwoord in.';
      errBox.hidden = false;
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Bezig…';
    try {
      var res = await client.auth.signInWithPassword({ email: email, password: password });
      if (res.error) throw res.error;
      $('password').value = '';
      await enter(res.data.session);
    } catch (err) {
      errBox.textContent = 'Inloggen is niet gelukt. Controleer je e-mailadres en wachtwoord. Heb je je e-mailadres al bevestigd?';
      errBox.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Inloggen';
    }
  });

  $('logout').addEventListener('click', async function () {
    await client.auth.signOut();
    $('content').replaceChildren();
    showLogin();
  });

  client.auth.getSession().then(function (r) { enter(r.data && r.data.session); });
})();
