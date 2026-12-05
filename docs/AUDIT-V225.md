# Audit et corrections V2.25

Audit du code V2.24 (décembre 2026) et corrections appliquées dans cette version. Tous les tests du noyau CI passent (15 suites).

## Corrigé dans la V2.25

| # | Problème | Correction |
|---|---|---|
| 1 | **pdf.js 3.11.174** vulnérable à la CVE-2024-4367 (exécution de code via une police de PDF malveillant, corrigée dans pdf.js ≥ 4.2.67) | `PDF_SAFE_OPTS` : `isEvalSupported:false` et `enableXfa:false` sur les 3 appels `getDocument` (mesure de contournement officielle). Montée de version de pdf.js à prévoir (voir ci-dessous). |
| 2 | **Clé de stockage corrompue** : `BANK_RULES_KEY` valait littéralement `[REDACTED:CREDENTIAL]` depuis la V2.16 (texte de masquage commité par erreur) | Clé restaurée (`scanproAi.reglesBanque.v1`) ; les règles déjà enregistrées sont lues sous l'ancienne clé puis migrées. |
| 3 | **Données comptables dans `localStorage`** (≈ 5 Mo, écriture synchrone, échec silencieux) | Passées en IndexedDB (store `kv`, préfixe `pc:`) avec cache mémoire synchrone ; migration automatique depuis `localStorage` (l'ancienne copie n'est supprimée qu'après écriture confirmée) ; toast en cas d'échec d'écriture ; `navigator.storage.persist()` demandé. « Effacer la bibliothèque » ne supprime plus la configuration comptable. |
| 4 | **Arrondi monétaire** `Math.round(x*100)/100` (1,005 → 1 au lieu de 1,01) | `Acc.r2()` (arrondi décimal exact) remplace les 29 occurrences. Les montants restent des nombres décimaux : une migration complète vers des entiers (centimes) reste à faire (voir ci-dessous). |
| 5 | **Aucune CSP** | `<meta>` CSP générée par `build.py` avec l'empreinte SHA-256 de chaque script inline (pas de `unsafe-inline` ni `unsafe-eval` pour les scripts), `object-src 'none'`, `form-action 'none'`. |
| 6 | **Repli CDN sans contrôle d'intégrité** | Empreintes SRI (SHA-384) générées par `build.py` pour les 5 bibliothèques JS ; vérifiées identiques aux fichiers du tag CDN `v1.0.0`. **Si un fichier de `vendor/` change, republier aussi le tag CDN.** |
| 7 | **Versions incohérentes** (README 2.21, package 2.22.0, service worker 2.24.0) | `package.json` est la source unique ; `build.py` l'injecte dans `index.html`, `sw.js` et `window.ScanPro.version`. |
| 8 | **Service worker : ≈ 60 Mo téléchargés à l'installation** | Pré-cache limité à fra + eng (≈ 17 Mo). Les autres langues sont mises en cache à la première utilisation. |
| 9 | **Icône SVG seule** | Icônes PNG 192 / 512 et variante *maskable* ajoutées au manifeste ; `apple-touch-icon` en PNG. |
| 10 | **CI** | Contrôle de syntaxe, vérification que `index.html` / `sw.js` sont à jour avec `src/`, audit npm (non bloquant), exécution aussi sur `push` vers `main`, nouvelle suite `e2e-v225-securite` (16 vérifications). Scripts de debug déplacés dans `tests/legacy/`. |

## Reste à faire (non inclus, risque ou ampleur)

- Monter **pdf.js à ≥ 4.2.67** (build ESM : demande d'adapter le chargement) et **jsPDF à ≥ 3.0.1** (ReDoS), puis republier le tag CDN et régénérer les empreintes SRI.
- Migrer les montants vers des **entiers (centimes)** de bout en bout.
- Découper `src/ui.js` (≈ 4 100 lignes) en modules (éditeur, comptabilité, exports, assistant).
- Rendre le moteur comptable **paramétrable par pays** (plan comptable, TVA, devise) pour la version mauricienne : taux de TVA, MUR/Rs et libellés bancaires locaux sont absents.
- Évaluer **PaddleOCR** comme moteur OCR (étude séparée).
