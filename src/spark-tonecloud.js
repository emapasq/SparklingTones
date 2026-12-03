/**
 * ToneCloud: cercare i toni condivisi su Positive Grid e prenderli in libreria.
 *
 * Due chiamate all'API pubblica di Positive Grid, la stessa che usa l'app
 * ufficiale, senza account né chiavi:
 *
 *   ricerca   GET https://api.positivegrid.com/v2/preset?preset_for=spark&keyword=…
 *   dettaglio GET https://api.positivegrid.com/v2/preset/<id>
 *
 * Risponde con `Access-Control-Allow-Origin: *` (verificato il 3 dicembre
 * 2026), quindi la pagina la chiama direttamente, senza un server in mezzo.
 * **Non è un'API documentata**: può cambiare forma o chiudersi senza preavviso.
 * Per questo qui non si indovina l'incarto: il dettaglio porta il preset in
 * `preset_data`, **come stringa JSON e non come oggetto**, e una volta aperta
 * si passa a `SparkBackup.trovaPresetUfficiali`, che cerca la catena
 * (`sigpath`) dovunque sia. Se domani `preset_data` diventa un oggetto, o
 * sparisce e il preset sta altrove nella risposta, funziona lo stesso.
 *
 * Il modulo è puro: niente DOM e niente libreria. `fetch` si può passare da
 * fuori, ed è così che lo provano i test.
 */
window.SparkToneCloud = (function () {
  'use strict';

  const BASE        = 'https://api.positivegrid.com/v2/preset';
  const PER_PAGINA  = 20;
  const ATTESA_MS   = 15000;
  const MAX_BYTE    = 5 * 1024 * 1024;     // un preset pesa pochi KB: oltre è un errore
  const ID_VALIDO   = /^[A-Za-z0-9_-]{1,64}$/;

  /** Le licenze che non chiedono niente: le altre si segnano nell'elenco. */
  const LICENZE_LIBERE = new Set(['', 'free', 'basic', 'standard']);

  function urlRicerca(parola, pagina) {
    const q = new URLSearchParams({
      preset_for: 'spark',
      keyword:    String(parola || '').trim(),
      page:       String(Math.max(1, pagina | 0 || 1)),
      page_size:  String(PER_PAGINA),
      order:      'popular',
    });
    return `${BASE}?${q}`;
  }

  function urlDettaglio(id) {
    if (!ID_VALIDO.test(String(id || ''))) throw new Error('identificativo ToneCloud non valido');
    return `${BASE}/${id}`;
  }

  /**
   * Una GET con un tempo massimo e un peso massimo. `credentials: 'omit'`:
   * i cookie di sessione che l'API imposta non servono e non si tengono.
   */
  async function leggiJson(url, prendi) {
    const fai = prendi || window.fetch.bind(window);
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), ATTESA_MS) : null;
    let risposta;
    try {
      risposta = await fai(url, {
        method: 'GET', credentials: 'omit', cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: ctrl ? ctrl.signal : undefined,
      });
    } catch (err) {
      throw new Error(err && err.name === 'AbortError'
        ? 'ToneCloud non risponde' : 'ToneCloud non raggiungibile');
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!risposta.ok) throw new Error(`ToneCloud ha risposto ${risposta.status}`);
    const testo = await risposta.text();
    if (testo.length > MAX_BYTE) throw new Error('risposta di ToneCloud troppo grande');
    try {
      return JSON.parse(testo);
    } catch (err) {
      throw new Error('risposta di ToneCloud non leggibile');
    }
  }

  function testoCorto(v, max) {
    return typeof v === 'string' ? v.trim().slice(0, max) : '';
  }

  /**
   * Le righe della ricerca. La risposta osservata è una lista; si accettano
   * anche `{data: […]}` e `{results: […]}`, per non rompersi se cambia incarto.
   * Una riga senza id valido o senza nome si salta.
   */
  function leggiRisultati(json) {
    const righe = Array.isArray(json) ? json
      : (json && (Array.isArray(json.data) ? json.data
        : Array.isArray(json.results) ? json.results : null));
    if (!righe) throw new Error('formato dei risultati di ToneCloud cambiato');

    const fuori = [];
    for (const r of righe) {
      if (!r || typeof r !== 'object') continue;
      const id   = String(r.id || r._id || '');
      const nome = testoCorto(r.name, 80);
      if (!ID_VALIDO.test(id) || !nome) continue;
      const creatore = r.creator && typeof r.creator === 'object' ? r.creator : {};
      const profilo  = creatore.userprofile && typeof creatore.userprofile === 'object'
        ? creatore.userprofile : {};
      const licenza  = testoCorto(r.license_tier, 30).toLowerCase();
      fuori.push({
        id, nome,
        autore:  testoCorto(profilo.full_name, 60) || testoCorto(creatore.username, 60),
        licenza,
        libero:  LICENZE_LIBERE.has(licenza),
      });
    }
    return fuori;
  }

  /**
   * I preset dentro una risposta di dettaglio, nella forma dell'app
   * ufficiale (oggetti con `sigpath`), pronti per `convertiPreset`.
   * `preset_data` si apre se è una stringa; poi la ricerca è quella di sempre.
   */
  function leggiDettaglio(json) {
    let radice = json;
    if (json && typeof json === 'object' && typeof json.preset_data === 'string') {
      try {
        radice = Object.assign({}, json, { preset_data: JSON.parse(json.preset_data) });
      } catch (err) {
        throw new Error('preset_data di ToneCloud non leggibile');
      }
    }
    return SparkBackup.trovaPresetUfficiali(radice);
  }

  async function cerca(parola, pagina, prendi) {
    return leggiRisultati(await leggiJson(urlRicerca(parola, pagina), prendi));
  }

  async function scarica(id, prendi) {
    return leggiDettaglio(await leggiJson(urlDettaglio(id), prendi));
  }

  return { cerca, scarica, leggiRisultati, leggiDettaglio, urlRicerca, urlDettaglio, PER_PAGINA };
})();
