'use strict';
/* ════════════════════════════════════════════════════════════
   DADOS — sem servidor, tudo se salva sozinho.

   Cada tipo de dado tem a sua própria persistência:
     pacientes · unidade (unidade, profissional e impressão) ·
     receitas · documentos · modelos
   Isso vale nos três lugares onde os dados ficam:
   1. no navegador (IndexedDB): um depósito por tipo, gravando só
      os registros que mudaram;
   2. numa PASTA DE DADOS escolhida por você (Chrome/Edge):
      pacientes.json, unidade.json, receitas.json, documentos.json e
      modelos.json; só o arquivo do tipo alterado é regravado;
   3. numa PASTA DE BACKUP (Chrome/Edge): uma subpasta por dia,
      AAAA-MM-DD/, com os mesmos cinco arquivos, atualizada a cada
      10 min se houve mudança; as de mais de 30 dias são apagadas.
      Ao liberar a pasta, o backup mais recente é lido e juntado
      (o registro mais novo vence; nada é apagado).
   Outras abas abertas recebem as mudanças na hora.
════════════════════════════════════════════════════════════ */
const Dados = (() => {
  const COLS = ['pacientes', 'receitas', 'documentos', 'modelos', 'config'];
  // Nome do depósito no navegador e do arquivo .json de cada tipo.
  const ARQ = { pacientes: 'pacientes', config: 'unidade', receitas: 'receitas', documentos: 'documentos', modelos: 'modelos' };
  const NOME_BD = 'prescricao-facil', VERSAO_BD = 2, LS = 'prescricao-facil:';
  const MANTER_BACKUPS = 30, INTERVALO_BACKUP = 10 * 60e3;
  const DIA = /^\d{4}-\d{2}-\d{2}$/, BK_ANTIGO = /^prescricao-facil-(\d{4}-\d{2}-\d{2})\.json$/;
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('prescricao-facil') : null;
  const novo = () => { const b = {}; COLS.forEach(c => b[c] = {}); return b; };

  let banco = novo(), bd = null, timer = null, estado = 'ok';
  let pastaDados = null, permDados = 'nenhum', erroDados = '';
  let pastaBk = null, permBk = 'nenhum', ultimoBackup = '', erroBackup = '', puxado = null;
  const sujoBD = new Map(COLS.map(c => [c, new Set()]));   // registros a gravar no navegador
  const sujoDados = new Set(), sujoBk = new Set();          // tipos a regravar nas pastas

  const ouvintes = { estado: [], atualizado: [] };
  const emitir = (ev, v) => ouvintes[ev].forEach(f => f(v));
  const setEstado = e => { estado = e; emitir('estado', e); };
  const precisaReconectar = () => (pastaDados && permDados !== 'granted') || (pastaBk && permBk !== 'granted');
  const estadoFinal = () => precisaReconectar() ? 'reconectar' : 'ok';
  const msgErro = e => String(e?.message || e);

  /* ══ Navegador: IndexedDB, um depósito por tipo (reserva: localStorage) ══ */
  function abrirBD() {
    return new Promise(res => {
      try {
        const r = indexedDB.open(NOME_BD, VERSAO_BD);
        r.onupgradeneeded = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          for (const c of COLS) if (!db.objectStoreNames.contains(ARQ[c])) db.createObjectStore(ARQ[c], { keyPath: 'id' });
        };
        r.onsuccess = () => res(r.result);
        r.onerror = r.onblocked = () => res(null);
      } catch { res(null); }
    });
  }
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const fim = t => new Promise((res, rej) => { t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error); });

  async function kvLer(k) {
    if (!bd) return JSON.parse(localStorage.getItem(LS + 'kv:' + k) || 'null');
    return (await req(bd.transaction('kv').objectStore('kv').get(k))) ?? null;
  }
  async function kvGravar(k, v) {
    if (!bd) { localStorage.setItem(LS + 'kv:' + k, JSON.stringify(typeof v === 'string' ? v : null)); return; }
    const t = bd.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); await fim(t);
  }
  async function colLer(col) {
    if (!bd) return JSON.parse(localStorage.getItem(LS + ARQ[col]) || '{}');
    const lista = await req(bd.transaction(ARQ[col]).objectStore(ARQ[col]).getAll());
    return Object.fromEntries(lista.map(r => [r.id, r]));
  }
  async function colLerTodos() {
    if (!bd) return Object.fromEntries(await Promise.all(COLS.map(async c => [c, await colLer(c)])));
    const t = bd.transaction(COLS.map(c => ARQ[c]));
    const listas = await Promise.all(COLS.map(c => req(t.objectStore(ARQ[c]).getAll())));
    return Object.fromEntries(COLS.map((c, i) => [c, Object.fromEntries(listas[i].map(r => [r.id, r]))]));
  }
  async function colGravar(col, recs) {
    if (!recs.length) return;
    if (!bd) { localStorage.setItem(LS + ARQ[col], JSON.stringify(banco[col])); return; }
    const t = bd.transaction(ARQ[col], 'readwrite'), s = t.objectStore(ARQ[col]);
    recs.forEach(r => s.put(r)); await fim(t);
  }

  /* Formato antigo (versão 1): tudo junto numa chave "banco". Distribui nos depósitos. */
  async function migrar() {
    const antigo = bd ? await kvLer('banco') : JSON.parse(localStorage.getItem(LS + 'banco') || 'null');
    if (!antigo) return;
    for (const c of COLS) await colGravar(c, Object.values(antigo[c] || {}).map(r => (banco[c][r.id] = r)));
    if (bd) { const t = bd.transaction('kv', 'readwrite'); t.objectStore('kv').delete('banco'); t.objectStore('kv').delete('arquivo'); await fim(t); }
    else localStorage.removeItem(LS + 'banco');
  }

  /* Junta registro a registro (o mais recente vence) e marca o que mudou. */
  function juntarCol(col, mapa) {
    let n = 0;
    for (const r of Object.values(mapa || {})) {
      if (!r?.id) continue;
      const a = banco[col][r.id];
      if (!a || String(r.em || '') > String(a.em || '')) { banco[col][r.id] = r; marcar(col, r.id); n++; }
    }
    return n;
  }
  const juntarTudo = b => COLS.reduce((n, c) => n + juntarCol(c, b?.[c]), 0);
  function marcar(col, id) { sujoBD.get(col).add(id); sujoDados.add(col); sujoBk.add(col); }

  async function iniciar() {
    bd = await abrirBD();
    await migrar();
    // Lê os cinco depósitos de uma vez, numa só transação.
    const todos = await colLerTodos();
    for (const c of COLS) banco[c] = { ...banco[c], ...todos[c] };
    try { navigator.storage?.persist?.(); } catch {}

    const [pd, pb, ub] = bd ? await (async () => { const st = bd.transaction('kv').objectStore('kv'); return Promise.all(['pastaDados', 'pastaBackup', 'ultimoBackup'].map(k => req(st.get(k)))); })()
      : [null, null, await kvLer('ultimoBackup')];
    pastaDados = pd ?? null;
    if (pastaDados) { permDados = await consultar(pastaDados); if (permDados === 'granted') await lerPastaDados(); }
    pastaBk = pb ?? null;
    ultimoBackup = ub || '';
    if (pastaBk) { permBk = await consultar(pastaBk); if (permBk === 'granted') { await puxarUltimoBackup(); await fazerBackup(false); } }
    if ([...sujoBD.values()].some(s => s.size)) await persistir();

    setInterval(() => { if (sujoBk.size) fazerBackup(false); }, 60e3);
    if (canal) canal.onmessage = async ({ data }) => {
      for (const c of (data?.cols || COLS)) Object.assign(banco[c], await colLer(c));
      emitir('atualizado');
    };
    setEstado(estadoFinal());
  }
  async function consultar(h) { try { return await h.queryPermission({ mode: 'readwrite' }); } catch { return 'prompt'; } }

  /* ══ Gravação ══ */
  function agendar() { clearTimeout(timer); setEstado('pendente'); timer = setTimeout(persistir, 300); }
  async function persistir() {
    timer = null;
    try {
      const cols = [];
      for (const c of COLS) {
        const ids = [...sujoBD.get(c)]; sujoBD.get(c).clear();
        if (!ids.length) continue;
        await colGravar(c, ids.map(id => banco[c][id]).filter(Boolean));
        cols.push(c);
      }
      if (cols.length) canal?.postMessage({ cols });
      await gravarPastaDados(false);
      await fazerBackup(false);
      setEstado(estadoFinal());
    } catch (e) { console.error(e); setEstado('erro'); }
  }
  window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); persistir(); } });

  /* ══ Arquivos .json (um por tipo) ══ */
  async function gravarJSON(dir, col) {
    const fh = await dir.getFileHandle(`${ARQ[col]}.json`, { create: true });
    const w = await fh.createWritable();
    await w.write(JSON.stringify({ app: 'prescricao-facil', tipo: ARQ[col], salvoEm: new Date().toISOString(), registros: banco[col] }, null, 1));
    await w.close();
  }
  async function lerJSONs(dir) {
    let n = 0;
    for (const c of COLS) {
      let txt;
      try { txt = await (await (await dir.getFileHandle(`${ARQ[c]}.json`)).getFile()).text(); }
      catch (e) { if (e.name === 'NotFoundError') continue; throw e; }
      if (txt.trim()) n += juntarCol(c, JSON.parse(txt).registros);
    }
    return n;
  }

  /* ══ Pasta de dados ══ */
  async function gravarPastaDados(todos) {
    if (!pastaDados || permDados !== 'granted') return;
    const cols = todos ? COLS : [...sujoDados];
    try { for (const c of cols) { await gravarJSON(pastaDados, c); sujoDados.delete(c); } erroDados = ''; }
    catch (e) { erroDados = msgErro(e); if (e.name === 'NotAllowedError') permDados = 'prompt'; }
  }
  async function lerPastaDados() {
    try { const n = await lerJSONs(pastaDados); await gravarPastaDados(true); if (n) agendar(); return n; }
    catch (e) { erroDados = msgErro(e); return 0; }
  }
  async function escolherPastaDados() {
    pastaDados = await window.showDirectoryPicker({ id: 'prescricao-facil-dados', mode: 'readwrite', startIn: 'documents' });
    permDados = 'granted';
    await kvGravar('pastaDados', pastaDados);
    const n = await lerPastaDados();
    setEstado(estadoFinal()); if (n) emitir('atualizado');
    return n;
  }
  async function desligarPastaDados() { pastaDados = null; permDados = 'nenhum'; await kvGravar('pastaDados', null); setEstado(estadoFinal()); }

  /* ══ Pasta de backup ══ */
  const diaLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  async function entradasBackup() {
    const lista = [];
    for await (const [n, h] of pastaBk.entries()) {
      if (h.kind === 'directory' && DIA.test(n)) lista.push({ dia: n, nome: n, h });
      else if (h.kind === 'file' && BK_ANTIGO.test(n)) lista.push({ dia: n.match(BK_ANTIGO)[1], nome: n, h });
    }
    // Mais antigo primeiro; no mesmo dia, a subpasta (formato novo) por último.
    return lista.sort((a, b) => a.dia.localeCompare(b.dia) || (a.h.kind === 'directory' ? 1 : -1));
  }
  async function fazerBackup(forcar) {
    if (!pastaBk || permBk !== 'granted') return false;
    // Nada a guardar ainda: não sobrescreve a cópia do dia com dados vazios.
    if (!Object.keys(banco.pacientes).length && !forcar) return false;
    const dia = diaLocal(), novoDia = !ultimoBackup.startsWith(dia);
    if (!forcar && !novoDia && Date.now() - Date.parse(ultimoBackup) < INTERVALO_BACKUP) return false;
    const cols = forcar || novoDia ? COLS : [...sujoBk];
    if (!cols.length) return false;
    try {
      const sub = await pastaBk.getDirectoryHandle(dia, { create: true });
      for (const c of cols) { await gravarJSON(sub, c); sujoBk.delete(c); }
      ultimoBackup = new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().replace('Z', '');
      erroBackup = '';
      await kvGravar('ultimoBackup', ultimoBackup);
      const lista = await entradasBackup(), dias = [...new Set(lista.map(x => x.dia))];
      const apagar = new Set(dias.slice(0, Math.max(0, dias.length - MANTER_BACKUPS)));
      for (const x of lista) if (apagar.has(x.dia)) await pastaBk.removeEntry(x.nome, { recursive: true });
      return true;
    } catch (e) {
      erroBackup = msgErro(e);
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') { permBk = 'prompt'; setEstado(estadoFinal()); }
      return false;
    }
  }
  /* Lê o backup mais recente (subpasta do dia ou arquivo único antigo) e junta. */
  async function puxarUltimoBackup() {
    if (!pastaBk || permBk !== 'granted') return 0;
    try {
      const ult = (await entradasBackup()).pop();
      if (!ult) return 0;
      const n = ult.h.kind === 'directory' ? await lerJSONs(ult.h) : juntarTudo(JSON.parse(await (await ult.h.getFile()).text()));
      puxado = { arquivo: ult.nome, registros: n, em: new Date().toISOString() };
      if (n) { agendar(); emitir('atualizado'); }
      return n;
    } catch (e) { erroBackup = 'Leitura do último backup: ' + msgErro(e); return 0; }
  }
  async function escolherPasta() {
    pastaBk = await window.showDirectoryPicker({ id: 'prescricao-facil-backup', mode: 'readwrite', startIn: 'documents' });
    permBk = 'granted';
    await kvGravar('pastaBackup', pastaBk);
    await puxarUltimoBackup();
    await fazerBackup(true);
    setEstado(estadoFinal());
  }
  async function desligarPasta() { pastaBk = null; permBk = 'nenhum'; await kvGravar('pastaBackup', null); setEstado(estadoFinal()); }
  async function backupAgora() { if (!(await fazerBackup(true))) throw new Error(erroBackup || 'pasta de backup não está liberada'); }

  /* Um clique religa a pasta de dados e a de backup (o navegador pede autorização). */
  async function reconectar() {
    if (pastaDados && permDados !== 'granted') {
      permDados = await pastaDados.requestPermission({ mode: 'readwrite' });
      if (permDados === 'granted') await lerPastaDados();
    }
    if (pastaBk && permBk !== 'granted') {
      permBk = await pastaBk.requestPermission({ mode: 'readwrite' });
      if (permBk === 'granted') { await puxarUltimoBackup(); await fazerBackup(false); }
    }
    setEstado(estadoFinal()); emitir('atualizado');
  }

  /* ══ Registros ══ */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const agora = () => new Date().toISOString();
  function salvar(col, rec) { rec.id ||= uid(); rec.criadoEm ||= agora(); rec.em = agora(); banco[col][rec.id] = rec; marcar(col, rec.id); agendar(); return rec; }
  function excluir(col, id) { const r = banco[col][id]; if (r) salvar(col, { ...r, excluido: true }); }
  function obter(col, id) { const r = banco[col][id]; return r && !r.excluido ? r : null; }
  function listar(col, f) { return Object.values(banco[col]).filter(r => !r.excluido && (!f || f(r))); }

  /* Cópia manual: um arquivo com tudo. A importação aceita também os
     arquivos separados (pacientes.json, unidade.json…). */
  function exportar() { return JSON.stringify({ app: 'prescricao-facil', versao: 2, ...banco }, null, 1); }
  function importar(txt) {
    const j = JSON.parse(txt);
    const col = j?.tipo && Object.keys(ARQ).find(c => ARQ[c] === j.tipo);
    const n = col ? juntarCol(col, j.registros) : juntarTudo(j);
    agendar(); return n;
  }

  return { iniciar, salvar, excluir, obter, listar, exportar, importar, uid, agora, reconectar,
    escolherPastaDados, desligarPastaDados, escolherPasta, desligarPasta, backupAgora,
    get temPastaAPI() { return 'showDirectoryPicker' in window; },
    get pastaDadosNome() { return pastaDados?.name || ''; }, get dadosOk() { return !!pastaDados && permDados === 'granted'; },
    get erroDados() { return erroDados; },
    get pastaNome() { return pastaBk?.name || ''; }, get pastaOk() { return !!pastaBk && permBk === 'granted'; },
    get ultimoBackup() { return ultimoBackup; }, get puxado() { return puxado; }, get erroBackup() { return erroBackup; },
    get estado() { return estado; }, ARQUIVOS: Object.values(ARQ),
    on: (ev, f) => ouvintes[ev].push(f) };
})();
