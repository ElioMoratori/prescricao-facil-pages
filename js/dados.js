'use strict';
/* ════════════════════════════════════════════════════════════
   DADOS — sem servidor. Tudo se salva sozinho:
   1. no próprio navegador (IndexedDB), sempre;
   2. num arquivo .json escolhido por você (Chrome/Edge), regravado
      a cada alteração — bom para backup, pendrive ou pasta na rede;
   3. numa pasta de backup (Chrome/Edge): uma cópia por dia,
      prescricao-facil-AAAA-MM-DD.json, atualizada a cada 10 min se houve
      mudança; as cópias com mais de 30 dias são apagadas sozinhas.
      Ao liberar a pasta, o backup mais recente é lido e juntado com o
      que está no navegador (o registro mais novo vence; nada é apagado).
   Outras abas abertas recebem as mudanças na hora.
════════════════════════════════════════════════════════════ */
const Dados = (() => {
  const COLS = ['pacientes', 'receitas', 'documentos', 'modelos', 'config'];
  const NOME_BD = 'prescricao-facil', LS = 'prescricao-facil:banco';
  const temArquivoAPI = 'showSaveFilePicker' in window;
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('prescricao-facil') : null;
  const novo = () => { const b = { versao: 1 }; COLS.forEach(c => b[c] = {}); return b; };
  let banco = novo(), bd = null, arquivo = null, permissao = 'nenhum', timer = null, estado = 'ok', erroArquivo = '';
  let pasta = null, permPasta = 'nenhum', ultimoBackup = '', erroBackup = '', sujo = false, puxado = null;
  const MANTER_BACKUPS = 30, INTERVALO_BACKUP = 10 * 60e3, PADRAO_BACKUP = /^prescricao-facil-\d{4}-\d{2}-\d{2}\.json$/;
  const precisaReconectar = () => (arquivo && permissao !== 'granted') || (pasta && permPasta !== 'granted');
  const estadoFinal = () => precisaReconectar() ? 'reconectar' : 'ok';
  const ouvintes = { estado: [], atualizado: [] };
  const emitir = (ev, v) => ouvintes[ev].forEach(f => f(v));
  const setEstado = e => { estado = e; emitir('estado', e); };

  /* ── IndexedDB (com reserva em localStorage) ── */
  function abrirBD() {
    return new Promise(res => {
      try {
        const r = indexedDB.open(NOME_BD, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch { res(null); }
    });
  }
  function bdLer(chave) {
    if (!bd) return Promise.resolve(chave === 'banco' ? JSON.parse(localStorage.getItem(LS) || 'null') : null);
    return new Promise(res => { const r = bd.transaction('kv').objectStore('kv').get(chave); r.onsuccess = () => res(r.result ?? null); r.onerror = () => res(null); });
  }
  function bdGravar(chave, valor) {
    if (!bd) { if (chave === 'banco') localStorage.setItem(LS, JSON.stringify(valor)); return Promise.resolve(); }
    return new Promise((res, rej) => { const t = bd.transaction('kv', 'readwrite'); t.objectStore('kv').put(valor, chave); t.oncomplete = res; t.onerror = () => rej(t.error); });
  }

  function normalizar(b) { b ||= novo(); COLS.forEach(c => b[c] ||= {}); return b; }
  /* Junta registro a registro: o mais recente vence. */
  function juntar(outro) {
    let n = 0;
    for (const c of COLS) for (const r of Object.values(outro?.[c] || {})) {
      const a = banco[c][r.id];
      if (!a || String(r.em || '') > String(a.em || '')) { banco[c][r.id] = r; n++; }
    }
    return n;
  }

  async function iniciar() {
    bd = await abrirBD();
    banco = normalizar(await bdLer('banco'));
    try { navigator.storage?.persist?.(); } catch {}
    arquivo = await bdLer('arquivo');
    if (arquivo) {
      try { permissao = await arquivo.queryPermission({ mode: 'readwrite' }); } catch { permissao = 'prompt'; }
      if (permissao === 'granted') await lerArquivoEJuntar();
    }
    pasta = await bdLer('pastaBackup');
    ultimoBackup = (await bdLer('ultimoBackup')) || '';
    if (pasta) {
      try { permPasta = await pasta.queryPermission({ mode: 'readwrite' }); } catch { permPasta = 'prompt'; }
      if (permPasta === 'granted') { await puxarUltimoBackup(); await fazerBackup(false); }
    }
    setInterval(() => { if (sujo) fazerBackup(false); }, 60e3);
    if (canal) canal.onmessage = async () => { banco = normalizar(await bdLer('banco')); emitir('atualizado'); };
    setEstado(estadoFinal());
  }

  /* ── Backup automático na pasta ── */
  const diaLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  async function fazerBackup(forcar) {
    if (!pasta || permPasta !== 'granted') return false;
    // Nada a guardar ainda: não sobrescreve a cópia do dia com um banco vazio.
    if (!Object.keys(banco.pacientes).length && !forcar) return false;
    const dia = diaLocal(), recente = ultimoBackup && Date.now() - Date.parse(ultimoBackup) < INTERVALO_BACKUP && ultimoBackup.startsWith(dia);
    if (!forcar && recente) return false;
    try {
      const fh = await pasta.getFileHandle(`prescricao-facil-${dia}.json`, { create: true });
      const w = await fh.createWritable();
      await w.write(JSON.stringify(banco, null, 1));
      await w.close();
      ultimoBackup = new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().replace('Z', '');
      sujo = false; erroBackup = '';
      await bdGravar('ultimoBackup', ultimoBackup);
      const nomes = [];
      for await (const [n, h] of pasta.entries()) if (h.kind === 'file' && PADRAO_BACKUP.test(n)) nomes.push(n);
      nomes.sort();
      for (const n of nomes.slice(0, Math.max(0, nomes.length - MANTER_BACKUPS))) await pasta.removeEntry(n);
      return true;
    } catch (e) {
      erroBackup = String(e.message || e);
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') { permPasta = 'prompt'; setEstado(estadoFinal()); }
      return false;
    }
  }
  /* Lê o backup mais recente da pasta e junta com o banco do navegador. */
  async function puxarUltimoBackup() {
    if (!pasta || permPasta !== 'granted') return 0;
    try {
      const nomes = [];
      for await (const [n, h] of pasta.entries()) if (h.kind === 'file' && PADRAO_BACKUP.test(n)) nomes.push(n);
      const ult = nomes.sort().pop();
      if (!ult) return 0;
      const txt = await (await (await pasta.getFileHandle(ult)).getFile()).text();
      const n = txt.trim() ? juntar(JSON.parse(txt)) : 0;
      puxado = { arquivo: ult, registros: n, em: new Date().toISOString() };
      if (n) { await bdGravar('banco', banco); canal?.postMessage('mudou'); emitir('atualizado'); }
      return n;
    } catch (e) { erroBackup = 'Leitura do último backup: ' + String(e.message || e); return 0; }
  }
  async function escolherPasta() {
    pasta = await window.showDirectoryPicker({ id: 'prescricao-facil-backup', mode: 'readwrite', startIn: 'documents' });
    permPasta = 'granted';
    await bdGravar('pastaBackup', pasta);
    await puxarUltimoBackup();
    await fazerBackup(true);
    setEstado(estadoFinal());
  }
  async function desligarPasta() { pasta = null; permPasta = 'nenhum'; await bdGravar('pastaBackup', null); setEstado(estadoFinal()); }
  async function backupAgora() { if (!(await fazerBackup(true))) throw new Error(erroBackup || 'pasta de backup não está liberada'); }

  async function lerArquivoEJuntar() {
    try {
      const txt = await (await arquivo.getFile()).text();
      if (txt.trim() && juntar(JSON.parse(txt))) await bdGravar('banco', banco);
      await gravarArquivo();
    } catch (e) { erroArquivo = String(e.message || e); }
  }
  async function gravarArquivo() {
    if (!arquivo || permissao !== 'granted') return;
    const w = await arquivo.createWritable();
    await w.write(JSON.stringify(banco, null, 1));
    await w.close();
    erroArquivo = '';
  }

  function agendar() { clearTimeout(timer); setEstado('pendente'); timer = setTimeout(persistir, 300); }
  async function persistir() {
    try {
      // Junta antes o que outra aba possa ter gravado, para ninguém sobrescrever ninguém.
      juntar(await bdLer('banco'));
      await bdGravar('banco', banco);
      canal?.postMessage('mudou');
      try { await gravarArquivo(); } catch (e) { erroArquivo = String(e.message || e); permissao = 'prompt'; }
      sujo = true; await fazerBackup(false);
      setEstado(estadoFinal());
    } catch (e) { console.error(e); setEstado('erro'); }
  }
  // Garante a gravação ao fechar a aba.
  window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); persistir(); } });

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const agora = () => new Date().toISOString();
  function salvar(col, rec) { rec.id ||= uid(); rec.criadoEm ||= agora(); rec.em = agora(); banco[col][rec.id] = rec; agendar(); return rec; }
  function excluir(col, id) { const r = banco[col][id]; if (r) salvar(col, { ...r, excluido: true }); }
  function obter(col, id) { const r = banco[col][id]; return r && !r.excluido ? r : null; }
  function listar(col, f) { return Object.values(banco[col]).filter(r => !r.excluido && (!f || f(r))); }

  /* ── Arquivo de dados (Chrome/Edge) ── */
  const TIPOS = [{ description: 'Dados do Prescrição Fácil', accept: { 'application/json': ['.json'] } }];
  async function criarArquivo() {
    arquivo = await window.showSaveFilePicker({ suggestedName: 'prescricao-facil-dados.json', types: TIPOS });
    permissao = 'granted'; await bdGravar('arquivo', arquivo); await gravarArquivo(); setEstado(estadoFinal());
  }
  async function abrirArquivo() {
    [arquivo] = await window.showOpenFilePicker({ types: TIPOS });
    permissao = await arquivo.requestPermission({ mode: 'readwrite' });
    await bdGravar('arquivo', arquivo);
    if (permissao === 'granted') await lerArquivoEJuntar();
    setEstado(estadoFinal()); emitir('atualizado');
  }
  /* Um clique religa o arquivo e a pasta de backup (o navegador pede autorização). */
  async function reconectar() {
    if (arquivo && permissao !== 'granted') {
      permissao = await arquivo.requestPermission({ mode: 'readwrite' });
      if (permissao === 'granted') await lerArquivoEJuntar();
    }
    if (pasta && permPasta !== 'granted') {
      permPasta = await pasta.requestPermission({ mode: 'readwrite' });
      if (permPasta === 'granted') { await puxarUltimoBackup(); await fazerBackup(false); }
    }
    setEstado(estadoFinal()); emitir('atualizado');
  }
  async function desvincular() { arquivo = null; permissao = 'nenhum'; await bdGravar('arquivo', null); setEstado(estadoFinal()); }

  function exportar() { return JSON.stringify(banco, null, 1); }
  function importar(txt) { const n = juntar(JSON.parse(txt)); agendar(); return n; }

  return { iniciar, salvar, excluir, obter, listar, exportar, importar, uid, agora,
    criarArquivo, abrirArquivo, reconectar, desvincular, temArquivoAPI,
    escolherPasta, desligarPasta, backupAgora, get temPastaAPI() { return 'showDirectoryPicker' in window; },
    get pastaNome() { return pasta?.name || ''; }, get pastaOk() { return !!pasta && permPasta === 'granted'; },
    get ultimoBackup() { return ultimoBackup; }, get puxado() { return puxado; }, get erroBackup() { return erroBackup; },
    get arquivoNome() { return arquivo?.name || ''; }, get arquivoOk() { return !!arquivo && permissao === 'granted'; },
    get erroArquivo() { return erroArquivo; }, get estado() { return estado; },
    on: (ev, f) => ouvintes[ev].push(f) };
})();
