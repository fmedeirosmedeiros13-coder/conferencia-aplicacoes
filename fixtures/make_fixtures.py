"""Gera arquivos SINTÉTICOS (dados fictícios) para testar o app. Nada aqui é dado real da Rede Gazeta."""
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
import openpyxl

TOTVS_ROWS = [
    # Estab, Operação, C/C Padrão, Tipo, Sdo Operação
    (1, 19716412, "BANES-01", "CDB", "25.054,61"),
    (1, 19716413, "BANES-01", "CDB", "10.000,00"),
    (1, 19716414, "BANES-02", "Fundo", "1.250.546,61"),
    (3, 19716415, "BANES-02", "CDB", "5.000,00"),
    (3, 19716416, "BANES-TEMP", "CDB", "7.777,77"),
    (3, 19716417, "BANESAMALF", "CDB", "3.000,00"),
    (1, 20000001, "BTG-ITAU", "Fundo", "90.000,00"),
    (1, 19716418, "BANES-03", "CDB", "1.000,00"),
    (1, 19716419, "BANES-01", "CDB", "2.000,00"),
    (1, 19716419, "BANES-01", "CDB", "500,00"),
]

def write_csv(path, encoding):
    lines = [
        "Rede Gazeta;;;;",
        "Relatório de Aplicações Financeiras;;;;",
        "Emitido em 30/11/2026;;;;",
        ";;;;",
        "Estab;Operação;C/C Padrão;Tipo;Sdo Operação",
    ]
    for r in TOTVS_ROWS:
        lines.append(";".join(str(c) for c in r))
    lines.append("Total;;;;1.393.879,38")
    with open(path, "w", encoding=encoding, newline="") as f:
        f.write("\r\n".join(lines) + "\r\n")

write_csv("fixtures/totvs_aplicacoes.csv", "cp1252")      # como o TOTVS exporta (ISO-8859-1)
write_csv("fixtures/totvs_aplicacoes_utf8.csv", "utf-8-sig")

wb = openpyxl.Workbook()
ws0 = wb.active
ws0.title = "Capa"
ws0["A1"] = "Relatório TOTVS"
ws = wb.create_sheet("Aplicações")
ws.append(["Rede Gazeta"]); ws.append(["Relatório de Aplicações Financeiras"]); ws.append([])
ws.append(["Estab", "Operação", "C/C Padrão", "Tipo", "Sdo Operação"])
for e, op, cc, tp, v in TOTVS_ROWS:
    ws.append([e, op, cc, tp, float(v.replace(".", "").replace(",", "."))])
ws.append(["Total", None, None, None, 1393879.38])
wb.save("fixtures/totvs_aplicacoes.xlsx")

# ---------- PDFs ----------
def pdf_label_style(path):
    c = canvas.Canvas(path, pagesize=A4)
    W, H = A4
    def header(page):
        c.setFont("Helvetica-Bold", 12); c.drawString(40, H - 40, "BANESTES - EXTRATO DE APLICAÇÕES FINANCEIRAS")
        c.setFont("Helvetica", 9); c.drawString(40, H - 55, f"Página {page} - Agência 0123 Conta 31679574 (dados fictícios)")
    def block(y, op, prod, ant, atual, extra=None):
        c.setFont("Helvetica-Bold", 10); c.drawString(40, y, f"OPERAÇÃO {op}")
        c.setFont("Helvetica", 9)
        c.drawString(40, y - 14, f"Produto: {prod}    Data de aplicação: 16/10/2024")
        if extra: c.drawString(40, y - 26, extra)
        c.drawString(40, y - 40, "SALDO BRUTO ANTERIOR"); c.drawRightString(400, y - 40, ant)
        return y
    header(1)
    block(H - 100, "19716412", "CDB PÓS", "24.900,00", "25.054,61")
    c.setFont("Helvetica-Bold", 10); c.drawString(40, H - 140, "SALDO BRUTO ATUAL"); c.drawRightString(400, H - 140, "25.054,61")
    block(H - 200, "19716413", "CDB PÓS", "9.950,00", "10.000,00")
    c.setFont("Helvetica-Bold", 10); c.drawString(40, H - 240, "SALDO BRUTO ATUAL"); c.drawRightString(400, H - 240, "10.000,00")
    # bloco que quebra de página: rótulo no fim da pág. 1, saldo na pág. 2
    block(80, "19716414", "FUNDO DI", "1.249.000,00", "1.250.600,00")
    c.showPage()
    header(2)
    c.setFont("Helvetica-Bold", 10); c.drawString(40, H - 90, "SALDO BRUTO ATUAL"); c.drawRightString(400, H - 90, "1.250.600,00")
    block(H - 160, "19716415", "CDB PRÉ", "4.700,00", "4.800,00", extra="Resgate parcial em 15/11/2024 9999999 documento interno")
    c.setFont("Helvetica-Bold", 10); c.drawString(40, H - 200, "SALDO BRUTO ATUAL"); c.drawRightString(400, H - 200, "4.800,00")
    c.save()

def pdf_date_style(path):
    c = canvas.Canvas(path, pagesize=A4)
    W, H = A4
    c.setFont("Helvetica-Bold", 12); c.drawString(40, H - 40, "BANESTES - POSIÇÃO DE APLICAÇÕES (dados fictícios)")
    c.setFont("Helvetica", 9)
    rows = [("16/10/2024", "19716415", "CDB PRE", "4.800,00"),   # repetida do PDF 1 (mesmo saldo)
            ("17/10/2024", "30000001", "CDB POS", "8.888,88"),   # só no banco -> incluir no TOTVS
            ("18/10/2024", "19716419", "CDB POS", "2.500,00")]
    y = H - 90
    for d, op, prod, v in rows:
        c.drawString(40, y, f"{d} {op} {prod}"); c.drawString(300, y, "SALDO BRUTO ATUAL"); c.drawRightString(520, y, v)
        y -= 18
    c.save()

def pdf_scanned(path):
    c = canvas.Canvas(path, pagesize=A4)
    c.rect(50, 50, 300, 200, fill=1)   # só um desenho, sem texto
    c.save()

pdf_label_style("fixtures/extrato_banestes_1.pdf")
pdf_date_style("fixtures/extrato_banestes_2.pdf")
pdf_scanned("fixtures/extrato_digitalizado.pdf")
print("ok")
