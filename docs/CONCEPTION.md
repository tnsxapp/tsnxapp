# tsnx — Document de conception

## 1. Principes

- **Un seul geste pour l'action quotidienne** : cocher une habitude, valider un exercice, avancer d'une page.
- **Mobile d'abord**, une colonne de 520 px max centrée sur grand écran.
- **Sombre et clair** : thème Automatique (suit le système), Sombre ou Clair.
- **Couleur = identité** : chaque habitude, séance et catégorie de to-do porte sa couleur. Le texte garde les encres du thème, jamais la couleur de la série.
- **Hors ligne d'abord** : aucune dépendance réseau à l'exécution, polices et icônes embarquées.
- **Aucune donnée inventée** : seuls les programmes sportifs fournis par l'utilisateur sont préchargés. Les habitudes suggérées à l'accueil ne sont créées que si on les coche.

## 2. Navigation

Barre flottante en pilule (5 onglets), l'onglet actif est agrandi : pastille rose tsnx + libellé.

| Onglet | Route | Contenu |
|---|---|---|
| Accueil | `#/` | Date, jour X/365, carte séance (orange), carte lecture (pervenche), carte contrastée « objectifs du jour » avec anneau, frise « Aujourd'hui », to-do du jour, aperçu montagne |
| Habitudes | `#/habitudes` | Grille 2 colonnes de cartes à cases (heatmap 10 semaines), bouton de validation séparé de la zone « fiche » |
| Sport | `#/sport` | Séance du jour, série, calendrier mensuel, programmes, historique |
| Lecture | `#/lecture` | En cours / À lire / Terminés, mise à jour de page en un geste |
| Progrès | `#/progres` | **Montagne** (300 paliers), statistiques de régularité, calendrier annuel, graphiques |

Pages secondaires : `#/sport/seance` (séance en cours), `#/todo` (toutes les to-do), `#/reglages`.
Les fiches (habitude, livre, to-do, jour passé) s'ouvrent en **feuilles glissantes** ; le bouton Retour (Android/navigateur) ferme la feuille avant de changer de page.

## 3. Design system

### Couleurs de thème
| Jeton | Sombre | Clair |
|---|---|---|
| `--bg` | `#09090B` | `#F3F2EF` |
| `--surface` | `#17171A` | `#FFFFFF` |
| `--surface-2` | `#222226` | `#ECEBE7` |
| `--inverse` (carte contrastée) | `#F7F6F3` | `#141416` |
| `--text` | `#FFFFFF` | `#121214` |
| `--text-2` | 64 % | 62 % |
| `--hairline` | blanc 8 % | noir 7 % |
| `--brand` | `#FF0F57` (logo) | `#FF0F57` |
| sport | `#FF5A1F` | `#FF5A1F` |
| lecture | `#9DB2F7` | `#6F8CF0` |

### Palette des habitudes (12, + personnalisée)
Rose tsnx, Orange, Ambre, Citron, Vert, Menthe, Cyan, Bleu, Pervenche, Violet, Magenta, Ardoise.
À partir d'une seule couleur, le code calcule : teinte de carte (mélange avec la surface), 4 niveaux de heatmap (une seule teinte, clair→foncé), encre lisible sur aplat (blanc ou quasi-noir selon la luminance).

### Typographie
Plus Jakarta Sans (variable, embarquée). Titres de page 32/700, titres de carte 17/650, corps 15/500, légendes 13/500. Chiffres proportionnels pour les grands nombres, tabulaires dans les colonnes.

### Formes et mouvement
Cartes 28 px de rayon, pilules 999 px, cibles tactiles ≥ 44 px. Animations 160–320 ms (pression, coche, anneau, feuille, grimpeur), désactivées si « réduire les animations ».

### Composants
Carte teintée, carte contrastée, anneau de progression, pilule pointillée à cocher (exercice), heatmap, frise verticale pointillée, barre de navigation flottante, feuille glissante, sélecteur de couleur, puces de jours (L M M J V S D), toast avec « Annuler », carte de célébration « en feu », graphiques en barres fines (≤ 24 px, bouts arrondis 4 px, grille en filet), courbe 2 px.

## 4. Règles métier

- **Programme de 365 jours** : jour 1 = date de début (par défaut le premier lancement, modifiable). Jours écoulés, restants et progression en découlent.
- **Dates** : toujours des dates *locales* `AAAA-MM-JJ` ; aucun calcul en UTC, aucune dérive à l'heure d'été. Le changement de jour est détecté à minuit, au retour au premier plan et chaque minute.
- **Objectifs du jour** = habitudes prévues ce jour (quotidiennes, certains jours, tous les N jours) + la séance si c'est un jour de salle.
  - Les habitudes « X fois par semaine » se mesurent à la semaine et **ne comptent pas pour la montagne**.
  - Les to-do ne comptent pas pour la montagne.
- **Réussite d'une habitude** : case cochée ; valeur ≥/≤/= cible ; heure avant/après cible (minuit géré : 00:30 est « après » 23:00) ; plage horaire (sommeil) → durée calculée ≥ cible ; texte non vide ; choix sélectionné.
- **Journée parfaite** = au moins un objectif prévu et tous remplis. Une journée sans objectif est neutre.
- **Montagne** : palier = nombre de journées parfaites dans les 365 jours (sommet à 300). Le grimpeur ne redescend que si on décoche le jour même ou corrige le passé. Camps tous les 50 paliers.
- **Séries** : jours prévus consécutifs réussis ; un jour non prévu ne casse pas la série ; aujourd'hui non encore fait ne casse pas la série.
- **Historique protégé** :
  - modifier la planification ou la cible d'une habitude crée une nouvelle *version* qui s'applique à partir d'aujourd'hui ;
  - archiver arrête le suivi en gardant le passé ; « supprimer avec l'historique » est un choix explicite ;
  - une séance enregistre une *copie* des exercices du jour ;
  - les jours de salle sont versionnés de la même façon.
- **Séances** : alternance automatique selon la dernière séance effectuée (≥ 1 exercice coché). Présence = ≥ 1 exercice coché. Séance terminée = tous les exercices cochés (c'est elle qui compte pour la montagne).
- **Lecture** : progression = page actuelle / pages totales. Première page saisie → « En cours » + date de début ; dernière page → « Terminé » + date de fin. Pages lues par jour journalisées pour les statistiques.
- **To-do** : date (aujourd'hui, demain, date, ou « Plus tard » sans date), heure et note optionnelles ; une to-do non faite passe en « En retard », elle n'est jamais effacée automatiquement.

## 5. Données

IndexedDB, base `tsnx`, un magasin par type : `settings`, `habits`, `habitLogs`, `programs`, `sessions`, `books`, `readingLogs`, `todos`, `backups`.
Chaque enregistrement : `id` (UUID), `createdAt`, `updatedAt`, `deletedAt` (suppression logique). Ce format permet une synchronisation future « dernier écrit gagne » par enregistrement.

- **Enregistrement automatique** à chaque action (écriture immédiate, file de réessai en cas d'échec, toast d'erreur).
- **Stockage persistant** demandé au navigateur (`navigator.storage.persist`).
- **Sauvegarde automatique quotidienne** (7 conservées, restaurables) ; sur Android, copie native supplémentaire dans les fichiers de l'app (incluse dans la sauvegarde Google de l'appareil).
- **Export / import JSON** versionné (`schemaVersion`), avec validation avant import et sauvegarde automatique avant tout remplacement.

## 6. Plateformes

- **PWA** : `index.html`, `manifest.json` (`display: standalone`), `icon-192.png`, `icon-512.png` (+ variantes *maskable*), `service-worker.js` (pré-cache versionné, hors ligne complet, invite « Nouvelle version disponible »).
- **Android** : application .NET MAUI (`HybridWebView`) qui embarque le même build web. Pont natif : notifications programmées (to-do), partage, export de fichier, import, sauvegarde native, couleur des barres système, bouton Retour.
