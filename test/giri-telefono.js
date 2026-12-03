/**
 * test/giri-telefono.js — giri completi sull'app del telefono con l'ampli finto (19 novembre 2026).
 *
 * L'app del telefono non sa caricare l'ampli finto (`pc.html#finto` sì) e non la si tocca per
 * questo: ci pensa `tools/prove.js`, che prima degli script della pagina mette `iniezione()`.
 * Quando `spark-transport.js` si carica, il suo `SparkTransport` viene tenuto da parte e al suo
 * posto la pagina trova un costruttore che dà l'ampli finto di `test/ampli-finto.js` (stessa
 * interfaccia). Tutto il resto dell'app è quello vero. Vale solo dentro i giri.
 *
 * Come `giri-pc.js`: si guardano le cose, non le parole, e cosa arriva all'ampli (`spark.comandi`).
 */
'use strict';

const fs = require('fs');
const path = require('path');

function iniezione(radice) {
  const finto = fs.readFileSync(path.join(radice, 'test', 'ampli-finto.js'), 'utf8');
  return `(() => {
    function caricaFinto() {
${finto}
    }
    let vero;
    Object.defineProperty(window, 'SparkTransport', {
      configurable: true,
      get() { return vero; },
      set(v) {
        // spark-transport.js ha appena finito: Spark e SparkEffetti ci sono già.
        caricaFinto();
        const Finto = window.AmpliFinto;
        vero = function (gestori) { return new Finto(gestori); };
        vero.vero = v;
      },
    });
    if (!navigator.bluetooth) Object.defineProperty(navigator, 'bluetooth', { value: {} });
  })();`;
}

const { uguale, arrivato, chiudiPrimaApertura } = require('./aiuti-giri.js');

async function collega(p) {
  await p.aspetta(`typeof spark !== 'undefined' && spark.finto`, 5000, 'ampli finto al posto del Bluetooth');
  await chiudiPrimaApertura(p);
  await p.valuta(`document.getElementById('status').click()`);
  // Gli slot li legge da sola, e intanto i pulsantoni non rispondono (`live.occupato`).
  await p.aspetta(`spark.connected && spark.letture > 0 && !live.occupato &&
    document.querySelectorAll('.slotcard').length === 8`, 8000, 'collegamento e lettura degli slot');
  await p.valuta(`spark.comandi.length = 0`);
}

/** Va nella Live e mostra il banco col nome dato (o quello dell'ampli). */
async function apriLive(p, banco) {
  await p.valuta(`document.getElementById('tabLive').click()`);
  await p.aspetta(`document.body.classList.contains('vista-live') &&
    document.querySelectorAll('.pad').length === 8`, 3000, 'la Live con otto pulsantoni');
  if (banco) {
    await p.valuta(`[...document.querySelectorAll('#banchi .banco')].find(b => b.textContent === ${JSON.stringify(banco)}).click()`);
    await p.aspetta(`live.banco !== 'ampli'`, 2000, 'il banco ' + banco);
  }
}

/** Un banco col nome del preset, e nel primo posto una copia del primo slot (modificabile). */
async function bancoConCopia(p, nome, modifica) {
  await p.valuta(`(async () => {
    const tutti = await store.all();
    const base = tutti.find(r => (r.slots || []).includes(0));
    const id = await store.duplicate(base.id, ${JSON.stringify(nome)});
    const r = await store.get(id);
    ${modifica || ''}
    await store.put(r);
    const banco = await store.addBank(${JSON.stringify(nome)});
    await store.setBankSlot(banco.id, 0, id);
    await ricarica();
    disegnaLive();
  })()`);
}

/** ToneCloud senza rete: le due chiamate all'API rispondono con un tono solo, «Spooky Melody». */
async function reteToneCloudFinta(p) {
  await p.valuta(`(() => {
          const tono = {"bpm":120,"type":"jamup_speaker","meta":{"id":"94109418-E7D9-4B99-83F7-DDB11CA5847D","description":"Description for Alternative Preset 1","version":"0.7","icon":"icon.png","name":"Spooky Melody"},"sigpath":[{"params":[{"value":0.5,"index":0},{"value":1,"index":1}],"active":true,"dspId":"bias.noisegate","type":"speaker_fx"},{"params":[{"value":0.35169140497843426,"index":0},{"index":1,"value":0.35416668653488159}],"active":true,"dspId":"Compressor","type":"speaker_fx"},{"dspId":"DistortionTS9","active":false,"type":"speaker_fx","params":[{"index":0,"value":0.27217028977462598},{"index":1,"value":0.64238410596026485},{"index":2,"value":0.59592363287730765}]},{"dspId":"Twin","active":true,"type":"speaker_fx","params":[{"index":0,"value":0.61343339472622072},{"index":1,"value":0.48936181793025896},{"index":2,"value":0.45316683859020085},{"index":3,"value":0.50509119501300881},{"index":4,"value":0.57999999999999996}]},{"dspId":"UniVibe","active":true,"type":"speaker_fx","params":[{"index":0,"value":0.63659793937329168},{"index":1,"value":false},{"index":2,"value":0.49381442106876178}]},{"type":"speaker_fx","active":true,"params":[{"index":0,"value":0.23185778306080745},{"index":1,"value":0.55504142504471998},{"index":2,"value":0.52905450770460027},{"index":3,"value":0.30881356384794589},{"index":4,"value":0}],"dspId":"DelayEchoFilt"},{"type":"speaker_fx","active":true,"params":[{"index":0,"value":0.96304349018179858},{"index":1,"value":0.23208236435185309},{"index":2,"value":0.17639752574588941},{"index":3,"value":0.22476705520049384},{"index":4,"value":0.22816711145898572},{"index":5,"value":0.35714286821229119},{"index":6,"value":0.5}],"dspId":"bias.reverb"}]};
          const vero = window.fetch;
          window.fetch = async (url, o) => {
            if (!String(url).startsWith('https://api.positivegrid.com/')) return vero(url, o);
            const corpo = /\\/v2\\/preset\\?/.test(url)
              ? [{ id: 'giro1', name: 'Spooky Melody', creator: { userprofile: { full_name: 'Giro' } } }]
              : { id: 'giro1', name: 'Spooky Melody', preset_data: JSON.stringify(tono) };
            return { ok: true, status: 200, text: async () => JSON.stringify(corpo) };
          };
        })()`);
}

module.exports = {
  nome: 'Telefono',
  pagina: 'index.html',
  iniezione,
  prove: [
    {
      nome: 'si collega e mostra gli otto slot',
      fai: async p => {
        await collega(p);
        const etichette = await p.valuta(`[...document.querySelectorAll('.slotcard')]
          .map(c => c.textContent.trim().slice(0, 2))`);
        uguale(etichette, ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'], 'gli slot in cima');
      },
    },
    {
      nome: 'la Live: il pulsantone di uno slot è istantaneo (0x0138)',
      fai: async p => {
        await collega(p);
        await apriLive(p);
        await p.valuta(`document.querySelectorAll('.pad')[2].click()`);
        await arrivato(p, `c[0] === 'slot' && c[1] === 2`, 'cambio allo slot A3');
        uguale(await p.valuta(`spark.comandi.filter(c => c[0] === 'preset').length`), 0, 'preset interi mandati');
      },
    },
    {
      nome: 'la Live: un preset fuori dall\'ampli parte intero (0x0101)',
      fai: async p => {
        await collega(p);
        await bancoConCopia(p, 'Giro prova');
        await apriLive(p, 'Giro prova');
        await p.valuta(`document.querySelectorAll('.pad')[0].click()`);
        await arrivato(p, `c[0] === 'preset' && c[1] === 'Giro prova'`, 'il preset all\'ampli');
      },
    },
    {
      // Il guasto dell'audit del 19 novembre: la Live del telefono mandava senza controllare.
      nome: 'la Live: un modello inesistente non parte, e lo dice',
      fai: async p => {
        await collega(p);
        await bancoConCopia(p, 'Giro guasto', `r.effects[2].name = 'TrebleBooster';`);
        await apriLive(p, 'Giro guasto');
        await p.valuta(`document.querySelectorAll('.pad')[0].click()`);
        await p.aspetta(`(document.querySelector('.velo-elenco') || {}).textContent || ''`, 4000, 'la finestra d\'avviso');
        const finestra = await p.valuta(`document.querySelector('.velo-elenco').textContent`);
        if (!/TrebleBooster/.test(finestra)) throw new Error('la finestra non nomina il modello: ' + finestra);
        uguale(await p.valuta(`spark.comandi.filter(c => c[0] === 'preset').length`), 0, 'preset mandati');
      },
    },
    {
      nome: 'l\'editor: «Regola» e una manopola arrivano all\'ampli (0x0104)',
      fai: async p => {
        await collega(p);
        await p.valuta(`document.querySelectorAll('.slotcard')[0].click()`);
        // «Regola» si riconosce dall'icona, non dalla scritta (le lingue cambiano): l'SVG come il
        // browser lo riscrive, non come sta nel sorgente.
        await p.valuta(`window.iconaRegola = () => { const d = document.createElement('div'); d.innerHTML = ICONE_SCHEDA.regola; return d.innerHTML; }`);
        await p.aspetta(`[...document.querySelectorAll('button')].find(b => b.offsetParent &&
          b.innerHTML.startsWith(iconaRegola())) || null`, 3000, 'il tasto Regola');
        await p.valuta(`[...document.querySelectorAll('button')].find(b => b.offsetParent &&
          b.innerHTML.startsWith(iconaRegola())).click()`);
        await p.aspetta(`inModifica && !inModifica.offline &&
          [...document.querySelectorAll('#pannelloEditor .manopola-img')].some(m => m.offsetParent)`, 5000,
          'l\'editor aperto con l\'ampli');
        await arrivato(p, `c[0] === 'preset' && c[1] === 'Silver Lining'`, '«Regola» manda il preset');
        await p.valuta(`spark.comandi.length = 0`);
        await p.trascina(`[...document.querySelectorAll('#pannelloEditor .manopola-img')].find(m => m.offsetParent)`, 0, -40);
        const c = await arrivato(p, `c[0] === 'param'`, 'un parametro all\'ampli');
        const sullAmpli = await p.valuta(`(e => e && e.params.find(x => x.index === ${c[2]}).value)
          (spark.vivo.effects.find(e => e.name === ${JSON.stringify(c[1])}))`);
        uguale(sullAmpli, c[3], 'il valore arrivato all\'ampli finto');
      },
    },
    {
      // ToneCloud (3 dicembre 2026): la rete è finta, il resto è l'app vera. Il tono scelto entra
      // in libreria e all'ampli non arriva niente.
      nome: 'ToneCloud: un tono cercato entra in libreria, non sull\'ampli',
      fai: async p => {
        await collega(p);
        // La CSP della pagina deve lasciar passare api.positivegrid.com: con la rete finta non lo
        // si vedrebbe. Una fetch vera (che qui può anche fallire per la rete) non deve violarla.
        const violazioni = await p.valuta(`new Promise(fine => {
          const viste = [];
          const ascolta = e => viste.push(e.blockedURI);
          document.addEventListener('securitypolicyviolation', ascolta);
          fetch('https://api.positivegrid.com/v2/preset?preset_for=spark&keyword=x&page_size=1',
                { credentials: 'omit' }).catch(() => {})
            .finally(() => setTimeout(() => {
              document.removeEventListener('securitypolicyviolation', ascolta); fine(viste); }, 200));
        })`);
        uguale(violazioni, [], 'violazioni della CSP verso ToneCloud');
        await reteToneCloudFinta(p);
        await p.valuta(`document.getElementById('btnToneCloud').click()`);
        await p.aspetta(`document.querySelector('.velo-elenco .elenco-campo') || null`, 3000, 'il campo della ricerca');
        await p.valuta(`(() => { const v = document.querySelector('.velo-elenco');
          v.querySelector('.elenco-campo').value = 'spooky';
          v.querySelector('.elenco-azioni button.primary').click(); })()`);
        await p.aspetta(`[...document.querySelectorAll('.velo-elenco .elenco-voce')]
          .find(b => /Spooky Melody/.test(b.textContent)) || null`, 4000, 'il tono nell\'elenco');
        await p.valuta(`[...document.querySelectorAll('.velo-elenco .elenco-voce')]
          .find(b => /Spooky Melody/.test(b.textContent)).click()`);
        await p.aspetta(`document.querySelector('.velo-elenco .elenco-azioni button.primary') || null`, 4000, 'la conferma');
        await p.valuta(`document.querySelector('.velo-elenco .elenco-azioni button.primary').click()`);
        await p.aspetta(`store.all().then(t => t.some(r => r.name === 'Spooky Melody'))`, 4000, 'il tono in libreria');
        uguale(await p.valuta(`spark.comandi.filter(c => c[0] === 'preset').length`), 0, 'preset mandati all\'ampli');
      },
    },
    {
      // Le due porte visibili (3 dicembre 2026): l'invito quando la libreria non trova niente, e
      // la nuvola nella casella, che cerca la parola scritta senza richiederla.
      nome: 'ToneCloud: l\'invito della libreria vuota e la nuvola nella casella',
      fai: async p => {
        await collega(p);
        await reteToneCloudFinta(p);
        await p.valuta(`(() => { const c = document.getElementById('search');
          c.value = 'nessunpresetcosi'; c.dispatchEvent(new Event('input')); })()`);
        await p.aspetta(`document.querySelector('.invito-tonecloud') || null`, 3000, 'l\'invito a cercare su ToneCloud');
        await p.valuta(`document.querySelector('.invito-tonecloud').click()`);
        await p.aspetta(`[...document.querySelectorAll('.velo-elenco .elenco-voce')]
          .some(b => /Spooky Melody/.test(b.textContent))`, 4000, 'l\'elenco dall\'invito');
        await p.valuta(`document.querySelector('.velo-elenco').click()`);   // tocco fuori: si chiude
        await p.aspetta(`!document.querySelector('.velo-elenco')`, 2000, 'l\'elenco chiuso');
        await p.valuta(`document.getElementById('btnCercaToneCloud').click()`);
        await p.aspetta(`[...document.querySelectorAll('.velo-elenco .elenco-voce')]
          .some(b => /Spooky Melody/.test(b.textContent))`, 4000, 'l\'elenco dalla nuvola, senza domanda');
        uguale(await p.valuta(`!!document.querySelector('.velo-elenco .elenco-campo')`), false, 'campo da riempire');
      },
    },
  ],
};
