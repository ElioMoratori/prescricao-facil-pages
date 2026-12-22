# Prescrição Fácil

Receitas, atestados e documentos para a Atenção Primária. É **só HTML, CSS e JS**: não tem servidor nem instalação e funciona sem internet.

## Como usar

Clique duas vezes em **`index.html`**. Prefira o **Google Chrome** ou o **Microsoft Edge**.

A pasta inteira pode ir para um pendrive ou para outro computador. Leve `index.html` junto com as pastas `css/`, `js/`, `img/` e `fontes/`.

## Versão para o GitHub Pages (este repositório)

Este é um *fork* do repositório `prescricao-facil`, preparado para ser publicado no **GitHub Pages**. O original continua ligado como `upstream`.

- **Funciona sem internet:** depois da primeira visita, o `sw.js` guarda o programa no navegador e a página abre mesmo offline. Quando há internet, a versão nova é baixada por trás, e a página mostra o aviso **"Nova versão disponível — Atualizar agora"**.
- **Instala como aplicativo:** no Chrome/Edge, use o ícone de instalar na barra de endereço (o `manifest.webmanifest` define nome, ícones e cor).
- **Os dados nunca vão para o GitHub:** o site entrega só o programa. Pacientes, receitas e o resto ficam no navegador de quem usa e nas pastas que essa pessoa escolher. A página não pode fazer nenhuma conexão (`connect-src 'none'`).
- **Endereço compartilhado:** tudo o que for publicado em `eliomoratori.github.io` divide o mesmo armazenamento do navegador. Não publique nesse endereço outros sites com scripts de terceiros.
- **Dados de um e de outro:** os dados usados pelo endereço do Pages ficam separados dos usados abrindo o `index.html` do disco. Para levar de um para o outro, use a pasta de dados, o backup ou a cópia manual.

### Como publicar

1. No GitHub: *Settings → Pages → Build and deployment → Source: Deploy from a branch*, branch **`main`**, pasta **`/ (root)`**.
2. O endereço fica `https://eliomoratori.github.io/prescricao-facil-pages/`.
3. No plano gratuito do GitHub, o Pages só funciona com o repositório **público**. Isso expõe só o código.

### Ao publicar uma mudança

Se mudar qualquer arquivo do programa, troque também `VERSAO` em `sw.js` (por exemplo `prescricao-facil-v2`). Isso garante que todos recebam a versão nova inteira. Se criar um arquivo novo, inclua-o na lista `ARQUIVOS` do `sw.js`.

### Trazer as novidades do original

```bash
git pull upstream main
```

O envio para o `upstream` está bloqueado de propósito: este fork nunca altera o repositório original.

## Onde ficam os dados (salvos sozinhos)

Cada tipo de dado tem a sua própria persistência:

| Tipo | Arquivo |
|---|---|
| Pacientes (cadastro e receita/documento em andamento) | `pacientes.json` |
| Unidade, profissional e ajustes de impressão | `unidade.json` |
| Receitas impressas (histórico) | `receitas.json` |
| Documentos impressos (histórico) | `documentos.json` |
| Modelos de receita e de documento | `modelos.json` |

Os dados ficam em até três lugares:

1. **No navegador (IndexedDB):** sempre. Cada tipo tem o seu depósito, e só os registros alterados são gravados, cerca de 0,3 s depois da mudança. Se houver outras abas abertas, elas se atualizam na hora. Os dados da versão anterior, que ficavam todos juntos, são separados sozinhos na primeira abertura.
2. **Numa pasta de dados (Chrome/Edge):** em *Ajustes → Pasta de dados*, escolha uma pasta. Ela recebe os cinco arquivos acima, e a cada alteração só o arquivo daquele tipo é regravado. Se a pasta já tiver esses arquivos (vindos de outro computador, por exemplo), eles são juntados com os do navegador, e o registro mais novo vence.
3. **Numa pasta de backup automático (Chrome/Edge):** em *Ajustes → Backup automático*, escolha outra pasta, por exemplo `backup` dentro da pasta do programa ou num pendrive.
   - A pasta recebe uma **subpasta por dia**, `AAAA-MM-DD/`, com os mesmos cinco arquivos. Ela é atualizada a cada 10 minutos quando algo muda.
   - As subpastas com mais de 30 dias são apagadas sozinhas. Os outros arquivos da pasta não são tocados.
   - **Ao abrir a página e liberar a pasta, o último backup é lido sozinho** e juntado com o navegador: o registro mais novo vence e nada é apagado. Os backups antigos de arquivo único (`prescricao-facil-AAAA-MM-DD.json`) também são lidos.

Por segurança, o navegador pede autorização às pastas a cada abertura. É um clique no aviso do topo, **"Clique para liberar as pastas"**.

4. **Cópia manual:** em *Ajustes → Cópia de segurança*, você baixa um `.json` com tudo. A importação aceita esse arquivo e também os arquivos separados (`pacientes.json`, `unidade.json`…). Funciona em qualquer navegador.

> Atenção: se você limpar os dados de navegação, o que está no navegador se perde. Por isso vale ligar a pasta de dados ou o backup. Os arquivos `.json` têm dados de pacientes: guarde-os com cuidado (LGPD). Nenhum deles vai para o git (`.gitignore`).

## Receita

- Cada item tem um tipo: **comum**, **controle especial** (Portaria SVS/MS 344/98, listas C1, C5 e adendos) ou **antimicrobiano** (RDC 471/2021).
- A **caixa de seleção** de cada item escolhe o que vai na próxima impressão. A janela de impressão mostra a pré-visualização. Os itens impressos podem ser desmarcados sozinhos, e assim os outros ficam prontos para a próxima folha.
- **Controle especial:** sempre em 2 vias, com identificação do emitente, endereço do paciente, quantidade por extenso e os quadros do comprador e do fornecedor. O limite de itens por receita pode ser ajustado.
- **Antimicrobiano:** 2 vias, com idade e sexo do paciente e o aviso de validade de 10 dias. O número máximo de itens por receita de antimicrobiano tem ajuste próprio, separado do da receita comum.
- As listas A e B (notificação de receita) usam talão oficial. Este sistema **não** as imprime.

## Formatos de impressão (`css/impressao.css`)

| Formato | Uso |
|---|---|
| A4 paisagem, 2 vias lado a lado | padrão da receita, com linha de corte. Em todas as receitas de 2 vias, **1ª via à esquerda** (farmácia; na receita comum, farmácia ou unidade, para retenção) e **2ª via (paciente) à direita** |
| A5 retrato | uma via por folha |
| A4 retrato | uma via por folha; padrão dos documentos |

A fonte, o tamanho e a margem ficam em *Ajustes* e também na janela de impressão. A última escolha vira o padrão. O **tamanho** muda só os itens prescritos, as orientações e o texto dos documentos. Cabeçalho, dados do paciente, assinatura e quadros têm tamanho fixo. Na janela de impressão do navegador, deixe **Margens: Padrão** e **Escala: 100%**.

## Logo do SUS

O logo padrão fica em `img/logo-sus.webp`. Para trocar, substitua o arquivo ou envie outra imagem em *Ajustes → Impressão*.

## Atalhos

`Ctrl+P` na ficha do paciente abre a impressão da aba atual. `Enter` na busca abre o primeiro paciente encontrado ou, se não houver nenhum, um cadastro novo.
