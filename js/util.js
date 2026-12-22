'use strict';
/* Utilitários: escape, datas, idade, número por extenso. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escNL = v => esc(v).replace(/\n/g, '<br>');

const hoje = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fmtData = iso => { if (!iso) return ''; const [a, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${a}`; };
const fmtDataHora = iso => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dataExtenso = iso => { if (!iso) return ''; const [a, m, d] = iso.slice(0, 10).split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };

function idade(nasc, ref) {
  if (!nasc) return '';
  const n = new Date(nasc + 'T12:00'), r = ref ? new Date(ref + 'T12:00') : new Date();
  let anos = r.getFullYear() - n.getFullYear(), meses = r.getMonth() - n.getMonth();
  if (r.getDate() < n.getDate()) meses--;
  if (meses < 0) { anos--; meses += 12; }
  if (anos < 0) return '';
  if (anos < 2) { const tm = anos * 12 + meses; return tm < 1 ? 'menos de 1 mês' : `${tm} ${tm === 1 ? 'mês' : 'meses'}`; }
  return `${anos} anos`;
}
const fmtCPF = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : (v || ''); };
const fmtCNS = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 15 ? d.replace(/(\d{3})(\d{4})(\d{4})(\d{4})/, '$1 $2 $3 $4') : (v || ''); };
const SEXO = { F: 'Feminino', M: 'Masculino', I: 'Intersexo' };
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/* Número inteiro por extenso (0 a 999 999) — a quantidade de medicamento
   controlado deve vir em algarismos e por extenso. */
function extenso(n, fem = false) {
  n = Math.floor(Number(n));
  if (!Number.isFinite(n) || n < 0 || n > 999999) return '';
  if (n === 0) return 'zero';
  const U = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  const C = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  const ate999 = x => {
    if (x === 100) return 'cem';
    const c = Math.floor(x / 100), r = x % 100, p = [];
    if (c) p.push(C[c]);
    if (r) p.push(r < 20 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? ' e ' + U[r % 10] : ''));
    return p.join(' e ');
  };
  const f = t => fem ? t.replace(/\bum\b/g, 'uma').replace(/\bdois\b/g, 'duas').replace(/entos\b/g, 'entas') : t;
  const mil = Math.floor(n / 1000), resto = n % 1000;
  const partes = [];
  if (mil) partes.push(mil === 1 ? 'mil' : f(ate999(mil)) + ' mil');
  if (resto) partes.push(f(ate999(resto)));
  return partes.join(resto && (resto < 100 || resto % 100 === 0) ? ' e ' : ' ');
}
/* "30 comprimidos" → "30 (trinta) comprimidos". Deixa como está se já tiver parênteses. */
function qtdComExtenso(q) {
  const s = String(q || '').trim();
  if (!s || /\(/.test(s)) return s;
  const m = s.match(/^(\d+)\s*(.*)$/);
  if (!m) return s;
  // Feminino quando a unidade termina em "a/as" (cápsulas, ampolas, gotas, caixas).
  const unidade = (m[2].split(/\s+/)[0] || '').toLowerCase();
  const ext = extenso(m[1], /as?$/.test(unidade));
  return ext ? `${m[1]} (${ext})${m[2] ? ' ' + m[2] : ''}` : s;
}

function debounce(f, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; }
function aviso(msg, tipo = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + tipo; el.textContent = msg;
  $('#toasts').append(el);
  setTimeout(() => el.classList.add('sai'), 2600); setTimeout(() => el.remove(), 3000);
}
