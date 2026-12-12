# Guide du professeur : ajouter du contenu sur Bod'Tests

Il n'y a **aucun code à modifier**. Un chapitre = un dossier, un quiz / des flashcards / une leçon = un fichier.
Tout se fait depuis le site, dans l'**espace professeur** : les nouveaux fichiers apparaissent en quelques secondes.

---

## Ajouter du contenu depuis l'espace professeur

1. Sur le site, cliquez sur **Teacher area** (en bas de la barre de gauche, ou en bas de la page sur téléphone).
2. Tapez le **mot de passe professeur**.
3. **Choose a chapter** : choisissez un chapitre, ou « + New chapter… » pour en créer un.
4. **Add content**, au choix :
   - **Upload files** : glissez vos fichiers (plusieurs à la fois, c'est possible) ;
   - **Paste from Claude** : collez directement la réponse de Claude (même avec le bloc ` ```json `), donnez un titre, puis cliquez sur **Add to the chapter**.
5. C'est tout. Le fichier apparaît sur le site en quelques secondes.

Le site vérifie le fichier avant de l'envoyer et vous dit ce qu'il a compris (« Quiz · 10 questions », etc.).
Si un fichier du même nom existe déjà, un bouton **Replace it** permet de le remplacer.

En bas de la page, **Your uploaded files** liste les fichiers envoyés depuis l'espace professeur :
le bouton **Delete** (à cliquer deux fois) en retire un. Les fichiers livrés avec le site ne peuvent pas être supprimés ici.

---

## Bon à savoir

- Le **numéro devant un chapitre** (`04 - Food and drinks`) est facultatif : il sert seulement à choisir l'ordre et n'est pas affiché.
- Le **nom du fichier n'a pas d'importance** : le site lit le contenu pour savoir si c'est un quiz, des flashcards ou une leçon.
- Fichiers acceptés : `.json` (quiz, flashcards, leçon), `.md` et `.txt` (leçon), `.html` et `.pdf` (affichés tels quels).
- Le site comprend les formats que Claude produit souvent (`question` / `options` / `correctAnswer`, `term` / `definition`…).
- Les chapitres livrés avec le site peuvent avoir un titre spécial ou une icône (fichier `_dossier.json`, réglé par le propriétaire du site). Icônes possibles : `sun`, `smile`, `message-text`, `book-open`, `star`, `heart`, `music`, `globe`, `trophy`, `lightbulb`, `flag`, `clock`, `teach`, `gift`, `crown`, `fire`, `sparkles`, `notebook`…

## Demander les fichiers à Claude (copier-coller)

> Génère un fichier JSON pour mon site Bod'Tests, sur le thème : **[votre thème]**, niveau **[4e / 3e…]**, entièrement en anglais.
> Pour un **quiz** : `{ "type": "quiz", "title": "…", "description": "…", "questions": [ { "q": "…", "choices": ["A", "B", "C", "D"], "answer": 0, "explain": "…" } ] }` (10 questions, `answer` = numéro de la bonne réponse en partant de 0).
> Pour des **flashcards** : `{ "type": "flashcards", "title": "…", "cards": [ { "front": "…", "back": "…" } ] }`.
> Pour une **leçon** : `{ "type": "lesson", "title": "…", "description": "…", "sections": [ { "title": "…", "text": "…", "list": ["…"], "examples": ["…"], "tip": "…" } ] }`.

## Les récompenses des élèves

- **Éclairs** : à chaque activité terminée (quiz : 10, leçon : 5, flashcards : 5).
- **Série parfaite** : 5 bonnes réponses d'affilée = +5 éclairs et +1 lunette.
- **Lunettes** : 1 pour un quiz à 18/20 ou plus, 1 de plus pour 20/20 (au maximum 2 par quiz).

La progression reste dans le navigateur de l'élève : **vous ne voyez pas les résultats**.

---

# Mise en place (propriétaire du site)

Tout est expliqué dans [DEPLOY.md](DEPLOY.md) : mise en ligne sur Vercel, stockage Blob, mot de passe professeur.
