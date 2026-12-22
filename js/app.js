'use strict';
/* ══════════════════════════════════════════════════════════════
   APP — telas: Atendimento (pacientes, receita, documentos,
   histórico), Modelos e Ajustes. Tudo salva sozinho.
══════════════════════════════════════════════════════════════ */
const E = { secao: 'atender', pacId: null, aba: 'receita', busca: '' };
const pac = () => E.pacId ? Dados.obter('pacientes', E.pacId) : null;

function mesclar(a, b) {
  const o = { ...a };
  for (const k in b || {}) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' ? mesclar(a[k], b[k]) : b[k];
  return o;
}
const cfg = () => mesclar(CONFIG_PADRAO, Dados.obter('config', 'cfg') || {});
function salvarCfg(c) { Dados.salvar('config', { ...c, id: 'cfg' }); renderTopo(); }

/* ═════════ Início ═════════ */
(async function iniciar() {
  await Dados.iniciar();
  if (!Dados.obter('config', 'cfg')) {
    Dados.salvar('config', JSON.parse(JSON.stringify(CONFIG_PADRAO)));
    if (!Dados.listar('modelos').length) MODELOS_INICIAIS.forEach(m => Dados.salvar('modelos', JSON.parse(JSON.stringify(m))));
  }
  Dados.on('estado', renderEstado); renderEstado(Dados.estado);
  Dados.on('atualizado', () => {
    renderTopo(); renderLista();
    // Não redesenha a área principal enquanto alguém digita nela.
    if (!$('#principal').contains(document.activeElement) || document.activeElement === $('#principal')) renderPrincipal();
  });
  ligarEventosFixos();
  renderTopo(); renderLista(); renderPrincipal();
})();

function renderEstado(e) {
  const el = $('#estado');
  el.className = 'estado ' + e;
  $('.txt', el).textContent = {
    ok: [Dados.dadosOk && 'pasta de dados', Dados.pastaOk && 'backup'].filter(Boolean).length ? 'Salvo · ' + [Dados.dadosOk && 'pasta de dados', Dados.pastaOk && 'backup'].filter(Boolean).join(' e ') : 'Salvo no navegador',
    pendente: 'Salvando…', erro: 'Erro ao salvar!',
    reconectar: 'Clique para liberar as pastas',
  }[e] || e;
  el.title = [Dados.pastaDadosNome && `Pasta de dados: ${Dados.pastaDadosNome}`, Dados.pastaNome && `Pasta de backup: ${Dados.pastaNome}${Dados.ultimoBackup ? ' — último backup ' + fmtDataHora(Dados.ultimoBackup) : ''}`]
    .filter(Boolean).join('\n') || 'Os dados ficam neste navegador. Em Ajustes você pode ligar o backup automático.';
}
function avisoPuxado() {
  const p = Dados.puxado;
  if (p && p.registros) aviso(`Último backup (${p.arquivo}) lido: ${p.registros} registro(s) atualizado(s).`, 'ok');
}
function renderTopo() {
  const c = cfg();
  $('#topo-unidade').textContent = c.unidade.nome || 'Unidade de Saúde';
  const reg = [c.prof.conselho && c.prof.reg ? `${c.prof.conselho} ${c.prof.reg}` : '', c.prof.uf].filter(Boolean).join('/');
  $('#topo-prof').textContent = c.prof.nome ? [c.prof.nome, reg, c.prof.esp].filter(Boolean).join(' · ') : 'Configure o profissional em Ajustes';
  $('#topo-logo').src = c.imp.logoImg || 'img/logo-sus.webp';
  $$('.abas-topo button').forEach(b => b.classList.toggle('ativo', b.dataset.secao === E.secao));
}

/* ═════════ Lista de pacientes ═════════ */
function renderLista() {
  const q = semAcento(E.busca).trim(), qd = E.busca.replace(/\D/g, '');
  const lista = Dados.listar('pacientes', p => !q || semAcento(p.nome).includes(q) || (qd.length >= 3 && (String(p.cpf || '').replace(/\D/g, '').includes(qd) || String(p.cns || '').replace(/\D/g, '').includes(qd))))
    .sort((a, b) => String(b.usoEm || b.criadoEm).localeCompare(String(a.usoEm || a.criadoEm)));
  $('#lista-pac').innerHTML = lista.length ? lista.slice(0, 300).map(p => `<li data-id="${p.id}" class="${p.id === E.pacId ? 'ativo' : ''}">
      <div class="n">${esc(p.nome)}</div><div class="d">${esc([p.nasc ? idade(p.nasc) : '', p.cns ? 'CNS ' + fmtCNS(p.cns) : p.cpf ? 'CPF ' + fmtCPF(p.cpf) : ''].filter(Boolean).join(' · ') || 'sem documento')}</div></li>`).join('')
    : `<li class="vazia">${q ? 'Nenhum paciente encontrado.<br>Use “+ Novo paciente”.' : 'Nenhum paciente ainda.'}</li>`;
  const n = Dados.listar('pacientes').length;
  $('#lateral-rodape').textContent = `${n} paciente${n === 1 ? '' : 's'} · ${Dados.listar('receitas').length} receitas · ${Dados.listar('documentos').length} documentos`;
}

function ligarEventosFixos() {
  $('.abas-topo').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; E.secao = b.dataset.secao; renderTopo(); renderPrincipal(); });
  $('#busca').addEventListener('input', e => { E.busca = e.target.value; renderLista(); });
  $('#busca').addEventListener('keydown', e => { if (e.key === 'Enter') { const li = $('#lista-pac li[data-id]'); if (li) abrirPaciente(li.dataset.id); else dlgPaciente(null, E.busca); } });
  $('#lista-pac').addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (li) abrirPaciente(li.dataset.id); });
  $('#btn-novo-pac').addEventListener('click', () => dlgPaciente(null, /\d/.test(E.busca) ? '' : E.busca));
  $$('[data-fechar]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && E.secao === 'atender' && pac() && !$('dialog[open]')) {
      e.preventDefault(); E.aba === 'docs' ? imprimirDocumento() : imprimirReceita();
    }
  });
  $('#estado').addEventListener('click', async () => {
    if (Dados.estado !== 'reconectar') return;
    try { await Dados.reconectar(); avisoPuxado(); } catch (e) { aviso('Não foi possível abrir a pasta: ' + e.message, 'erro'); }
  });
  ligarDlgPaciente(); ligarDlgImprimir();
}

function abrirPaciente(id) {
  E.pacId = id; E.secao = 'atender';
  const p = pac();
  if (p) { p.usoEm = Dados.agora(); Dados.salvar('pacientes', p); }
  renderTopo(); renderLista(); renderPrincipal();
}

/* ═════════ Cadastro do paciente ═════════ */
function dlgPaciente(id, nomeInicial = '') {
  const d = $('#dlg-paciente'), f = $('#form-paciente'), p = id ? Dados.obter('pacientes', id) : null;
  f.reset(); f.dataset.id = id || '';
  $('#dlg-paciente-tit').textContent = p ? 'Editar paciente' : 'Novo paciente';
  for (const el of f.elements) if (el.name) el.value = p ? (p[el.name] || '') : '';
  if (!p && nomeInicial) f.elements.nome.value = nomeInicial;
  $('#btn-excluir-pac').hidden = !p;
  d.showModal(); f.elements.nome.focus();
}
function ligarDlgPaciente() {
  const f = $('#form-paciente');
  f.addEventListener('submit', e => {
    if (e.submitter?.value !== 'ok') return;
    const id = f.dataset.id, p = id ? { ...Dados.obter('pacientes', id) } : {};
    for (const el of f.elements) if (el.name) p[el.name] = el.value.trim();
    if (!p.nome) return e.preventDefault();
    p.nome = p.nome.toUpperCase() === p.nome || p.nome.toLowerCase() === p.nome ? p.nome.replace(/\S+/g, w => /^(da|de|do|das|dos|e)$/i.test(w) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()) : p.nome;
    p.usoEm = Dados.agora();
    const salvo = Dados.salvar('pacientes', p);
    E.pacId = salvo.id; E.secao = 'atender'; E.busca = ''; $('#busca').value = '';
    renderTopo(); renderLista(); renderPrincipal();
    aviso(id ? 'Cadastro atualizado' : 'Paciente cadastrado', 'ok');
  });
  $('#btn-excluir-pac').addEventListener('click', () => {
    const id = f.dataset.id, p = Dados.obter('pacientes', id);
    if (!p || !confirm(`Excluir ${p.nome} e todo o histórico dele(a)? As cópias de segurança diárias continuam em dados/backups/.`)) return;
    Dados.listar('receitas', r => r.pacienteId === id).forEach(r => Dados.excluir('receitas', r.id));
    Dados.listar('documentos', r => r.pacienteId === id).forEach(r => Dados.excluir('documentos', r.id));
    Dados.excluir('pacientes', id);
    $('#dlg-paciente').close(); E.pacId = null; renderLista(); renderPrincipal();
  });
}

/* ═════════ Área principal ═════════ */
function renderPrincipal() {
  const m = $('#principal');
  m.onclick = m.oninput = m.onchange = null;
  if (E.secao === 'modelos') return renderModelos(m);
  if (E.secao === 'ajustes') return renderAjustes(m);
  const p = pac();
  if (!p) return renderBoasVindas(m);
  renderPaciente(m, p);
}

function renderBoasVindas(m) {
  const c = cfg();
  m.innerHTML = `<div class="boas-vindas">
    <img src="${esc(c.imp.logoImg || 'img/logo-sus.webp')}" alt="SUS">
    <h1>Prescrição Fácil</h1><p><b>${esc(c.unidade.nome)}</b></p>
    <p>Escolha um paciente na lista ao lado ou cadastre um novo.<br>
    Tudo o que você escreve é salvo sozinho: receitas em andamento, histórico e modelos.</p>
    ${Dados.temPastaAPI && !Dados.pastaNome ? '<p class="dica">Dica: em <b>Ajustes → Backup automático</b> você escolhe uma pasta que recebe uma cópia por dia, sozinha — e o último backup é lido de volta ao abrir a página.</p>' : ''}
    ${!c.prof.nome ? '<p><b>Primeiro uso?</b> Preencha os dados da unidade e do profissional em <b>Ajustes</b> — eles saem no cabeçalho e na assinatura das receitas.</p>' : ''}
    <div class="atalhos"><button class="btn primario" id="bv-novo">+ Novo paciente</button>
    ${!c.prof.nome ? '<button class="btn" id="bv-ajustes">Abrir Ajustes</button>' : ''}</div></div>`;
  $('#bv-novo').onclick = () => dlgPaciente(null);
  $('#bv-ajustes') && ($('#bv-ajustes').onclick = () => { E.secao = 'ajustes'; renderTopo(); renderPrincipal(); });
}

function rascunhoRx(p) {
  p.rx ||= { itens: [], obs: '', data: hoje() };
  if (p.rx.data < hoje()) p.rx.data = hoje();
  return p.rx;
}
function rascunhoDoc(p) {
  p.doc ||= { docTipo: 'atestado', titulo: '', corpo: '', data: hoje(), cid: '', cidAut: false };
  if (p.doc.data < hoje()) p.doc.data = hoje();
  return p.doc;
}
const salvarPac = debounce(() => { const p = pac(); if (p) Dados.salvar('pacientes', p); }, 350);

function renderPaciente(m, p) {
  const nRx = Dados.listar('receitas', r => r.pacienteId === p.id).length, nDoc = Dados.listar('documentos', r => r.pacienteId === p.id).length;
  const ini = p.nome.split(/\s+/).filter(w => w.length > 2).slice(0, 2).map(w => w[0]).join('').toUpperCase() || p.nome[0];
  m.innerHTML = `
    <div class="pac-cab"><div class="av">${esc(ini)}</div>
      <div style="flex:1;min-width:0"><h1>${esc(p.nome)}</h1>
        <div class="meta">${[p.nasc ? `${fmtData(p.nasc)} · ${idade(p.nasc)}` : '', SEXO[p.sexo], p.cns ? 'CNS ' + fmtCNS(p.cns) : '', p.cpf ? 'CPF ' + fmtCPF(p.cpf) : '', p.tel].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}
        ${p.alergias ? `<span class="alergia">Alergia: ${esc(p.alergias)}</span>` : ''}</div></div>
      <button class="btn" id="btn-editar-pac">Editar cadastro</button></div>
    <div class="abas" role="tablist">
      <button data-aba="receita" class="${E.aba === 'receita' ? 'ativo' : ''}">Receita</button>
      <button data-aba="docs" class="${E.aba === 'docs' ? 'ativo' : ''}">Atestados e documentos</button>
      <button data-aba="hist" class="${E.aba === 'hist' ? 'ativo' : ''}">Histórico <span class="cont">${nRx + nDoc}</span></button>
    </div><div id="conteudo-aba"></div>`;
  $('#btn-editar-pac').onclick = () => dlgPaciente(p.id);
  $('.abas').onclick = e => { const b = e.target.closest('button'); if (!b) return; E.aba = b.dataset.aba; renderPaciente(m, pac()); };
  const c = $('#conteudo-aba');
  if (E.aba === 'docs') renderDocumento(c, p); else if (E.aba === 'hist') renderHistorico(c, p); else renderReceita(c, p);
}

/* ═════════ Catálogo de medicamentos (para completar) ═════════ */
function catalogo() {
  const mapa = new Map();
  const add = it => { if (it?.nome) mapa.set(semAcento(it.nome), it); };
  Dados.listar('modelos', m => m.tipo === 'receita').forEach(m => (m.itens || []).forEach(add));
  Dados.listar('receitas').sort((a, b) => String(a.em).localeCompare(String(b.em))).forEach(r => (r.itens || []).forEach(add));
  return mapa;
}
function datalistMeds() {
  return `<datalist id="dl-meds">${[...catalogo().values()].map(i => `<option value="${esc(i.nome)}">`).join('')}</datalist>
    <datalist id="dl-vias">${VIAS.map(v => `<option value="${v}">`).join('')}</datalist>`;
}

/* ═════════ Editor de itens (receita e modelos) ═════════
   ctx = { itens: () => array, salvar: () => void, selecao: bool } */
function editorItens(el, ctx) {
  function linha(it, i) {
    const t = it.tipo || 'comum';
    return `<div class="item ${t}${ctx.selecao && !it.sel ? ' desmarcado' : ''}" data-i="${i}">
      <div class="sel">${ctx.selecao ? `<input type="checkbox" data-f="sel" ${it.sel ? 'checked' : ''} title="Incluir na próxima impressão">` : ''}<span class="num">${i + 1}</span></div>
      <div class="campos">
        <label>Medicamento / apresentação<input data-f="nome" list="dl-meds" value="${esc(it.nome)}" placeholder="Ex.: Amoxicilina 500 mg cápsula" autocomplete="off"></label>
        <label>Quantidade<input data-f="qtd" value="${esc(it.qtd)}" placeholder="Ex.: 21 cápsulas" autocomplete="off"></label>
        <label>Via<input data-f="via" list="dl-vias" value="${esc(it.via || 'Oral')}" autocomplete="off"></label>
        <label>Tipo de receita<select data-f="tipo">${Object.entries(TIPOS_ITEM).map(([k, v]) => `<option value="${k}" ${k === t ? 'selected' : ''}>${v.rot}</option>`).join('')}</select></label>
        <label class="pos">Posologia / orientação<textarea data-f="pos" rows="1" placeholder="Ex.: Tomar 1 cápsula de 8 em 8 horas por 7 dias.">${esc(it.pos)}</textarea></label>
        ${it.impressoEm ? `<div class="selo">✓ Impresso em ${esc(fmtDataHora(it.impressoEm))}</div>` : ''}
      </div>
      <div class="acoes">
        <button class="btn icone" data-a="sobe" title="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="btn icone" data-a="desce" title="Descer" ${i === ctx.itens().length - 1 ? 'disabled' : ''}>↓</button>
        <button class="btn icone" data-a="dup" title="Duplicar">⧉</button>
        <button class="btn icone perigo" data-a="del" title="Remover">✕</button>
      </div></div>`;
  }
  function render() {
    const itens = ctx.itens();
    el.innerHTML = itens.length ? itens.map(linha).join('') : '<div class="vazio">Nenhum item. Use “+ Adicionar medicamento” ou aplique um modelo.</div>';
    $$('textarea', el).forEach(autoAltura);
    ctx.aoMudar?.();
  }
  const autoAltura = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  el.addEventListener('input', e => {
    const row = e.target.closest('.item'), f = e.target.dataset.f; if (!row || !f) return;
    const it = ctx.itens()[row.dataset.i];
    it[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (f === 'pos') autoAltura(e.target);
    if (f === 'sel') row.classList.toggle('desmarcado', !it.sel);
    if (f === 'tipo') { row.className = `item ${it.tipo}${ctx.selecao && !it.sel ? ' desmarcado' : ''}`; }
    ctx.salvar(); if (f === 'sel' || f === 'tipo') ctx.aoMudar?.();
  });
  el.addEventListener('change', e => {
    if (e.target.dataset.f !== 'nome') return;
    const row = e.target.closest('.item'), it = ctx.itens()[row.dataset.i];
    const conhecido = catalogo().get(semAcento(it.nome));
    if (conhecido && !it.qtd && !it.pos) {
      Object.assign(it, { qtd: conhecido.qtd || '', via: conhecido.via || 'Oral', pos: conhecido.pos || '', tipo: conhecido.tipo || 'comum' });
      ctx.salvar(); render();
      $(`.item[data-i="${row.dataset.i}"] [data-f="qtd"]`, el)?.focus();
    }
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const itens = ctx.itens(), i = Number(b.closest('.item').dataset.i);
    if (b.dataset.a === 'del') itens.splice(i, 1);
    if (b.dataset.a === 'dup') itens.splice(i + 1, 0, { ...itens[i], id: Dados.uid(), impressoEm: '' });
    if (b.dataset.a === 'sobe' && i > 0) [itens[i - 1], itens[i]] = [itens[i], itens[i - 1]];
    if (b.dataset.a === 'desce' && i < itens.length - 1) [itens[i + 1], itens[i]] = [itens[i], itens[i + 1]];
    ctx.salvar(); render();
  });
  render();
  return { render, adicionar(it = {}) {
    ctx.itens().push({ id: Dados.uid(), tipo: 'comum', nome: '', qtd: '', via: 'Oral', pos: '', sel: true, ...it });
    ctx.salvar(); render();
    const ult = $$('.item', el).pop(); ult && $('[data-f="nome"]', ult).focus();
  } };
}

/* ═════════ Aba Receita ═════════ */
function renderReceita(c, p) {
  const rx = rascunhoRx(p);
  const modelos = Dados.listar('modelos', m => m.tipo === 'receita').sort((a, b) => a.nome.localeCompare(b.nome));
  c.innerHTML = `${datalistMeds()}
    <div class="barra">
      <select id="sel-modelo-rx"><option value="">Aplicar modelo de receita…</option>${modelos.map(m => `<option value="${m.id}">${esc(m.nome)} (${m.itens.length})</option>`).join('')}</select>
      <button class="btn" id="rx-salvar-modelo">Salvar como modelo</button>
      <span class="esp"></span>
      <button class="btn peq" id="rx-todos">Marcar todos</button>
      <button class="btn peq" id="rx-nenhum">Desmarcar todos</button>
      <button class="btn peq perigo" id="rx-limpar">Limpar receita</button>
    </div>
    ${p.alergias ? `<p class="dica"><span class="alergia">Alergia registrada: ${esc(p.alergias)}</span></p>` : ''}
    <div class="itens" id="itens"></div>
    <div class="barra" style="margin-top:12px"><button class="btn" id="rx-add">+ Adicionar medicamento</button></div>
    <div class="cartao"><div class="grade g4">
      <label class="col3">Orientações gerais (saem na receita comum)<textarea id="rx-obs" rows="2" placeholder="Ex.: Retornar em 30 dias com exames.">${esc(rx.obs)}</textarea></label>
      <label>Data da receita<input type="date" id="rx-data" value="${esc(rx.data)}"></label>
    </div></div>
    <div class="rodape-rx"><div class="res" id="rx-resumo"></div><span class="esp"></span>
      <button class="btn primario" id="rx-imprimir">Imprimir selecionados…</button></div>`;
  const resumo = () => {
    const sel = rascunhoRx(pac()).itens.filter(i => i.sel && i.nome);
    const por = t => sel.filter(i => (i.tipo || 'comum') === t).length;
    $('#rx-resumo').innerHTML = sel.length
      ? `<b>${sel.length}</b> item(ns) para imprimir: ${['comum', 'especial', 'antimicrobiano'].filter(por).map(t => `<span class="chip ${t}">${por(t)} ${TIPOS_ITEM[t].curto}</span>`).join(' ')}`
      : 'Nenhum item marcado para imprimir.';
    $('#rx-imprimir').disabled = !sel.length;
  };
  const ed = editorItens($('#itens'), { itens: () => rascunhoRx(pac()).itens, salvar: salvarPac, selecao: true, aoMudar: () => $('#rx-resumo') && resumo() });
  resumo();
  $('#rx-add').onclick = () => ed.adicionar();
  $('#rx-obs').oninput = e => { rascunhoRx(pac()).obs = e.target.value; salvarPac(); };
  $('#rx-data').onchange = e => { rascunhoRx(pac()).data = e.target.value || hoje(); salvarPac(); };
  $('#rx-todos').onclick = () => { rascunhoRx(pac()).itens.forEach(i => i.sel = true); salvarPac(); ed.render(); };
  $('#rx-nenhum').onclick = () => { rascunhoRx(pac()).itens.forEach(i => i.sel = false); salvarPac(); ed.render(); };
  $('#rx-limpar').onclick = () => { if (!confirm('Limpar todos os itens desta receita em andamento? O histórico não é apagado.')) return; const r = rascunhoRx(pac()); r.itens = []; r.obs = ''; salvarPac(); renderReceita(c, pac()); };
  $('#sel-modelo-rx').onchange = e => {
    const m = Dados.obter('modelos', e.target.value); if (!m) return;
    const r = rascunhoRx(pac());
    m.itens.forEach(it => r.itens.push({ ...it, id: Dados.uid(), sel: true, impressoEm: '' }));
    salvarPac(); e.target.value = ''; ed.render(); aviso(`Modelo “${m.nome}” aplicado`, 'ok');
  };
  $('#rx-salvar-modelo').onclick = () => {
    const r = rascunhoRx(pac()), base = r.itens.filter(i => i.nome && i.sel).length ? r.itens.filter(i => i.nome && i.sel) : r.itens.filter(i => i.nome);
    if (!base.length) return aviso('Não há itens para salvar.', 'erro');
    const nome = prompt(`Nome do modelo (${base.length} item(ns)${base.length < r.itens.filter(i => i.nome).length ? ', só os marcados' : ''}):`); if (!nome) return;
    Dados.salvar('modelos', { tipo: 'receita', nome: nome.trim(), itens: base.map(({ tipo, nome, qtd, via, pos }) => ({ tipo, nome, qtd, via, pos })) });
    aviso('Modelo salvo', 'ok'); renderReceita(c, pac());
  };
  $('#rx-imprimir').onclick = imprimirReceita;
}

function imprimirReceita() {
  const p = pac(), r = rascunhoRx(p);
  if (!r.itens.some(i => i.nome)) return aviso('A receita está vazia.', 'erro');
  abrirImpressao({ tipo: 'receita', pac: p, itens: () => rascunhoRx(pac()).itens.filter(i => i.nome), obs: r.obs, data: r.data, rascunho: true });
}

/* ═════════ Aba Documentos ═════════ */
function renderDocumento(c, p) {
  const d = rascunhoDoc(p);
  const modelos = Dados.listar('modelos', m => m.tipo === 'documento').sort((a, b) => a.nome.localeCompare(b.nome));
  c.innerHTML = `
    <div class="barra">
      <select id="sel-modelo-doc"><option value="">Aplicar modelo de documento…</option>${modelos.map(m => `<option value="${m.id}">${esc(m.nome)}</option>`).join('')}</select>
      <button class="btn" id="doc-salvar-modelo">Salvar como modelo</button><span class="esp"></span>
      <button class="btn peq perigo" id="doc-limpar">Limpar</button>
    </div>
    <div class="cartao"><div class="grade g4">
      <label>Tipo<select id="doc-tipo">${Object.entries(TIPOS_DOC).map(([k, v]) => `<option value="${k}" ${k === d.docTipo ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="col2">Título impresso<input id="doc-titulo" value="${esc(d.titulo)}" placeholder="${esc((TIPOS_DOC[d.docTipo] || '').toUpperCase())}"></label>
      <label>Data<input type="date" id="doc-data" value="${esc(d.data)}"></label>
      <label class="col4">Texto ${d.docTipo === 'exames' ? '(um exame por linha; depois de uma linha em branco, texto livre)' : ''}
        <textarea id="doc-corpo" rows="12">${esc(d.corpo)}</textarea></label>
      <label>CID-10 (opcional)<input id="doc-cid" value="${esc(d.cid)}" placeholder="Ex.: J06.9"></label>
      <label class="chk col3" ${d.docTipo === 'atestado' ? '' : 'hidden'}><input type="checkbox" id="doc-cidaut" ${d.cidAut ? 'checked' : ''}> O(a) paciente autorizou o CID no atestado (sem autorização ele não é impresso)</label>
    </div>
    <p class="dica">Campos automáticos: <code>{paciente}</code> <code>{documento}</code> <code>{idade}</code> <code>{nascimento}</code> <code>{data}</code> <code>{data_extenso}</code></p></div>
    <div class="rodape-rx"><div class="res">${esc(TIPOS_DOC[d.docTipo])}</div><span class="esp"></span><button class="btn primario" id="doc-imprimir">Imprimir…</button></div>`;
  const doc = () => rascunhoDoc(pac());
  const bind = (sel, campo, ev = 'input') => $(sel).addEventListener(ev, e => { doc()[campo] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; salvarPac(); });
  bind('#doc-titulo', 'titulo'); bind('#doc-corpo', 'corpo'); bind('#doc-cid', 'cid'); bind('#doc-cidaut', 'cidAut', 'change'); bind('#doc-data', 'data', 'change');
  $('#doc-tipo').onchange = e => {
    const dd = doc(); dd.docTipo = e.target.value;
    if (!dd.corpo.trim()) { const m = Dados.listar('modelos', x => x.tipo === 'documento' && x.docTipo === dd.docTipo)[0]; if (m) { dd.corpo = m.corpo; dd.titulo = m.titulo; } }
    salvarPac(); renderDocumento(c, pac());
  };
  $('#sel-modelo-doc').onchange = e => {
    const m = Dados.obter('modelos', e.target.value); if (!m) return;
    const dd = doc();
    if (dd.corpo.trim() && !confirm('Substituir o texto atual pelo do modelo?')) { e.target.value = ''; return; }
    Object.assign(dd, { docTipo: m.docTipo || 'livre', titulo: m.titulo || '', corpo: m.corpo || '' });
    salvarPac(); renderDocumento(c, pac());
  };
  $('#doc-salvar-modelo').onclick = () => {
    const dd = doc(); if (!dd.corpo.trim()) return aviso('Escreva o texto antes.', 'erro');
    const nome = prompt('Nome do modelo:', dd.titulo || TIPOS_DOC[dd.docTipo]); if (!nome) return;
    Dados.salvar('modelos', { tipo: 'documento', nome: nome.trim(), docTipo: dd.docTipo, titulo: dd.titulo, corpo: dd.corpo });
    aviso('Modelo salvo', 'ok'); renderDocumento(c, pac());
  };
  $('#doc-limpar').onclick = () => { const dd = doc(); Object.assign(dd, { titulo: '', corpo: '', cid: '', cidAut: false }); salvarPac(); renderDocumento(c, pac()); };
  $('#doc-imprimir').onclick = imprimirDocumento;
}
function imprimirDocumento() {
  const p = pac(), d = rascunhoDoc(p);
  if (!d.corpo.trim()) return aviso('O documento está vazio.', 'erro');
  abrirImpressao({ tipo: 'doc', pac: p, d: { ...d, titulo: d.titulo || (TIPOS_DOC[d.docTipo] || '').toUpperCase() }, rascunho: true });
}

/* ═════════ Aba Histórico ═════════ */
function renderHistorico(c, p) {
  const regs = [
    ...Dados.listar('receitas', r => r.pacienteId === p.id).map(r => ({ ...r, _t: 'rx' })),
    ...Dados.listar('documentos', r => r.pacienteId === p.id).map(r => ({ ...r, _t: 'doc' })),
  ].sort((a, b) => String(b.impressoEm || b.criadoEm).localeCompare(String(a.impressoEm || a.criadoEm)));
  c.innerHTML = regs.length ? `<div class="hist">${regs.map(r => r._t === 'rx' ? `
    <div class="hist-item"><div><div class="t">Receita de ${esc(fmtData(r.data))} ${[...new Set(r.itens.map(i => i.tipo || 'comum'))].map(t => `<span class="chip ${t}">${TIPOS_ITEM[t].curto}</span>`).join(' ')}</div>
      <div class="d">Impressa em ${esc(fmtDataHora(r.impressoEm))}${r.vezes > 1 ? ` · ${r.vezes} impressões` : ''}</div></div>
      <div class="acoes"><button class="btn peq" data-a="rx-reimp" data-id="${r.id}">Reimprimir</button><button class="btn peq" data-a="rx-usar" data-id="${r.id}">Usar de novo</button>
      <button class="btn peq icone perigo" data-a="rx-del" data-id="${r.id}" title="Excluir do histórico">✕</button></div>
      <ul class="lst">${r.itens.map(i => `<li><b>${esc(i.nome)}</b>${i.qtd ? ' — ' + esc(i.qtd) : ''}${i.pos ? ' · ' + esc(i.pos) : ''}</li>`).join('')}</ul></div>` : `
    <div class="hist-item"><div><div class="t">${esc(r.titulo || TIPOS_DOC[r.docTipo])} <span class="chip">${esc(fmtData(r.data))}</span></div>
      <div class="d">Impresso em ${esc(fmtDataHora(r.impressoEm))}</div></div>
      <div class="acoes"><button class="btn peq" data-a="doc-reimp" data-id="${r.id}">Reimprimir</button><button class="btn peq" data-a="doc-usar" data-id="${r.id}">Usar de novo</button>
      <button class="btn peq icone perigo" data-a="doc-del" data-id="${r.id}" title="Excluir do histórico">✕</button></div>
      <p class="lst" style="padding:0;white-space:pre-line">${esc(String(r.corpo || '').slice(0, 260))}${String(r.corpo || '').length > 260 ? '…' : ''}</p></div>`).join('')}</div>`
    : '<div class="vazio">Nada impresso ainda para este paciente. Cada receita ou documento impresso fica guardado aqui.</div>';
  c.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const id = b.dataset.id, a = b.dataset.a;
    if (a === 'rx-reimp') { const r = Dados.obter('receitas', id); abrirImpressao({ tipo: 'receita', pac: pac(), itens: () => r.itens, obs: r.obs, data: r.data, historico: r }); }
    if (a === 'rx-usar') {
      const r = Dados.obter('receitas', id), rx = rascunhoRx(pac());
      rx.itens.forEach(i => i.sel = false);
      r.itens.forEach(i => rx.itens.push({ ...i, id: Dados.uid(), sel: true, impressoEm: '' }));
      if (r.obs && !rx.obs) rx.obs = r.obs;
      Dados.salvar('pacientes', pac()); E.aba = 'receita'; renderPrincipal(); aviso('Itens copiados para a receita (marcados para imprimir).', 'ok');
    }
    if (a === 'doc-reimp') { const r = Dados.obter('documentos', id); abrirImpressao({ tipo: 'doc', pac: pac(), d: r, historico: r }); }
    if (a === 'doc-usar') {
      const r = Dados.obter('documentos', id), pp = pac();
      pp.doc = { docTipo: r.docTipo, titulo: r.titulo, corpo: r.corpo, data: hoje(), cid: r.cid || '', cidAut: !!r.cidAut };
      Dados.salvar('pacientes', pp); E.aba = 'docs'; renderPrincipal();
    }
    if (a.endsWith('-del') && confirm('Excluir este registro do histórico?')) { Dados.excluir(a.startsWith('rx') ? 'receitas' : 'documentos', id); renderPrincipal(); renderLista(); }
  };
}

/* ═════════ Diálogo de impressão: seleção + pré-visualização ═════════ */
let IMP = null;
function abrirImpressao(ctx) {
  const c = cfg();
  IMP = { ...ctx, formato: ctx.tipo === 'receita' ? c.imp.formatoRx : c.imp.formatoDoc, fonte: c.imp.fonte, tamanho: c.imp.tamanho };
  // Na reimpressão, a seleção é local ao diálogo e começa com tudo marcado.
  if (!ctx.rascunho && ctx.tipo === 'receita') IMP.selLocal = new Set(ctx.itens().map((_, i) => i));
  $('#imp-formato').value = IMP.formato;
  $('#imp-fonte').innerHTML = FONTES.map(f => `<option ${f.id === IMP.fonte ? 'selected' : ''}>${esc(f.id)}</option>`).join('');
  $('#imp-tam').value = IMP.tamanho; $('#imp-tam-v').textContent = IMP.tamanho + ' pt';
  $('#imp-desmarcar').closest('label').hidden = !(ctx.rascunho && ctx.tipo === 'receita');
  renderItensImp();
  $('#dlg-imprimir').showModal();
  atualizarPrevia();
}
function selecionadosImp() {
  if (IMP.tipo !== 'receita') return [];
  const itens = IMP.itens();
  return IMP.selLocal ? itens.filter((_, i) => IMP.selLocal.has(i)) : itens.filter(i => i.sel);
}
function renderItensImp() {
  const box = $('#imp-itens');
  if (IMP.tipo !== 'receita') { box.innerHTML = `<p class="dica"><b>${esc(IMP.d.titulo || TIPOS_DOC[IMP.d.docTipo])}</b> — ${esc(IMP.pac.nome)}</p>`; return; }
  const itens = IMP.itens(), marcado = (it, i) => IMP.selLocal ? IMP.selLocal.has(i) : !!it.sel;
  const grupos = ['especial', 'antimicrobiano', 'comum'].map(t => ({ t, lst: itens.map((it, i) => ({ it, i })).filter(x => (x.it.tipo || 'comum') === t) })).filter(g => g.lst.length);
  box.innerHTML = `<p class="dica">Marque o que vai nesta impressão. O resto fica guardado para a próxima.</p>` + grupos.map(g => `<div class="imp-grupo">
    <h4><span class="chip ${g.t}">${TIPOS_ITEM[g.t].rot}</span></h4>
    ${g.lst.map(({ it, i }) => `<label class="chk"><input type="checkbox" data-i="${i}" ${marcado(it, i) ? 'checked' : ''}>
      <span>${esc(it.nome)}${it.qtd ? ` — ${esc(it.qtd)}` : ''}${it.impressoEm ? `<small>já impresso em ${esc(fmtDataHora(it.impressoEm))}</small>` : ''}</span></label>`).join('')}</div>`).join('');
}
function optsImp() {
  const c = cfg();
  const base = { cfg: c, pac: IMP.pac, formato: IMP.formato, fonte: IMP.fonte, tamanho: IMP.tamanho, tipo: IMP.tipo };
  if (IMP.tipo === 'receita') base.r = { itens: selecionadosImp(), obs: IMP.obs, data: IMP.data };
  else base.d = IMP.d;
  return base;
}
const atualizarPrevia = debounce(() => {
  if (!IMP) return;
  const o = optsImp();
  const vazio = IMP.tipo === 'receita' && !o.r.itens.length;
  $('#btn-imp-ok').disabled = vazio;
  if (IMP.tipo === 'receita') {
    const n = vazio ? 0 : Impressao.contarFolhas(o);
    const fmt = { a4p: 'A4 paisagem', a5: 'A5', a4: 'A4 retrato' }[o.formato];
    $('#imp-resumo').textContent = vazio ? 'Nenhum item marcado.' : `${o.r.itens.length} item(ns) → ${n} folha(s) ${fmt}. Controle especial e antimicrobiano saem sempre em 2 vias.`
      + (o.r.itens.some(i => i.tipo === 'especial') ? ' O receituário de controle especial serve para as listas C1, C5 e adendos (ex.: antidepressivos, anticonvulsivantes). Listas A e B (ex.: benzodiazepínicos, opioides) exigem Notificação de Receita em talão próprio, que este sistema não imprime.' : '');
  } else $('#imp-resumo').textContent = '';
  if (vazio) { $('#previa-caixa').innerHTML = '<p class="previa-vazia">Nenhum item marcado.</p>'; return; }
  Impressao.previa($('#previa-caixa'), o);
}, 120);

function ligarDlgImprimir() {
  $('#imp-itens').addEventListener('change', e => {
    const i = Number(e.target.dataset.i); if (Number.isNaN(i)) return;
    if (IMP.selLocal) { e.target.checked ? IMP.selLocal.add(i) : IMP.selLocal.delete(i); }
    else { IMP.itens()[i].sel = e.target.checked; Dados.salvar('pacientes', pac()); }
    atualizarPrevia();
  });
  const lembrar = (campo, v) => { const c = cfg(); c.imp[campo] = v; salvarCfg(c); };
  $('#imp-formato').onchange = e => { IMP.formato = e.target.value; lembrar(IMP.tipo === 'receita' ? 'formatoRx' : 'formatoDoc', IMP.formato); atualizarPrevia(); };
  $('#imp-fonte').onchange = e => { IMP.fonte = e.target.value; lembrar('fonte', IMP.fonte); atualizarPrevia(); };
  $('#imp-tam').oninput = e => { IMP.tamanho = Number(e.target.value); $('#imp-tam-v').textContent = IMP.tamanho + ' pt'; lembrar('tamanho', IMP.tamanho); atualizarPrevia(); };
  $('#dlg-imprimir').addEventListener('close', () => { IMP = null; if (E.secao === 'atender') renderPrincipal(); });
  window.addEventListener('resize', () => IMP && atualizarPrevia());
  $('#btn-imp-ok').onclick = async () => {
    const o = optsImp(), agora = Dados.agora();
    await Impressao.imprimir(o);
    if (IMP.teste) { $('#dlg-imprimir').close(); return; }
    if (IMP.historico) {
      const col = IMP.tipo === 'receita' ? 'receitas' : 'documentos', r = Dados.obter(col, IMP.historico.id);
      if (r) { r.impressoEm = agora; r.vezes = (r.vezes || 1) + 1; Dados.salvar(col, r); }
    } else if (IMP.tipo === 'receita') {
      Dados.salvar('receitas', { pacienteId: IMP.pac.id, data: o.r.data, obs: o.r.obs, formato: o.formato, impressoEm: agora, vezes: 1,
        itens: o.r.itens.map(({ tipo, nome, qtd, via, pos }) => ({ tipo: tipo || 'comum', nome, qtd, via, pos })) });
      const p = pac();
      for (const it of rascunhoRx(p).itens) if (it.sel && it.nome) { it.impressoEm = agora; if ($('#imp-desmarcar').checked) it.sel = false; }
      Dados.salvar('pacientes', p);
    } else {
      const { docTipo, titulo, corpo, data, cid, cidAut } = o.d;
      Dados.salvar('documentos', { pacienteId: IMP.pac.id, docTipo, titulo, corpo, data, cid, cidAut, formato: o.formato, impressoEm: agora });
    }
    $('#dlg-imprimir').close(); renderLista(); aviso('Enviado para a impressora e guardado no histórico.', 'ok');
  };
}

/* ═════════ Modelos ═════════ */
function renderModelos(m) {
  const rx = Dados.listar('modelos', x => x.tipo === 'receita').sort((a, b) => a.nome.localeCompare(b.nome));
  const docs = Dados.listar('modelos', x => x.tipo === 'documento').sort((a, b) => a.nome.localeCompare(b.nome));
  const card = x => `<div class="mod"><div class="t">${esc(x.nome)}</div>
    <div class="r">${x.tipo === 'receita' ? x.itens.map(i => `• ${esc(i.nome)}${i.tipo && i.tipo !== 'comum' ? ` [${TIPOS_ITEM[i.tipo].curto}]` : ''}`).join('\n') : `${esc(TIPOS_DOC[x.docTipo] || '')}\n${esc(String(x.corpo || '').slice(0, 160))}`}</div>
    <div class="acoes"><button class="btn peq" data-a="edit" data-id="${x.id}">Editar</button><button class="btn peq" data-a="dup" data-id="${x.id}">Duplicar</button>
    <span class="esp"></span><button class="btn peq icone perigo" data-a="del" data-id="${x.id}" title="Excluir">✕</button></div></div>`;
  m.innerHTML = `<h1 style="margin-bottom:6px">Modelos</h1>
    <p class="dica">Modelos prontos para aplicar com um clique. Também dá para criar um a partir da receita ou do documento do paciente (“Salvar como modelo”).</p>
    <div class="cartao"><div class="barra"><h3 style="margin:0">Receitas (${rx.length})</h3><span class="esp"></span><button class="btn primario" id="novo-mod-rx">+ Novo modelo de receita</button></div>
      <div class="mod-lista">${rx.map(card).join('') || '<div class="vazio">Nenhum modelo de receita.</div>'}</div></div>
    <div class="cartao"><div class="barra"><h3 style="margin:0">Atestados e documentos (${docs.length})</h3><span class="esp"></span><button class="btn primario" id="novo-mod-doc">+ Novo modelo de documento</button></div>
      <div class="mod-lista">${docs.map(card).join('') || '<div class="vazio">Nenhum modelo de documento.</div>'}</div></div>`;
  $('#novo-mod-rx').onclick = () => editarModelo({ tipo: 'receita', nome: '', itens: [] });
  $('#novo-mod-doc').onclick = () => editarModelo({ tipo: 'documento', nome: '', docTipo: 'atestado', titulo: '', corpo: '' });
  m.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b || !b.dataset.id) return;
    const x = Dados.obter('modelos', b.dataset.id);
    if (b.dataset.a === 'edit') editarModelo(JSON.parse(JSON.stringify(x)));
    if (b.dataset.a === 'dup') { const { id, criadoEm, em, ...resto } = JSON.parse(JSON.stringify(x)); Dados.salvar('modelos', { ...resto, nome: x.nome + ' (cópia)' }); renderModelos(m); }
    if (b.dataset.a === 'del' && confirm(`Excluir o modelo “${x.nome}”?`)) { Dados.excluir('modelos', x.id); renderModelos(m); }
  };
}
function editarModelo(mod) {
  const d = $('#dlg'), c = $('#dlg-corpo');
  d.style.width = mod.tipo === 'receita' ? 'min(1000px,96vw)' : '';
  c.innerHTML = `<h2>${mod.id ? 'Editar' : 'Novo'} modelo de ${mod.tipo === 'receita' ? 'receita' : 'documento'}</h2>
    <div class="grade"><label>Nome do modelo<input id="mod-nome" value="${esc(mod.nome)}"></label>
    ${mod.tipo === 'receita' ? `${datalistMeds()}<div class="itens" id="mod-itens"></div><div><button class="btn" id="mod-add">+ Adicionar medicamento</button></div>` : `
      <div class="grade g2"><label>Tipo<select id="mod-doctipo">${Object.entries(TIPOS_DOC).map(([k, v]) => `<option value="${k}" ${k === mod.docTipo ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>Título impresso<input id="mod-titulo" value="${esc(mod.titulo)}"></label></div>
      <label>Texto<textarea id="mod-corpo" rows="12">${esc(mod.corpo)}</textarea></label>
      <p class="dica">Campos automáticos: {paciente} {documento} {idade} {nascimento} {data} {data_extenso}</p>`}</div>
    <div class="dlg-acoes"><span class="esp"></span><button class="btn" id="mod-cancelar">Cancelar</button><button class="btn primario" id="mod-ok">Salvar modelo</button></div>`;
  let ed;
  if (mod.tipo === 'receita') { ed = editorItens($('#mod-itens'), { itens: () => mod.itens, salvar: () => {}, selecao: false }); $('#mod-add').onclick = () => ed.adicionar(); }
  $('#mod-cancelar').onclick = () => d.close();
  $('#mod-ok').onclick = () => {
    mod.nome = $('#mod-nome').value.trim();
    if (!mod.nome) return aviso('Dê um nome ao modelo.', 'erro');
    if (mod.tipo === 'receita') mod.itens = mod.itens.filter(i => i.nome).map(({ tipo, nome, qtd, via, pos }) => ({ tipo, nome, qtd, via, pos }));
    else { mod.docTipo = $('#mod-doctipo').value; mod.titulo = $('#mod-titulo').value; mod.corpo = $('#mod-corpo').value; }
    Dados.salvar('modelos', mod); d.close(); renderPrincipal(); aviso('Modelo salvo', 'ok');
  };
  d.showModal();
  if (mod.tipo === 'receita' && !mod.itens.length) ed.adicionar(); else $('#mod-nome').focus();
}

/* ═════════ Ajustes ═════════ */
function renderAjustes(m) {
  const c = cfg(), u = c.unidade, pr = c.prof, im = c.imp;
  const campo = (rot, k, v, extra = '') => `<label ${extra}>${rot}<input data-cfg="${k}" value="${esc(v)}"></label>`;
  m.innerHTML = `<div class="ajustes"><h1 style="margin-bottom:14px">Ajustes</h1>
    <div class="cartao"><h3>Unidade de saúde (cabeçalho dos impressos)</h3><div class="grade g4">
      ${campo('Nome da unidade', 'unidade.nome', u.nome, 'class="col2"')}${campo('CNES', 'unidade.cnes', u.cnes)}${campo('Telefone', 'unidade.tel', u.tel)}
      ${campo('Endereço', 'unidade.end', u.end, 'class="col2"')}${campo('Cidade', 'unidade.cidade', u.cidade)}${campo('UF', 'unidade.uf', u.uf)}
    </div></div>
    <div class="cartao"><h3>Profissional prescritor (assinatura e identificação do emitente)</h3><div class="grade g4">
      ${campo('Nome completo', 'prof.nome', pr.nome, 'class="col2"')}${campo('Conselho', 'prof.conselho', pr.conselho)}${campo('Número do registro', 'prof.reg', pr.reg)}
      ${campo('UF do registro', 'prof.uf', pr.uf)}${campo('Especialidade / cargo', 'prof.esp', pr.esp, 'class="col3"')}
    </div></div>
    <div class="cartao"><h3>Impressão</h3><div class="grade g4">
      <label>Fonte<select data-cfg="imp.fonte">${FONTES.map(f => `<option ${f.id === im.fonte ? 'selected' : ''}>${esc(f.id)}</option>`).join('')}</select></label>
      <label title="O cabeçalho, os dados do paciente e a assinatura têm tamanho fixo">Tamanho dos itens prescritos e orientações (pt)<input type="number" data-cfg="imp.tamanho" min="7" max="16" step="0.5" value="${im.tamanho}"></label>
      <label>Margem (mm)<input type="number" data-cfg="imp.margem" min="4" max="25" value="${im.margem}"></label>
      <label>Receita comum<select data-cfg="imp.viasComum"><option value="2" ${im.viasComum == 2 ? 'selected' : ''}>2 vias (1ª retenção + 2ª paciente)</option><option value="1" ${im.viasComum == 1 ? 'selected' : ''}>1 via</option></select></label>
      <label>Formato da receita<select data-cfg="imp.formatoRx">${fmtOpts(im.formatoRx)}</select></label>
      <label>Formato dos documentos<select data-cfg="imp.formatoDoc"><option value="a4" ${im.formatoDoc === 'a4' ? 'selected' : ''}>A4 retrato</option><option value="a5" ${im.formatoDoc === 'a5' ? 'selected' : ''}>A5 retrato</option></select></label>
      <fieldset class="col4 imp-fs" style="grid-template-columns:repeat(3,1fr)"><legend>Máximo de itens por receita</legend>
        <label>Receita comum<input type="number" data-cfg="imp.maxComum" min="1" max="15" value="${im.maxComum}"></label>
        <label>Antimicrobiano<input type="number" data-cfg="imp.maxAntimicrobiano" min="1" max="15" value="${im.maxAntimicrobiano}"></label>
        <label>Controle especial<input type="number" data-cfg="imp.maxEspecial" min="1" max="10" value="${im.maxEspecial}"></label>
      </fieldset>
      <div class="col4 amostra-fonte" id="amostra" style="font-family:${esc(fonteCSS(im.fonte))};font-size:${im.tamanho}pt">
        <b>Amoxicilina 500 mg</b> ........ 21 (vinte e uma) cápsulas — Tomar 1 cápsula de 8 em 8 horas por 7 dias. 0123456789</div>
      <label class="chk col2"><input type="checkbox" data-cfg="imp.logo" ${im.logo ? 'checked' : ''}> Logotipo no cabeçalho</label>
      <label class="chk col2"><input type="checkbox" data-cfg="imp.rodape" ${im.rodape ? 'checked' : ''}> Aviso de dados sensíveis (LGPD) no rodapé</label>
      <div class="col4 logo-prev"><img id="aj-logo" src="${esc(im.logoImg || 'img/logo-sus.webp')}" alt="Logotipo">
        <label class="btn">Trocar imagem…<input type="file" id="aj-logo-arq" accept="image/*" hidden></label>
        <button class="btn" id="aj-logo-padrao" ${im.logoImg ? '' : 'disabled'}>Voltar ao logo do SUS</button>
        <span class="dica">O logo padrão é <code>img/logo-sus.webp</code> — pode substituir o arquivo.</span></div>
    </div>
    <p class="dica">Quando há mais itens que o máximo, o restante vai para outra receita (com as suas 2 vias, no caso de antimicrobiano e controle especial). O limite do controle especial varia conforme a lista do medicamento e a orientação da vigilância sanitária local — ajuste se precisar.</p>
    <div class="barra"><button class="btn" id="aj-teste">Imprimir página de teste…</button></div></div>
    <div class="cartao"><h3>Dados separados por tipo</h3>
      <p class="dica">Cada tipo de dado tem a sua própria gravação, no navegador e nas pastas abaixo:</p>
      <table class="tab-dados"><thead><tr><th>Tipo</th><th>Registros</th><th>Arquivo</th></tr></thead><tbody>
        ${[['Pacientes', 'pacientes'], ['Unidade, profissional e impressão', 'config'], ['Receitas (histórico)', 'receitas'], ['Documentos (histórico)', 'documentos'], ['Modelos', 'modelos']]
          .map(([r, c], i) => `<tr><td>${r}</td><td>${Dados.listar(c).length}</td><td><code>${Dados.ARQUIVOS[['pacientes', 'config', 'receitas', 'documentos', 'modelos'].indexOf(c)]}.json</code></td></tr>`).join('')}
      </tbody></table></div>
    <div class="cartao"><h3>Pasta de dados</h3>
      <p class="dica">Tudo já fica salvo neste navegador, sozinho. Para ter também os dados em arquivos, escolha uma pasta: ela recebe <code>pacientes.json</code>, <code>unidade.json</code>, <code>receitas.json</code>, <code>documentos.json</code> e <code>modelos.json</code>, e a cada alteração só o arquivo daquele tipo é regravado.
      ${Dados.temPastaAPI ? '' : '<br><b>Este navegador não permite gravar em pastas.</b> Use o Google Chrome ou o Microsoft Edge para isso, ou baixe cópias de segurança abaixo.'}</p>
      ${Dados.temPastaAPI ? `<p>${Dados.pastaDadosNome ? `Pasta: <b>${esc(Dados.pastaDadosNome)}</b> — ${Dados.dadosOk ? '<span class="chip comum">gravando</span>' : '<span class="chip especial">pausado: clique em Liberar</span>'}` : 'Nenhuma pasta de dados escolhida.'}
        ${Dados.erroDados ? `<br><span class="alergia">Último erro: ${esc(Dados.erroDados)}</span>` : ''}</p>
      <div class="barra"><button class="btn primario" id="aj-dados-pasta">${Dados.pastaDadosNome ? 'Trocar pasta…' : 'Escolher pasta de dados…'}</button>
        ${Dados.pastaDadosNome && !Dados.dadosOk ? '<button class="btn" id="aj-dados-liberar">Liberar</button>' : ''}
        ${Dados.pastaDadosNome ? '<button class="btn perigo" id="aj-dados-tirar">Desligar</button>' : ''}</div>
      <p class="dica">Se a pasta já tiver esses arquivos (de outro computador, por exemplo), eles são juntados com os deste navegador: o registro mais recente vence. Use uma pasta diferente da de backup.</p>` : ''}</div>
    <div class="cartao"><h3>Backup automático</h3>
      ${Dados.temPastaAPI ? `<p class="dica">Escolha uma pasta (por exemplo, crie a pasta <b>backup</b> dentro da pasta do Prescrição Fácil ou num pendrive). Ela recebe uma subpasta por dia, <code>AAAA-MM-DD</code>, com os mesmos arquivos separados (<code>pacientes.json</code>, <code>unidade.json</code>…), atualizada a cada 10 minutos se algo mudou. As cópias com mais de 30 dias são apagadas sozinhas.
        Ao abrir a página e liberar a pasta, o <b>último backup é lido sozinho</b> e juntado com os dados do navegador: o registro mais novo vence e nada é apagado.</p>
      <p>${Dados.pastaNome ? `Pasta: <b>${esc(Dados.pastaNome)}</b> — ${Dados.pastaOk ? '<span class="chip comum">ligado</span>' : '<span class="chip especial">pausado: clique em Liberar</span>'}${Dados.ultimoBackup ? ` · último backup: ${esc(fmtDataHora(Dados.ultimoBackup))}` : ''}` : 'Nenhuma pasta escolhida.'}
        ${Dados.puxado ? `<br><span class="dica">Ao abrir: lido <code>${esc(Dados.puxado.arquivo)}</code> (${Dados.puxado.registros} registro(s) atualizado(s)).</span>` : ''}
        ${Dados.erroBackup ? `<br><span class="alergia">Último erro: ${esc(Dados.erroBackup)}</span>` : ''}</p>
      <div class="barra"><button class="btn primario" id="aj-bk-pasta">${Dados.pastaNome ? 'Trocar pasta…' : 'Escolher pasta de backup…'}</button>
        ${Dados.pastaNome && !Dados.pastaOk ? '<button class="btn" id="aj-bk-liberar">Liberar</button>' : ''}
        ${Dados.pastaOk ? '<button class="btn" id="aj-bk-agora">Fazer backup agora</button>' : ''}
        ${Dados.pastaNome ? '<button class="btn perigo" id="aj-bk-tirar">Desligar</button>' : ''}</div>`
      : '<p class="dica"><b>Este navegador não permite gravar numa pasta.</b> Use o Google Chrome ou o Microsoft Edge para o backup automático, ou baixe cópias abaixo.</p>'}</div>
    <div class="cartao"><h3>Cópia de segurança</h3>
      <div class="barra"><button class="btn" id="aj-exportar">Baixar cópia (.json)</button>
      <label class="btn">Importar cópia…<input type="file" id="aj-importar" accept=".json,application/json" hidden></label></div></div></div>`;
  m.oninput = m.onchange = e => {
    const k = e.target.dataset.cfg; if (!k) return;
    const c2 = cfg(), [g, f] = k.split('.');
    let v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (e.target.type === 'number' || f === 'viasComum') v = Number(v);
    c2[g][f] = v; salvarCfg(c2);
    if (g === 'imp') { const a = $('#amostra'); a.style.fontFamily = fonteCSS(c2.imp.fonte); a.style.fontSize = c2.imp.tamanho + 'pt'; }
  };
  $('#aj-logo-arq').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 1.5e6) return aviso('Imagem grande demais (máx. 1,5 MB).', 'erro');
    const r = new FileReader();
    r.onload = () => { const c2 = cfg(); c2.imp.logoImg = r.result; salvarCfg(c2); renderAjustes(m); };
    r.readAsDataURL(f);
  };
  $('#aj-logo-padrao').onclick = () => { const c2 = cfg(); c2.imp.logoImg = ''; salvarCfg(c2); renderAjustes(m); };
  $('#aj-teste').onclick = paginaTeste;
  const arq = (id, f) => $(id) && ($(id).onclick = async () => {
    try { await f(); renderEstado(Dados.estado); renderTopo(); renderLista(); renderAjustes(m); }
    catch (e) { if (e.name !== 'AbortError') aviso('Não foi possível usar o arquivo: ' + e.message, 'erro'); }
  });
  arq('#aj-dados-pasta', async () => { const n = await Dados.escolherPastaDados(); aviso(n ? `Pasta de dados ligada; ${n} registro(s) trazidos dela.` : 'Pasta de dados ligada.', 'ok'); });
  arq('#aj-dados-liberar', Dados.reconectar); arq('#aj-dados-tirar', Dados.desligarPastaDados);
  arq('#aj-bk-pasta', async () => { await Dados.escolherPasta(); avisoPuxado(); aviso('Backup automático ligado.', 'ok'); });
  arq('#aj-bk-liberar', async () => { await Dados.reconectar(); avisoPuxado(); });
  arq('#aj-bk-agora', async () => { await Dados.backupAgora(); aviso('Backup feito.', 'ok'); });
  arq('#aj-bk-tirar', Dados.desligarPasta);
  $('#aj-exportar').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([Dados.exportar()], { type: 'application/json' }));
    a.download = `prescricao-facil-backup-${hoje()}.json`; a.click();
  };
  $('#aj-importar').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const n = Dados.importar(await f.text()); aviso(`${n} registro(s) importado(s).`, 'ok'); renderTopo(); renderLista(); renderAjustes(m); }
    catch { aviso('Arquivo inválido.', 'erro'); }
  };
}
const fmtOpts = v => [['a4p', 'A4 paisagem — 2 vias lado a lado'], ['a5', 'A5 retrato'], ['a4', 'A4 retrato']].map(([k, r]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${r}</option>`).join('');

function paginaTeste() {
  const p = { id: 'teste', nome: 'Paciente de Exemplo da Silva', nasc: '1980-05-10', sexo: 'F', cns: '700000000000000', end: 'Rua Exemplo, 100 — Centro' };
  const itens = [
    { tipo: 'comum', nome: 'Losartana potássica 50 mg', qtd: '60 comprimidos', via: 'Oral', pos: 'Tomar 1 comprimido de 12 em 12 horas.' },
    { tipo: 'comum', nome: 'Dipirona 500 mg/mL gotas', qtd: '1 frasco', via: 'Oral', pos: 'Tomar 40 gotas se dor ou febre, até de 6 em 6 horas.' },
    { tipo: 'antimicrobiano', nome: 'Amoxicilina 500 mg', qtd: '21 cápsulas', via: 'Oral', pos: 'Tomar 1 cápsula de 8 em 8 horas por 7 dias.' },
    { tipo: 'especial', nome: 'Sertralina 50 mg', qtd: '30 comprimidos', via: 'Oral', pos: 'Tomar 1 comprimido pela manhã.' },
  ];
  abrirImpressao({ tipo: 'receita', pac: p, itens: () => itens, obs: 'Exemplo de orientação geral.', data: hoje(), teste: true });
  IMP.teste = true;
}
