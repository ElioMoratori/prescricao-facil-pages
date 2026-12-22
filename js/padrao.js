'use strict';
/* Valores de partida: configuração, listas e modelos iniciais.
   Os modelos só são criados no primeiro uso; depois são seus. */
const FONTES = [
  { id: 'Ubuntu Sans', css: "'Ubuntu Sans', sans-serif" },
  { id: 'Open Sans', css: "'Open Sans', sans-serif" },
  { id: 'Lato', css: "'Lato', sans-serif" },
  { id: 'Noto Sans', css: "'Noto Sans', sans-serif" },
  { id: 'Liberation Sans (Arial)', css: "'Liberation Sans', Arial, Helvetica, sans-serif" },
  { id: 'Liberation Serif (Times)', css: "'Liberation Serif', 'Times New Roman', Times, serif" },
  { id: 'DejaVu Sans', css: "'DejaVu Sans', Verdana, sans-serif" },
  { id: 'DejaVu Serif', css: "'DejaVu Serif', Georgia, serif" },
  { id: 'Sistema', css: "system-ui, sans-serif" },
];
const fonteCSS = id => (FONTES.find(f => f.id === id) || FONTES[0]).css;

const TIPOS_ITEM = {
  comum: { rot: 'Comum', curto: 'Comum' },
  especial: { rot: 'Controle especial (Port. 344/98)', curto: 'C. especial' },
  antimicrobiano: { rot: 'Antimicrobiano (RDC 471/2021)', curto: 'Antimicrob.' },
};
const VIAS = ['Oral', 'Sublingual', 'Tópica', 'Oftálmica', 'Otológica', 'Nasal', 'Inalatória', 'Retal', 'Vaginal', 'Intramuscular', 'Intravenosa', 'Subcutânea', 'Transdérmica'];

const TIPOS_DOC = {
  atestado: 'Atestado médico',
  comparecimento: 'Declaração de comparecimento',
  encaminhamento: 'Encaminhamento',
  exames: 'Solicitação de exames',
  relatorio: 'Relatório / laudo',
  livre: 'Documento livre',
};

const CONFIG_PADRAO = {
  id: 'cfg',
  unidade: { nome: 'Unidade Básica de Saúde', cnes: '', end: '', cidade: '', uf: '', tel: '' },
  prof: { nome: '', conselho: 'CRM', reg: '', uf: '', esp: '' },
  imp: {
    fonte: 'Ubuntu Sans', tamanho: 10.5, margem: 10,
    formatoRx: 'a4p', formatoDoc: 'a4',
    viasComum: 2, maxComum: 6, maxAntimicrobiano: 6, maxEspecial: 3,
    logo: true, logoImg: '', rodape: true,
  },
};

const MODELOS_INICIAIS = [
  { tipo: 'receita', nome: 'Hipertensão — exemplo', itens: [
    { tipo: 'comum', nome: 'Losartana potássica 50 mg', qtd: '60 comprimidos', via: 'Oral', pos: 'Tomar 1 comprimido de 12 em 12 horas.' },
    { tipo: 'comum', nome: 'Hidroclorotiazida 25 mg', qtd: '30 comprimidos', via: 'Oral', pos: 'Tomar 1 comprimido pela manhã.' },
  ] },
  { tipo: 'receita', nome: 'Dor / febre — exemplo', itens: [
    { tipo: 'comum', nome: 'Dipirona 500 mg', qtd: '20 comprimidos', via: 'Oral', pos: 'Tomar 1 comprimido de 6 em 6 horas se dor ou febre.' },
  ] },
  { tipo: 'documento', nome: 'Atestado — dias de afastamento', docTipo: 'atestado', titulo: 'ATESTADO MÉDICO',
    corpo: 'Atesto, para os devidos fins, que {paciente}, portador(a) do documento {documento}, foi atendido(a) nesta unidade em {data} e necessita de ___ dia(s) de afastamento de suas atividades a partir desta data.' },
  { tipo: 'documento', nome: 'Declaração de comparecimento', docTipo: 'comparecimento', titulo: 'DECLARAÇÃO DE COMPARECIMENTO',
    corpo: 'Declaro, para os devidos fins, que {paciente}, portador(a) do documento {documento}, esteve nesta unidade de saúde em {data}, das ___:___ às ___:___, para atendimento.' },
  { tipo: 'documento', nome: 'Encaminhamento', docTipo: 'encaminhamento', titulo: 'ENCAMINHAMENTO',
    corpo: 'Ao serviço de ____________________.\n\nEncaminho {paciente}, {idade}, para avaliação e conduta.\n\nMotivo: \n\nHistória clínica resumida: \n\nExames realizados: \n\nAgradeço a contrarreferência.' },
  { tipo: 'documento', nome: 'Exames de rotina', docTipo: 'exames', titulo: 'SOLICITAÇÃO DE EXAMES',
    corpo: 'Hemograma completo\nGlicemia de jejum\nHemoglobina glicada\nColesterol total e frações\nTriglicerídeos\nCreatinina\nUreia\nTSH\nUrina tipo I\n\nIndicação clínica: ' },
];
