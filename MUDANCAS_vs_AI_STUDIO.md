# O que mudou em relação ao protótipo do AI Studio

## Problemas encontrados no original (corrigidos)
1. **CSV do TOTVS em ISO-8859-1** era lido como UTF-8: "Operação" virava lixo e o cabeçalho não era reconhecido. Agora detecta UTF-8 / Windows-1252 / UTF-16.
2. **Valor sem separador de milhar** no PDF (`1250546,61`) era lido como `546,61` (regex `\d{1,3}(\.\d{3})*`). Corrigido.
3. **"data + número" misturado com "OPERAÇÃO n"**: qualquer número depois de uma data virava operação e podia "roubar" o saldo de outra. Agora o modo é automático por arquivo (rótulo primeiro; data+número só se não houver rótulo) e configurável.
4. **Operação repetida no TOTVS** era sobrescrita em silêncio (`Map.set`); repetida em dois PDFs gerava linhas duplicadas (chave React repetida). Agora há aviso, regra configurável e mescla de PDFs com detecção de conflito.
5. Leitura do PDF pela ordem interna do arquivo; agora por posição (linhas reconstruídas). Acentos decompostos (NFD) passam a funcionar.
6. Só a 1ª aba do Excel era lida; agora usa a primeira aba que tiver o cabeçalho.
7. Chave de operação sem normalização (zeros à esquerda, sufixo `.0`). Normalizada.
8. Código morto: `ignoreBtgWithoutPdf` (nunca usado), status `missing_bank` (nunca gerado), Express + better-sqlite3 + Gemini + multer + pdf-parse (nada usava). Removidos — o app agora é 100% estático (Vercel/GitHub Pages/duplo clique).
9. **Apresentação PPTX** trazia números inventados ("+90% de redução de tempo", "100% de rastreabilidade", "Zero incompatibilidade") e coordenadas maiores que o slide 16:9. Reescrita sem métricas inventadas (o ganho real deve ser medido e preenchido por você) e com layout correto.

## Novidades
Arrastar e soltar em qualquer lugar da tela (PDF → banco, planilha → TOTVS) com conferência automática · painel de avisos de leitura · checklist de ajustes lançados (salvo) · histórico de conferências (IndexedDB) · resumo por conta · busca/ordenação/filtros · copiar nº da operação e valor do ajuste · exportar Excel (5 abas), PDF e CSV · configurações (contas desconsideradas, tolerância, duplicatas, modo de leitura) · dados de exemplo · build em arquivo único · 27 testes.
