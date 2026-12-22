'use strict';
/* ══════════════════════════════════════════════════════════════
   IMPRESSÃO — monta o HTML dos impressos (css/impressao.css),
   mostra a pré-visualização e manda para a impressora. Tudo na
   própria página, sem iframe: funciona abrindo o index.html direto.

   Receitas: os itens selecionados são separados por tipo:
     • controle especial → Receituário de Controle Especial, 2 vias
       (1ª retida na farmácia, 2ª do paciente), com identificação do
       emitente, endereço do paciente, quantidade por extenso e os
       quadros do comprador e do fornecedor (Port. SVS/MS 344/98);
     • antimicrobiano → receita em 2 vias com idade e sexo do
       paciente e validade de 10 dias (RDC Anvisa 471/2021);
     • comum → 1 ou 2 vias, conforme os ajustes.
   Em A4 paisagem dois painéis A5 dividem a folha, sem desperdício.
══════════════════════════════════════════════════════════════ */
const Impressao = (() => {
  const MM = 96 / 25.4;
  const PAGINAS = { a4p: [297, 210], a5: [148, 210], a4: [210, 297] };

  function logoSrc(cfg) { return cfg.imp.logo ? (cfg.imp.logoImg || 'img/logo-sus.webp') : ''; }
  function docPac(p) { return p.cns ? 'CNS ' + fmtCNS(p.cns) : p.cpf ? 'CPF ' + fmtCPF(p.cpf) : ''; }
  function cidadeUF(u) { return [u.cidade, u.uf].filter(Boolean).join(' - '); }
  function registro(pr) { return [pr.conselho && pr.reg ? `${pr.conselho} ${pr.reg}` : pr.reg, pr.uf].filter(Boolean).join('/'); }

  function cab(cfg, tagHTML = '') {
    const u = cfg.unidade, l = logoSrc(cfg);
    const inf1 = [u.cnes ? 'CNES ' + u.cnes : '', u.tel ? 'Tel. ' + u.tel : ''].filter(Boolean).join(' · ');
    const inf2 = [u.end, cidadeUF(u)].filter(Boolean).join(' — ');
    return `<header class="cab">${l ? `<img src="${esc(l)}" alt="">` : ''}
      <div class="txt"><div class="un">${esc(u.nome || 'Unidade de Saúde')}</div>
      ${inf1 ? `<div class="inf">${esc(inf1)}</div>` : ''}${inf2 ? `<div class="inf">${esc(inf2)}</div>` : ''}</div>
      ${tagHTML ? `<div class="tag">${tagHTML}</div>` : ''}</header>`;
  }
  function assinatura(cfg, data) {
    const pr = cfg.prof, reg = registro(pr), loc = cidadeUF(cfg.unidade);
    return `<div class="ass">${data ? `<div class="data">${esc(loc ? loc + ', ' : '')}${esc(fmtData(data))}</div>` : ''}
      <div class="linha"><b>${esc(pr.nome || 'Profissional prescritor')}</b>${reg ? `<br>${esc(reg)}` : ''}${pr.esp ? `<br>${esc(pr.esp)}` : ''}</div></div>`;
  }
  const rodape = cfg => cfg.imp.rodape ? '<div class="rod">Documento com dados pessoais sensíveis (LGPD — Lei 13.709/2018). Uso restrito à finalidade de saúde.</div>' : '';

  /* ── Itens agrupados por via de administração ── */
  function itensHTML(itens, especial) {
    const grupos = [];
    for (const it of itens) {
      const v = (it.via || 'Oral').trim();
      let g = grupos.find(x => x.via === v);
      if (!g) grupos.push(g = { via: v, itens: [] });
      g.itens.push(it);
    }
    let n = 0;
    return grupos.map(g => `<div class="uso">Uso ${esc(g.via.toLowerCase())}</div>` + g.itens.map(it => {
      n++;
      const q = especial ? qtdComExtenso(it.qtd) : it.qtd;
      return `<div class="it"><div class="l1"><span class="n">${n}.</span><span class="nm">${esc(it.nome)}</span>
        <span class="lead"></span>${q ? `<span class="q">${esc(q)}</span>` : ''}</div>
        ${it.pos ? `<div class="ps">${escNL(it.pos)}</div>` : ''}</div>`;
    }).join('')).join('');
  }

  function blocoPac(p, campos) {
    const det = [];
    if (campos.includes('doc') && docPac(p)) det.push(docPac(p));
    if (campos.includes('idade') && p.nasc) det.push(`Idade: ${idade(p.nasc)}`);
    if (campos.includes('sexo') && p.sexo) det.push(`Sexo: ${SEXO[p.sexo] || p.sexo}`);
    if (campos.includes('nasc') && p.nasc) det.push(`Nasc.: ${fmtData(p.nasc)}`);
    const end = campos.includes('end') ? `<div class="det">Endereço: ${esc(p.end || '________________________________________________')}</div>` : '';
    return `<div class="caixa pac"><div class="rot">Paciente</div><div class="nome">${esc(p.nome)}</div>
      ${det.length ? `<div class="det">${esc(det.join('  ·  '))}</div>` : ''}${end}</div>`;
  }

  /* ── Painéis ── */
  function painelComum(cfg, p, r, via, pag) {
    const tag = `<b>Receituário</b>${pag || ''}`;
    return `<section class="painel p-comum">${via ? `<div class="via-rot">${esc(via)}</div>` : ''}
      ${cab(cfg, tag)}${blocoPac(p, ['doc'])}
      <div class="rx"><div class="sigla">Rx</div>${itensHTML(r.itens)}${r.obs ? `<div class="obs">${esc(r.obs)}</div>` : ''}</div>
      ${assinatura(cfg, r.data)}${rodape(cfg)}</section>`;
  }
  function painelAntimicrobiano(cfg, p, r, via, pag) {
    return `<section class="painel p-antimicrobiano"><div class="via-rot">${esc(via)}</div>
      ${cab(cfg, `<b>Antimicrobiano</b>${pag || ''}`)}
      <div class="titulo-rx">Receita de antimicrobiano</div>
      ${blocoPac(p, ['doc', 'idade', 'sexo'])}
      <div class="rx"><div class="sigla">Rx</div>${itensHTML(r.itens)}${r.obs ? `<div class="obs">${esc(r.obs)}</div>` : ''}</div>
      <div class="validade">Receita válida por 10 dias a partir da data de emissão · 1ª via retida na farmácia</div>
      ${assinatura(cfg, r.data)}${rodape(cfg)}</section>`;
  }
  function painelEspecial(cfg, p, r, via) {
    const u = cfg.unidade, pr = cfg.prof;
    const endEmit = [u.end, cidadeUF(u)].filter(Boolean).join(' — ');
    return `<section class="painel p-especial"><div class="moldura"></div>
      ${cab(cfg)}
      <div class="titulo-rx">Receituário de controle especial<small>Portaria SVS/MS nº 344/1998</small></div>
      <div class="emit">
        <div class="caixa" style="margin-top:0"><div class="rot">Identificação do emitente</div>
          <div class="nome">${esc(pr.nome || '_______________________________')}</div>
          <div class="det">${esc(registro(pr) || 'CRM ______ UF ___')}${pr.esp ? ' · ' + esc(pr.esp) : ''}</div>
          <div class="det">${esc(u.nome || '')}${endEmit ? ' — ' + esc(endEmit) : ''}${u.tel ? ' · Tel. ' + esc(u.tel) : ''}</div></div>
        <div class="via-box">${via.replace(' — ', '<br>')}</div>
      </div>
      ${blocoPac(p, ['end'])}
      <div class="rx"><div class="sigla">Rx</div>${itensHTML(r.itens, true)}</div>
      ${assinatura(cfg, r.data)}
      <div class="duo" style="margin-top:2mm">
        <div class="caixa linhas"><div class="rot">Identificação do comprador</div>
          <div class="l"><span>Nome:</span></div>
          <div class="l"><span>Ident.:</span><span class="c">Órg. emissor:</span></div>
          <div class="l"><span>End.:</span></div>
          <div class="l"><span>Cidade:</span><span class="c">UF:</span></div>
          <div class="l"><span>Telefone:</span></div></div>
        <div class="caixa linhas"><div class="rot">Identificação do fornecedor</div>
          <div class="l"><span></span></div><div class="l"><span></span></div><div class="l"><span></span></div>
          <div class="l"><span>Assinatura do farmacêutico</span></div>
          <div class="l"><span>Data: ____/____/______</span></div></div>
      </div></section>`;
  }

  /* Separa os itens e devolve a lista de painéis, na ordem de impressão. */
  function paineisReceita(cfg, p, r) {
    const fatiar = (arr, n) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; };
    const imp = cfg.imp, out = [];
    const esp = r.itens.filter(i => i.tipo === 'especial');
    const atb = r.itens.filter(i => i.tipo === 'antimicrobiano');
    const com = r.itens.filter(i => !i.tipo || i.tipo === 'comum');
    const maxC = Math.max(1, Number(imp.maxComum) || 6), maxE = Math.max(1, Number(imp.maxEspecial) || 3);
    const maxA = Math.max(1, Number(imp.maxAntimicrobiano) || maxC);
    const obsEm = com.length ? 'comum' : atb.length ? 'antimicrobiano' : '';
    fatiar(esp, maxE).forEach(f => {
      const rr = { ...r, itens: f };
      // 1ª via (farmácia) à esquerda, 2ª via (paciente) à direita.
      out.push(painelEspecial(cfg, p, rr, '1ª via — Farmácia'), painelEspecial(cfg, p, rr, '2ª via — Paciente'));
    });
    const fa = fatiar(atb, maxA);
    fa.forEach((f, i) => {
      const rr = { ...r, itens: f, obs: obsEm === 'antimicrobiano' && i === fa.length - 1 ? r.obs : '' };
      const pag = fa.length > 1 ? `${i + 1} de ${fa.length}` : '';
      // 1ª via (retenção da farmácia) à esquerda, 2ª via (paciente) à direita.
      out.push(painelAntimicrobiano(cfg, p, rr, '1ª via — Retenção da farmácia', pag), painelAntimicrobiano(cfg, p, rr, '2ª via — Paciente', pag));
    });
    const fc = fatiar(com, maxC);
    // 1ª via (farmácia ou unidade, para retenção) à esquerda, 2ª via (paciente) à direita.
    const vias = Number(imp.viasComum) === 1 ? [''] : ['1ª via — Farmácia / unidade (retenção)', '2ª via — Paciente'];
    fc.forEach((f, i) => {
      const rr = { ...r, itens: f, obs: obsEm === 'comum' && i === fc.length - 1 ? r.obs : '' };
      const pag = fc.length > 1 ? `Folha ${i + 1} de ${fc.length}` : '';
      vias.forEach(v => out.push(painelComum(cfg, p, rr, v, pag)));
    });
    return out;
  }

  function documentoHTML(cfg, p, d) {
    const sub = s => String(s || '')
      .replaceAll('{paciente}', p.nome || '').replaceAll('{documento}', docPac(p) || '__________')
      .replaceAll('{data}', fmtData(d.data)).replaceAll('{data_extenso}', dataExtenso(d.data))
      .replaceAll('{idade}', idade(p.nasc) || '___ anos').replaceAll('{nascimento}', fmtData(p.nasc));
    let corpo;
    if (d.docTipo === 'exames') {
      const linhas = sub(d.corpo).split('\n');
      const i = linhas.findIndex(l => !l.trim());
      const ex = (i < 0 ? linhas : linhas.slice(0, i)).filter(l => l.trim());
      const resto = i < 0 ? '' : linhas.slice(i + 1).join('\n').trim();
      corpo = `<ul class="exames">${ex.map(l => `<li>${esc(l.trim())}</li>`).join('')}</ul>${resto ? `<div class="texto">${esc(resto)}</div>` : ''}`;
    } else corpo = `<div class="texto">${esc(sub(d.corpo))}</div>`;
    const campos = { atestado: ['doc'], comparecimento: ['doc'], exames: ['doc', 'nasc', 'sexo'], encaminhamento: ['doc', 'nasc', 'sexo'], relatorio: ['doc', 'nasc', 'sexo'] }[d.docTipo] || ['doc'];
    const cid = d.cid && (d.docTipo !== 'atestado' || d.cidAut)
      ? `<div class="cid">CID-10: ${esc(d.cid)}</div>${d.docTipo === 'atestado' ? '<div class="cid-aut">CID informado com autorização expressa do(a) paciente (Res. CFM 1.658/2002).</div>' : ''}` : '';
    const contra = d.docTipo === 'encaminhamento' ? `<div class="contra"><div class="t">Contrarreferência</div>${'<div class="l"></div>'.repeat(5)}
      <div class="r"><span>Profissional / registro: ______________________________</span><span>Data: ___/___/______</span></div></div>` : '';
    const loc = cidadeUF(cfg.unidade);
    return `<div class="folha">${cab(cfg)}<h1 class="titulo-doc">${esc(d.titulo || TIPOS_DOC[d.docTipo] || 'Documento')}</h1>
      ${blocoPac(p, campos)}${corpo}${cid}
      <div class="local">${esc(loc ? loc + ', ' : '')}${esc(dataExtenso(d.data))}.</div>
      <div class="fim">${assinatura(cfg, '')}${contra}${rodape(cfg)}</div></div>`;
  }

  /* Monta o impresso. o = { tipo: 'receita'|'doc', cfg, pac, r|d, formato, fonte, tamanho }
     Devolve { html, pagina } — pagina é o @page desta impressão. */
  function montar(o) {
    const cfg = o.cfg, m = Number(cfg.imp.margem) || 10;
    const [w, h] = PAGINAS[o.formato] || PAGINAS.a4;
    let corpo, classe;
    if (o.tipo === 'receita') {
      const ps = paineisReceita(cfg, o.pac, o.r);
      const porFolha = o.formato === 'a4p' ? 2 : 1;
      corpo = '';
      for (let i = 0; i < ps.length; i += porFolha) {
        const grupo = ps.slice(i, i + porFolha);
        while (grupo.length < porFolha) grupo.push('<section class="painel branco"></section>');
        corpo += `<div class="folha">${grupo.join('')}</div>`;
      }
      classe = 'mp-rx';
    } else { corpo = documentoHTML(cfg, o.pac, o.d); classe = 'mp-doc'; }
    const estilo = `--fonte:${fonteCSS(o.fonte)};--fs:${Number(o.tamanho) || 10.5}pt;--m:${m}mm`;
    return {
      html: `<div class="mp ${classe} f-${o.formato}" style="${esc(estilo)}">${corpo}</div>`,
      pagina: `@page{size:${w}mm ${h}mm;margin:${o.tipo === 'receita' ? '0' : m + 'mm'}}`,
      largura: w,
    };
  }
  function contarFolhas(o) {
    if (o.tipo !== 'receita') return 1;
    const n = paineisReceita(o.cfg, o.pac, o.r).length;
    return o.formato === 'a4p' ? Math.ceil(n / 2) : n;
  }
  async function esperarRecursos(el) {
    await Promise.all(Array.from(el.querySelectorAll('img')).map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    try { await document.fonts.ready; } catch {}
  }

  /* Pré-visualização: o mesmo HTML, reduzido para caber na caixa. */
  function previa(caixa, o) {
    const { html, largura } = montar(o);
    caixa.innerHTML = `<div class="previa-medida"><div class="previa-escala">${html}</div></div>`;
    const med = caixa.firstChild, esc_ = med.firstChild;
    const ajustar = () => {
      const larg = largura * MM;
      const k = Math.min(1, (caixa.clientWidth - 28) / larg);
      esc_.style.width = larg + 'px';
      esc_.style.transform = `scale(${k})`;
      med.style.height = esc_.scrollHeight * k + 'px';
      med.style.width = larg * k + 'px';
    };
    ajustar();
    esperarRecursos(esc_).then(ajustar);
  }

  async function imprimir(o) {
    const { html, pagina } = montar(o);
    const area = $('#area-impressao');
    area.innerHTML = html;
    $('#estilo-pagina').textContent = pagina;
    await esperarRecursos(area);
    await new Promise(r => setTimeout(r, 60));
    window.print();
    // window.print() só volta depois que a janela de impressão fecha.
    setTimeout(() => { area.innerHTML = ''; }, 500);
  }

  return { montar, previa, imprimir, contarFolhas, paineisReceita };
})();
