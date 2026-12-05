# V2.27 — documents mauriciens, tickets de caisse, factures de grossiste, profil pays

## Corrections de lecture (documents réels, reproduits en versions fictives)
- **Montants** : le dernier séparateur est le séparateur décimal (`1,234.56` et `1.234,56` valent tous deux 1234,56) ; `MUR` et `Rs` ignorés.
- **Relevés MCB** : colonne `BALANCE` reconnue, `Opening/Closing Balance` lus comme soldes (jamais comme opérations), pied de page légal exclu des libellés, en-tête « (-) Indicates a debit » ne déplace plus l'ancre Débit, regroupement des lignes plus fin (libellé multi-ligne séparé de l'opération suivante).
- **IBAN** : candidats validés par la clé de contrôle mod 97 (tous pays, IBAN mauricien de 30 caractères compris) ; devise `Currency : MUR` ; BIC `Swift Code`; n° de compte `Account Number`; titulaire.
- **Factures** : `Nº FACTURE`, `Date facture`, `Total H.T.`, `Montant hors T.V.A.`, tableau TVA par lettre de taux (`B = 5,50 %`) ; émetteur *suggéré* depuis la géométrie (haut gauche de la page 1) et toujours marqué « à vérifier ».
- **Factures anglaises (Maurice)** : `Invoice No`, `Invoice Date`, `Due Date`, `Sub-total`, `VAT 15%`, `Total incl. VAT`, BRN.
- **Tickets de caisse** (nouveau type) : date en toutes lettres, TVA par code (`5%50` = 5,5 %), articles, contrôles somme des articles / par code / somme des règlements (bons d'achat, carte).
- Deux motifs de règles bancaires françaises mal échappés (`gan\b`, `fac\s*n`) corrigés.

## Profil pays (Réglages → Pays et fiscalité)
- **France** (défaut) : PCG et TVA 20 / 10 / 5,5 / 2,1 / 0 %.
- **Maurice** : aucun plan comptable imposé. Courte liste de codes **libres** à 4 chiffres (modifiables), VAT 15 % / 0 %, règles bancaires locales (CEB, CWA, Mauritius Telecom, assurances, CSG/NSF…).
- Un plan, des règles ou des taux déjà enregistrés par l'utilisateur priment toujours.

## Données de test
Aucun document réel n'est dans le dépôt. `tools/fixtures/gen_mu_fixtures.py` génère des PDF 100 % fictifs (noms, IBAN, numéros inventés) à la même mise en page ; `tests/e2e-v227-documents-maurice.mjs` (27 contrôles).

## Reste à faire
- Valider sur d'autres banques mauriciennes (SBM, MauBank, Absa) et sur des relevés scannés.
- Taux et règles VAT mauriciens détaillés (exonérés, taux zéro, VAT sur marge) à valider avec un comptable local.
- Montants en centimes entiers ; découpage de `ui.js` ; mise à jour pdf.js / jsPDF.

## V2.31 — tickets de caisse mauriciens (supermarché)
Validé sur deux photos de tickets réels (non conservées dans le dépôt ; tests sur textes fictifs de même forme).
- **Codes T1 / T2 / T3** (aucune légende imprimée) : convention observée T1 = VAT 15 % incluse, T2 = taux zéro, T3 = exonéré. Contrôle « à confirmer » toujours affiché.
- **« VAT15% Included (X) »** = BASE hors VAT des articles T1, pas le montant de VAT. VAT = total T1 − T1 ÷ 1,15 (calculée, marquée « calculé »).
- Les codes illisibles sont déduits **uniquement** si une seule répartition est compatible avec l'exonéré imprimé et la partie entière du taux zéro ; sinon l'article reste « à vérifier » et aucune VAT n'est calculée.
- Un chiffre imprimé mal lu par l'OCR (ex. 533,91 lu 533,97) est signalé par un écart ; le calcul issu des articles est conservé.
- Nouveau champ `vatNumber` (n° de VAT du fournisseur) ; BRN dans `siren`. `vatBreakdown` : ventilation standard / taux zéro / exonéré.
- Limites : date perdue si l'OCR coupe la ligne ; libellés d'articles souvent déformés ; la ventilation exonéré / taux zéro n'est pas encore comptabilisée séparément.
