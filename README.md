# Conferência de Aplicações Financeiras

Cruza o **relatório do TOTVS** (CSV/Excel) com os **extratos do Banestes** (PDF) operação por operação e calcula o ajuste exato, em R$, a lançar no TOTVS. Tudo roda no navegador — nenhum arquivo sai do computador.

## Rodar
```bash
npm install
npm run dev            # desenvolvimento
npm test               # 27 testes (motor de leitura e conciliação)
npm run build          # dist/        -> Vercel / GitHub Pages
npm run build:single   # dist-single/index.html -> arquivo único, abre por duplo clique (offline)
```

## Regras de negócio (herdadas do protótipo, agora configuráveis)
- **Extrato do banco é a fonte da verdade.** Ajuste no TOTVS = saldo do extrato − saldo do TOTVS (tolerância padrão R$ 0,01).
- Operação **só no extrato** → incluir no TOTVS (ajuste = saldo do extrato).
- Operação **só no TOTVS** → conta em *Contas desconsideradas* (padrão `BANES-TEMP`, `BANES-PF`, `BANESAMALF`): sem ajuste; demais: **BTG** (sem PDF para conferir). Conta contendo `BANES` fora da lista ganha alerta "verificar".
- Operação repetida no TOTVS: aviso + regra configurável (somar / última / primeira). Padrão: somar.

## Estrutura
```
src/services/parseTotvs.ts   leitura do TOTVS (CSV/XLSX, encoding, cabeçalho dinâmico, duplicatas)
src/services/parseBank.ts    leitura dos extratos (rótulo OPERAÇÃO ou data+nº, SALDO BRUTO ATUAL)
src/services/pdfText.ts      pdf.js (build legacy, worker embutido) -> texto por página
src/services/reconcile.ts    conciliação
src/services/exporters.ts    Excel / PDF / CSV / lista de ajustes
src/services/storage.ts      IndexedDB: configurações, histórico, checklist
src/state/useConference.ts   estado da tela
fixtures/                    arquivos FICTÍCIOS para teste (make_fixtures.py gera tudo)
```

## Ícone
Opção B ("Cruzamento"): `public/icons/` tem SVG, PNG (16–512 px) e `icon.ico` para atalho do Windows. O favicon está embutido no `index.html` (vale também para o HTML único).

## Observações
- Os testes usam dados sintéticos. **Valide com um fechamento real** antes de confiar no resultado: se algum PDF não for lido, ajuste em Configurações → *Leitura dos extratos*.
- PDFs digitalizados (imagem) não têm texto e não são lidos (sem OCR).
- `xlsx@0.18.5` (npm) tem avisos de segurança conhecidos para planilhas maliciosas; aqui só se leem arquivos próprios, mas considere migrar para a build oficial da SheetJS quando o ambiente permitir.
- O app não usa IA. Revisão humana antes de lançar no TOTVS.
