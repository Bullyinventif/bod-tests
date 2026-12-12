# Bod'Tests · bêta 0.1

Le site qui regroupe les **quiz**, **leçons** et **flashcards** d'anglais de M. Bodin.
Simple, sobre, bleu marine et blanc. Pas de compte, pas de serveur : la progression reste dans le navigateur de l'élève.

- **Accueil** : tous les chapitres en grands dossiers, avec la progression et un bouton « Continuer ».
- **Dossier** : un clic ouvre le chapitre sur sa propre page, avec ses leçons, flashcards et quiz (et un filtre par type).
- **Studio** : l'élève crée ses propres quiz et flashcards.
- **Importer** : il range ses créations dans le dossier « Importés » (ou importe un fichier reçu d'un ami).
- **Compte** : pseudo, éclairs, lunettes, activités terminées, réinitialisation.
- **Teacher area** : le prof ajoute des fichiers ou colle une réponse de Claude, sans passer par GitHub.
- Navigation dans une barre latérale à gauche (en bas sur mobile), **thème clair / sombre**.

👉 **Vous êtes le professeur ?** Lisez le [Guide du professeur](GUIDE-PROF.md).

---

## Mettre le site en ligne (Vercel uniquement)

Tout est dans **[DEPLOY.md](DEPLOY.md)** : création du projet Vercel, stockage Blob, mot de passe professeur.

À chaque mise en ligne, Vercel lance `scripts/build-site.mjs` : il recrée la liste des chapitres livrés avec le site
(`chapitres/index.json`) puis prépare le site dans `public/`.

## Espace professeur

`api/teacher.js` est une fonction serveur Vercel. Le professeur se connecte avec un mot de passe
(`TEACHER_PASSWORD`) et envoie des fichiers, rangés dans **Vercel Blob** (`chapitres/<chapitre>/<fichier>`).
`api/content.js` donne la liste de ces fichiers au site, qui l'ajoute aux chapitres livrés avec le site.
Le prof voit ses fichiers en ligne en quelques secondes, sans nouvelle mise en ligne.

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
api/teacher.js          espace professeur : envoi et suppression de fichiers (Vercel Blob)
api/content.js          liste publique des fichiers ajoutés par le prof
api/_lib.js             outils partagés par les deux fonctions
scripts/build-site.mjs  prépare le site pour Vercel (appelle build-manifest.mjs)
```

Icônes : [Pixelarticons](https://pixelarticons.com) (style pixel, licence MIT, voir `assets/icons/`).
Polices : Nunito et Pixelify Sans (Google Fonts, licence OFL).
Animations : [anime.js 3.2.2](https://cdnjs.com/libraries/animejs/3.2.2) chargé depuis cdnjs.
Si l'élève a activé « réduire les animations » sur son appareil, le site reste immobile et fonctionne pareil.

### Tester sur son ordinateur
```
python3 -m http.server 8000
```
puis ouvrez http://localhost:8000 (ouvrir `index.html` en double-cliquant ne suffit pas, le navigateur bloque la lecture des fichiers).
L'espace professeur ne marche qu'en ligne sur Vercel (ou avec `vercel dev`).
