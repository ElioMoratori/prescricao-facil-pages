# Prescrição Fácil

Receitas, atestados e documentos para a Atenção Primária. É **só HTML, CSS e JS**: não tem servidor nem instalação e funciona sem internet.

## Como usar

Clique duas vezes em **`index.html`**. Prefira o **Google Chrome** ou o **Microsoft Edge**.

A pasta inteira pode ir para um pendrive ou para outro computador. Leve `index.html` junto com as pastas `css/`, `js/`, `img/` e `fontes/`.

## Onde ficam os dados (salvos sozinhos)

1. **No navegador (IndexedDB):** sempre. Tudo é salvo cerca de 0,3 s depois de cada alteração: pacientes, receitas em andamento, histórico, modelos e ajustes. Se houver outras abas abertas, elas se atualizam na hora.
2. **Num arquivo `.json` seu (Chrome/Edge):** em *Ajustes → Arquivo de dados → Criar arquivo de dados…*, escolha onde gravar, por exemplo num pendrive ou numa pasta de backup. A partir daí, o arquivo é regravado a cada alteração.
   - Por segurança, o navegador pede permissão de novo sempre que a página é aberta. É só clicar no aviso amarelo do topo, **"Clique para religar o arquivo"**.
   - *Abrir arquivo existente…* junta o conteúdo do arquivo com o do navegador (o registro mais recente vence). Serve para levar os dados a outro computador.
3. **Backup automático numa pasta (Chrome/Edge):** em *Ajustes → Backup automático → Escolher pasta de backup…*, escolha uma pasta, por exemplo uma pasta `backup` dentro da pasta do programa ou num pendrive.
   - A pasta recebe uma cópia por dia, `prescricao-facil-AAAA-MM-DD.json`, atualizada a cada 10 minutos quando algo muda.
   - As cópias com mais de 30 dias são apagadas sozinhas. Os outros arquivos da pasta não são tocados.
   - **Ao abrir a página e liberar a pasta, o último backup é lido sozinho** e juntado com o que está no navegador: o registro mais novo vence e nada é apagado. Assim, se o navegador perder os dados ou se a pasta vier de outro computador, tudo volta.
   - Como no arquivo de dados, o navegador pede autorização a cada abertura: é um clique no aviso do topo, **"Clique para liberar o backup"**.
4. **Cópia manual:** em *Ajustes → Cópia de segurança* há os botões para baixar e importar uma cópia `.json`. Funciona em qualquer navegador.

> Atenção: se você limpar os dados de navegação, o que está no navegador se perde. Por isso vale ligar o arquivo `.json` ou baixar cópias com frequência. Os arquivos `.json` têm dados de pacientes: guarde-os com cuidado (LGPD).

## Receita

- Cada item tem um tipo: **comum**, **controle especial** (Portaria SVS/MS 344/98, listas C1, C5 e adendos) ou **antimicrobiano** (RDC 471/2021).
- A **caixa de seleção** de cada item escolhe o que vai na próxima impressão. A janela de impressão mostra a pré-visualização. Os itens impressos podem ser desmarcados sozinhos, e assim os outros ficam prontos para a próxima folha.
- **Controle especial:** sempre em 2 vias, com identificação do emitente, endereço do paciente, quantidade por extenso e os quadros do comprador e do fornecedor. O limite de itens por receita pode ser ajustado.
- **Antimicrobiano:** 2 vias, com idade e sexo do paciente e o aviso de validade de 10 dias.
- As listas A e B (notificação de receita) usam talão oficial. Este sistema **não** as imprime.

## Formatos de impressão (`css/impressao.css`)

| Formato | Uso |
|---|---|
| A4 paisagem, 2 vias lado a lado | padrão da receita: **via do paciente à esquerda** e via da farmácia ou da unidade à direita, com linha de corte |
| A5 retrato | uma via por folha |
| A4 retrato | uma via por folha; padrão dos documentos |

A fonte, o tamanho e a margem ficam em *Ajustes* e também na janela de impressão. A última escolha vira o padrão. Na janela de impressão do navegador, deixe **Margens: Padrão** e **Escala: 100%**.

## Logo do SUS

O logo padrão fica em `img/logo-sus.webp`. Para trocar, substitua o arquivo ou envie outra imagem em *Ajustes → Impressão*.

## Atalhos

`Ctrl+P` na ficha do paciente abre a impressão da aba atual. `Enter` na busca abre o primeiro paciente encontrado ou, se não houver nenhum, um cadastro novo.
