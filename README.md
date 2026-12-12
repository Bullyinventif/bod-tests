# 👓 Bod'Tests · bêta 0.1

Le site qui regroupe les **quiz**, **leçons** et **flashcards** d'anglais de M. Bodin.
Simple, sobre, bleu marine et blanc. Pas de compte, pas de serveur : la progression reste dans le navigateur de l'élève.

- **Accueil** : la grille des chapitres. Un clic ouvre le dossier et ses fichiers (📝 Quiz, 🃏 Flashcards, 📘 Leçon).
- **Studio** : l'élève crée ses propres quiz et flashcards.
- **Importer** : il range ses créations dans le dossier « Importés » (ou importe un fichier reçu d'un ami).
- **Compte** : pseudo, éclairs ⚡, lunettes 👓, activités terminées, réinitialisation.

👉 **Vous êtes le professeur ?** Lisez le [Guide du professeur](GUIDE-PROF.md).

---

## Mettre le site en ligne (une seule fois)

### Option A : GitHub Pages (gratuit)
1. Sur GitHub : **Settings → Pages**.
2. Dans *Branch*, choisissez **main** et **/ (root)**, puis **Save**.
3. Après une minute, le site est en ligne à l'adresse `https://<votre-pseudo>.github.io/bod-tests/`.

### Option B : Vercel (gratuit)
1. Sur [vercel.com](https://vercel.com), **Add New → Project**, puis importez le dépôt `bod-tests`.
2. Cliquez sur **Deploy** sans rien changer (le fichier `vercel.json` s'occupe de tout).

Ensuite, chaque fichier ajouté dans `chapitres/` apparaît tout seul sur le site.

## Comment le site trouve les fichiers ?

Un site statique ne sait pas lire le contenu d'un dossier. Bod'Tests utilise donc deux méthodes, sans aucun réglage :

1. **Sur GitHub Pages**, le site demande directement à GitHub la liste des fichiers (API publique) : un nouveau fichier est visible tout de suite.
2. **Partout ailleurs**, il lit `chapitres/index.json`. Ce fichier est recréé automatiquement :
   - par **GitHub Actions** (`.github/workflows/liste-des-chapitres.yml`) à chaque ajout dans `chapitres/` ;
   - par **Vercel** à chaque déploiement (`vercel.json`).

Pas besoin de toucher à `index.json` à la main.

## Le logo

Le logo (la paire de lunettes faite sur Canva) est dans **`assets/logo.png`**. Pour le changer, il suffit de remplacer ce fichier.
L'icône de l'onglet est `assets/favicon.png`.

## Structure

```
index.html              la page unique du site
assets/css/style.css    le style (couleurs en haut du fichier)
assets/js/              store (progression), fx (animations anime.js), content (chapitres),
                        players (quiz, cartes, leçons), pages, app (navigation)
chapitres/              un dossier = un chapitre (+ index.json, généré automatiquement)
scripts/build-manifest.mjs   génère chapitres/index.json
```

Animations : [anime.js 3.2.2](https://cdnjs.com/libraries/animejs/3.2.2) chargé depuis cdnjs.
Si l'élève a activé « réduire les animations » sur son appareil, le site reste immobile et fonctionne pareil.

### Tester sur son ordinateur
```
python3 -m http.server 8000
```
puis ouvrez http://localhost:8000 (ouvrir `index.html` en double-cliquant ne suffit pas, le navigateur bloque la lecture des fichiers).
