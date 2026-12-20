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
