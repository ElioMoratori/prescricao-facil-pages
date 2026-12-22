'use strict';
/* ════════════════════════════════════════════════════════════
   DADOS — sem servidor. Tudo se salva sozinho:
   1. no próprio navegador (IndexedDB), sempre;
   2. num arquivo .json escolhido por você (Chrome/Edge), regravado
      a cada alteração — bom para backup, pendrive ou pasta na rede.
   Outras abas abertas recebem as mudanças na hora.
════════════════════════════════════════════════════════════ */
const Dados = (() => {
  const COLS = ['pacientes', 'receitas', 'documentos', 'modelos', 'config'];
  const NOME_BD = 'prescricao-facil', LS = 'prescricao-facil:banco';
  const temArquivoAPI = 'showSaveFilePicker' in window;
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('prescricao-facil') : null;
  const novo = () => { const b = { versao: 1 }; COLS.forEach(c => b[c] = {}); return b; };
  let banco = novo(), bd = null, arquivo = null, permissao = 'nenhum', timer = null, estado = 'ok', erroArquivo = '';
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
    if (canal) canal.onmessage = async () => { banco = normalizar(await bdLer('banco')); emitir('atualizado'); };
    setEstado(arquivo && permissao !== 'granted' ? 'reconectar' : 'ok');
  }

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
      setEstado(arquivo && permissao !== 'granted' ? 'reconectar' : 'ok');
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
    permissao = 'granted'; await bdGravar('arquivo', arquivo); await gravarArquivo(); setEstado('ok');
  }
  async function abrirArquivo() {
    [arquivo] = await window.showOpenFilePicker({ types: TIPOS });
    permissao = await arquivo.requestPermission({ mode: 'readwrite' });
    await bdGravar('arquivo', arquivo);
    if (permissao === 'granted') await lerArquivoEJuntar();
    setEstado(permissao === 'granted' ? 'ok' : 'reconectar'); emitir('atualizado');
  }
  async function reconectar() {
    if (!arquivo) return;
    permissao = await arquivo.requestPermission({ mode: 'readwrite' });
    if (permissao === 'granted') await lerArquivoEJuntar();
    setEstado(permissao === 'granted' ? 'ok' : 'reconectar'); emitir('atualizado');
  }
  async function desvincular() { arquivo = null; permissao = 'nenhum'; await bdGravar('arquivo', null); setEstado('ok'); }

  function exportar() { return JSON.stringify(banco, null, 1); }
  function importar(txt) { const n = juntar(JSON.parse(txt)); agendar(); return n; }

  return { iniciar, salvar, excluir, obter, listar, exportar, importar, uid, agora,
    criarArquivo, abrirArquivo, reconectar, desvincular, temArquivoAPI,
    get arquivoNome() { return arquivo?.name || ''; }, get arquivoOk() { return !!arquivo && permissao === 'granted'; },
    get erroArquivo() { return erroArquivo; }, get estado() { return estado; },
    on: (ev, f) => ouvintes[ev].push(f) };
})();
