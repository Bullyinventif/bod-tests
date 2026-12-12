# Mettre Bod'Tests en ligne sur Vercel

Le site est hébergé **uniquement sur Vercel**, sans lien avec GitHub : on envoie ce dossier directement à Vercel.

## Réglages du projet Vercel

| Réglage | Valeur |
|---|---|
| Framework Preset | **Other** |
| Build Command | `node scripts/build-site.mjs` (déjà dans `vercel.json`) |
| Output Directory | `public` (déjà dans `vercel.json`) |
| Install Command | par défaut (`npm install`) |
| Node.js | 20 ou plus récent |

Les fichiers à envoyer : tout ce dossier **sauf** `node_modules/`, `public/` et `.vercel/`.
Les deux fonctions serveur (`api/teacher.js`, `api/content.js`) sont détectées toutes seules.

## Stockage des fichiers du professeur : Vercel Blob

1. Dans le projet Vercel : **Storage → Create → Blob**.
2. Nom : `bod-tests-files`. Accès : **Public** (les élèves doivent pouvoir lire les quiz).
3. **Connect** le stockage au projet, environnements **Production** et **Preview**.
   Vercel ajoute alors tout seul la variable **`BLOB_READ_WRITE_TOKEN`**.

## Variables d'environnement

| Nom | Valeur | Qui la crée |
|---|---|---|
| `TEACHER_PASSWORD` | le mot de passe de M. Bodin (long : 3 mots + des chiffres) | vous, dans **Settings → Environment Variables** (cochez *Sensitive*) |
| `BLOB_READ_WRITE_TOKEN` | clé du stockage Blob | Vercel, à l'étape « Connect » ci-dessus |

Les variables ne s'appliquent qu'aux nouvelles mises en ligne : après les avoir ajoutées, **redéployez**.

## Vérifier

1. Ouvrez le site : la page d'accueil montre les 3 chapitres de démonstration.
2. `https://<votre-site>/api/teacher` doit répondre `{"ok":true,"configured":true}`.
   Si `configured` vaut `false`, une des deux variables manque : vérifiez leur nom exact, puis redéployez.
3. **Teacher area** → mot de passe → envoyez un fichier : il apparaît sur le site en quelques secondes.

## Sécurité, en bref

- Le mot de passe et la clé Blob restent sur le serveur Vercel, jamais dans le navigateur.
- Après 8 mauvais mots de passe, l'espace professeur se bloque 15 minutes pour cette connexion.
- Les fichiers sont vérifiés (type, taille max 3 Mo, noms de dossier et de fichier sûrs).
