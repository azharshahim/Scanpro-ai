#!/usr/bin/env python3
"""Génère des documents 100 % FICTIFS (noms, IBAN, numéros inventés) reproduisant la MISE EN PAGE de
relevés MCB, tickets de caisse et factures de grossiste. Sortie : tests/fixtures/*.pdf.
Aucun contenu d'un vrai document n'est repris."""
import os
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'tests', 'fixtures')
os.makedirs(OUT, exist_ok=True)

def iban(country, bban):
    s = bban + country + '00'
    n = ''.join(str(int(c, 36)) for c in s)
    return country + str(98 - int(n) % 97).zfill(2) + bban

IBAN = iban('MU', 'EXMP0101000012345678900MUR')  # fictif, clé de contrôle valide

def mcb():
    c = canvas.Canvas(os.path.join(OUT, 'releve-mcb-fictif.pdf'), pagesize=A4)
    W, H = A4
    def header(page, pages, period):
        c.setFont('Helvetica-Bold', 11); c.drawString(210, H - 105, 'Savings Regular Account STATEMENT')
        c.setFont('Helvetica', 8); c.drawString(470, H - 105, f'Page : {page} of {pages}')
        c.drawString(345, H - 122, 'Account Number'); c.drawString(420, H - 122, ':'); c.drawString(445, H - 122, '000123456789')
        c.drawString(345, H - 134, 'Currency'); c.drawString(420, H - 134, ':'); c.drawString(445, H - 134, 'MUR')
        c.drawString(60, H - 146, 'MME AMINA EXEMPLE'); c.drawString(345, H - 146, 'Statement Date'); c.drawString(420, H - 146, ':'); c.drawString(445, H - 146, period)
        c.drawString(60, H - 156, '1 RUE DE LA PAIX'); c.drawString(345, H - 156, 'Despatch Code'); c.drawString(420, H - 156, ':'); c.drawString(445, H - 156, 'OV')
        c.drawString(60, H - 166, 'PARIS 75001'); c.drawString(60, H - 176, 'FRANCE')
        c.drawString(345, H - 215, 'IBAN: ' + IBAN)
        c.setFont('Helvetica-Bold', 7)
        c.drawString(40, H - 235, 'TRANS'); c.drawString(95, H - 235, 'VALUE'); c.drawString(190, H - 235, 'TRANSACTION DETAILS')
        c.drawString(330, H - 235, 'DEBIT'); c.drawString(400, H - 235, 'CREDIT'); c.drawString(520, H - 235, 'BALANCE')
        c.drawString(40, H - 243, 'DATE'); c.drawString(95, H - 243, 'DATE'); c.drawString(470, H - 243, '(-) Indicates a debit')
    def money(x, y, v): c.drawRightString(x, y, f'{v:,.2f}')
    def tx(y, d, v, label, ref, extra, deb, cre, bal):
        c.setFont('Helvetica', 7)
        c.drawString(40, y, d); c.drawString(95, y, v); c.drawString(150, y, f'{label} {ref}')
        if extra: c.drawString(150, y - 8.5, extra)
        if deb is not None: money(365, y, deb)
        if cre is not None: money(440, y, cre)
        money(548, y, bal)
    # page 1
    header(1, 2, 'From 01/07/2025 to 31/12/2025')
    y = H - 262; c.setFont('Helvetica', 7); c.drawString(190, y, 'Opening Balance'); money(548, y, 20000.00)
    rows = [
        ('03/07/2025', 'Debit Card Purchase', 'FT25184AAAAA\\BNK', 'SUPERMARCHE EXEMPLE', 450.90, None, 19549.10),
        ('04/07/2025', 'Debit Card Purchase', 'FT25185BBBBB\\BNK', 'STATION SERVICE FICTIVE', 1200.00, None, 18349.10),
        ('10/07/2025', 'Cash Deposit', 'TT25191CCCCC\\B34', '', None, 30000.00, 48349.10),
        ('12/07/2025', 'JUICE Transfer', 'FT25193DDDDD\\BNK', 'loyer MR JEAN EXEMPLE', 5000.00, None, 43349.10),
    ]
    y -= 20
    for d, lab, ref, ex, deb, cre, bal in rows:
        tx(y, d, d, lab, ref, ex, deb, cre, bal); y -= 26
    c.showPage()
    # page 2
    header(2, 2, 'From 01/07/2025 to 31/12/2025')
    rows2 = [
        ('20/08/2025', 'Debit Card Purchase', 'FT25232EEEEE\\BNK', 'BOULANGERIE FICTIVE', 139.60, None, 43209.50),
        ('30/12/2025', 'Credit Interest', '000123456789-20251230', '', None, 1375.34, 44584.84),
    ]
    y = H - 262
    for d, lab, ref, ex, deb, cre, bal in rows2:
        tx(y, d, d if lab != 'Credit Interest' else '31/12/2025', lab, ref, ex, deb, cre, bal); y -= 26
    c.setFont('Helvetica', 7); c.drawString(190, y, 'Closing Balance'); money(548, y, 44584.84)
    c.setFont('Helvetica', 6.5)
    for i, s in enumerate(['In case you are not agreeable with the content of this document, please contact us urgently on +230 000 0000 (fictive).',
                           'Please compare this statement with your records. If the balance does not tally, kindly report any difference to our auditors.',
                           'Beware of phishing attempts! Do not access internet banking from a link in an e-mail.']):
        c.drawString(40, 150 - i * 9, s)
    c.drawString(120, 90, 'Banque Exemple Ltd. - P.O.Box 00 - Rue Fictive - Port Louis - Republic of Mauritius')
    c.drawString(200, 80, 'Swift Code: EXMPMUMU')
    c.save()

def ticket():
    W = 224; lines = [
        '********************', '  SUPERMARCHE EXEMPLE', '    Ville-Fictive', '  Tel: 00.00.00.00.00', '********************',
        'Caisse 000-0000 02 décembre 2026 14:10', 'Ticket 02/12/26 1 ABCD 01X00', '',
        'CHOCOLAT AU LAIT,,310G                   2.49 1', 'JOUET TRAINEAU,75G                      3.86 3',
        'BLISTER 12 BATONS COULEUR               1.90 3', 'PELUCHE SQUISHY                         2.99 3',
        '----------', 'Total 4 articles                       11.24', '',
        "Bon d'achat                             0.39", "Bon d'achat                             4.24", "Bon d'achat                             0.20",
        'Amex                                    6.41', '',
        'Code                HT      TVA       TTC', '1    5%50         2.36     0.13         2.49', '3 20%00           7.29     1.46         8.75',
        '****************************************', 'Merci de votre fidelité']
    H = 20 + 11 * len(lines)
    c = canvas.Canvas(os.path.join(OUT, 'ticket-caisse-fictif.pdf'), pagesize=(W, H))
    c.setFont('Courier', 6.2); y = H - 14
    for l in lines: c.drawString(6, y, l); y -= 10.5
    c.save()

def facture():
    c = canvas.Canvas(os.path.join(OUT, 'facture-grossiste-fictive.pdf'), pagesize=A4)
    W, H = A4
    c.setFont('Helvetica-Bold', 10); c.drawString(40, H - 50, 'GROSSISTE EXEMPLE'); c.setFont('Helvetica', 8)
    c.drawString(40, H - 38, 'Nº FACTURE    0/0(001)0001/000001'); c.drawString(300, H - 50, 'AGENCE FICTIVE'); c.drawString(450, H - 50, 'PAGE : 1/1')
    c.drawString(40, H - 62, '1, rue des Exemples'); c.drawString(300, H - 62, 'Date facture :   11-07-2026 15:25')
    c.drawString(40, H - 74, '00000 Ville-Fictive'); c.drawString(300, H - 74, "Date d'impression : 11-07-2026 15:32")
    c.drawString(40, H - 100, 'S.A.S. capital: 1 000 EUR'); c.drawString(40, H - 110, 'SIRET: 123 456 789 00012 - APE:0000A')
    c.drawString(40, H - 120, 'Nº T.V.A. intra comm : FR00123456789')
    c.line(40, H - 135, 555, H - 135)
    c.drawString(40, H - 148, 'CLIENT EXEMPLE SARL'); c.drawString(300, H - 148, 'Nº Client :000 0000 00 0 XX')
    c.drawString(40, H - 160, '2, avenue des Tests'); c.drawString(40, H - 172, '00000 Ville-Fictive')
    c.line(40, H - 185, 555, H - 185)
    c.drawString(40, H - 200, 'Désignation            Prix unitaire   Qté   Montant   TVA')
    c.drawString(40, H - 214, 'VIN ROUGE EXEMPLE 75CL      2,290        6     13,74    D')
    c.drawString(40, H - 226, 'EAU MINERALE 6X1,5L         1,310       20     26,20    B')
    c.drawString(40, H - 238, 'PRODUIT ENTRETIEN 5L        9,900        3     29,70    D')
    c.drawString(300, H - 300, 'Total H.T. :        69,64'); c.drawString(300, H - 312, 'Montant hors T.V.A.:   69,64')
    c.line(40, H - 330, 555, H - 330)
    c.drawString(300, H - 344, 'Montant H.T.   Taux T.V.A.     Montant TVA   Montant TTC')
    c.drawString(300, H - 356, '26,20   B =  5,50%         1,44      27,64')
    c.drawString(300, H - 368, '43,44   D = 20,00%         8,69      52,13')
    c.drawString(300, H - 380, '69,64                     10,13      79,77')
    c.drawString(300, H - 396, 'Total à payer        79,77')
    c.drawString(300, H - 412, 'CB EUR   79,77')
    c.save()

def facture_mu():
    c = canvas.Canvas(os.path.join(OUT, 'facture-maurice-fictive.pdf'), pagesize=A4)
    W, H = A4
    c.setFont('Helvetica-Bold', 14); c.drawString(40, H - 60, 'TAX INVOICE'); c.setFont('Helvetica', 9)
    rows = ['Supplier: ISLAND TRADING LTD', 'BRN: C07123456    VAT No: 27123456', 'Invoice No: INV-2026-0042', 'Invoice Date: 05/12/2026', 'Due Date: 04/01/2027',
            'Bill to: CLIENT EXEMPLE LTEE', '', 'Description                     Qty    Unit price      Amount',
            'Office chairs                     4      2,500.00     10,000.00', 'Delivery                          1      1,000.00      1,000.00', '',
            'Sub-total                                Rs 11,000.00', 'VAT 15%                                  Rs 1,650.00', 'Total incl. VAT                          Rs 12,650.00']
    y = H - 90
    for r in rows: c.drawString(40, y, r); y -= 14
    c.save()

mcb(); ticket(); facture(); facture_mu()
print('fixtures générées dans', os.path.abspath(OUT), '— IBAN fictif', IBAN)
