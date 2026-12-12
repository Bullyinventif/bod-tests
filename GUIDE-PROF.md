# Guide du professeur : ajouter du contenu sur Bod'Tests

Bonne nouvelle : **il n'y a rien à configurer, rien à installer et aucun code à modifier.**
Un dossier dans `chapitres/` = un chapitre. Un fichier dedans = un quiz, des flashcards ou une leçon.
Le site détecte **tout seul** les nouveaux dossiers et les nouveaux fichiers à chaque mise en ligne.

---

## 1. Ajouter un fichier (2 minutes)

1. Ouvrez le dépôt sur GitHub, puis le dossier **`chapitres/`**.
2. Ouvrez le dossier du chapitre (par exemple `01 - Summer Review`).
3. Cliquez sur **Add file → Upload files**, glissez votre fichier, puis **Commit changes**.
4. C'est tout ! Le fichier apparaît sur le site en une minute environ.

## 2. Créer un nouveau chapitre

Sur GitHub, cliquez sur **Add file → Create new file** et tapez par exemple :

```
chapitres/04 - My new chapter/quiz-vocabulary.json
```

Le `/` crée le dossier automatiquement. Collez le contenu, puis **Commit changes**.

- Le numéro au début (`04 - `) est **facultatif** : il sert seulement à choisir l'ordre des chapitres et n'est pas affiché.
  Sans numéro, les chapitres sont rangés par ordre alphabétique.
- Pour un titre avec un caractère spécial (comme `?`, interdit dans les noms de dossiers sous Windows)
  ou pour choisir une petite icône, ajoutez dans le dossier un fichier `_dossier.json` :
  ```json
  { "titre": "What are you like?", "icone": "smile" }
  ```
  Icônes disponibles : `sun`, `smile`, `message-text`, `book-open`, `star`, `heart`, `music`, `globe`, `trophy`,
  `lightbulb`, `flag`, `clock`, `teach`, `gift`, `crown`, `fire`, `sparkles`, `notebook`… (style pixel,
  bibliothèque [Pixelarticons](https://pixelarticons.com)). Sans icône, le dossier s'affiche simplement.

## 3. Les types de fichiers acceptés

| Fichier | S'affiche comme |
|---|---|
| `.json` avec `"type": "quiz"` | Quiz animé, avec note sur 20 |
| `.json` avec `"type": "flashcards"` | Cartes qui se retournent |
| `.json` avec `"type": "lesson"` | Leçon mise en page |
| `.md` (Markdown) | Leçon |
| `.html` ou `.pdf` | Affiché tel quel. Le type est deviné grâce au nom : `quiz-…`, `flashcards-…`, sinon leçon |

Le nom du fichier n'a pas d'importance : le site lit le contenu pour savoir si c'est un quiz, des flashcards ou une leçon.
Il comprend aussi les variantes que Claude produit souvent (`question` / `options` / `correctAnswer`, `term` / `definition`…),
et même un fichier où l'on a collé toute la réponse de Claude avec le bloc ` ```json `. Un fichier `.txt` devient une leçon.

## 4. Demander les fichiers à Claude (copier-coller)

Collez ce message à Claude, puis remplacez le sujet :

> Génère un fichier JSON pour mon site Bod'Tests, sur le thème : **[votre thème]**, niveau **[4e / 3e…]**.
> Réponds uniquement avec le JSON, sans texte autour.
>
> Pour un **quiz** :
> `{ "type": "quiz", "title": "…", "description": "…", "questions": [ { "q": "La question", "choices": ["A", "B", "C", "D"], "answer": 0, "explain": "Pourquoi c'est la bonne réponse" } ] }`
> (`answer` est le numéro de la bonne réponse, en commençant à 0. Mets 10 questions.)
>
> Pour des **flashcards** :
> `{ "type": "flashcards", "title": "…", "cards": [ { "front": "anglais", "back": "français" } ] }`
>
> Pour une **leçon** :
> `{ "type": "lesson", "title": "…", "description": "…", "sections": [ { "title": "…", "text": "Texte avec **gras** et *italique*", "list": ["…"], "examples": ["…"], "tip": "Astuce" } ] }`

Enregistrez la réponse dans un fichier `.json` (par exemple `quiz-irregular-verbs.json`) et déposez-le dans le bon dossier.

## 5. Les récompenses des élèves

- **Éclairs** : à chaque activité terminée (quiz : 10, leçon : 5, flashcards : 5).
- **Série parfaite** : 5 bonnes réponses d'affilée = +5 éclairs et +1 lunette.
- **Lunettes** : 1 pour un quiz réussi à 18/20 ou plus, 1 de plus pour 20/20 (au maximum 2 par quiz).

La progression reste dans le navigateur de l'élève : **vous ne voyez pas les résultats**, et aucune donnée n'est envoyée.
