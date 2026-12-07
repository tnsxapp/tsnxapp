# tsnx

Application personnelle de suivi sur **365 jours** : habitudes, sport, lecture, to-do, et une **montagne** à gravir.
Chaque journée parfaite (tous les objectifs du jour remplis) fait monter d'un palier ; le sommet est atteint à 300 journées parfaites.

Deux formats, une seule base de code :

| Format | Pour quoi | Fichier |
|---|---|---|
| **Application Android (APK)** | Installation directe sur le téléphone, notifications programmées | `release/tsnx-1.2.0.apk` |
| **PWA** | Installation depuis Chrome, fonctionne hors ligne | contenu de `web/dist/` (archive `release/tsnx-pwa-1.2.0.zip`) |

---

## 1. Installer l'APK sur Android

1. Copie `tsnx-1.2.0.apk` sur le téléphone (Drive, câble USB, e-mail…).
2. Ouvre le fichier depuis l'app **Fichiers** : Android demande d'autoriser l'installation d'applications depuis cette source → **Autoriser**.
3. Installe, puis ouvre **tsnx**. Au premier lancement, autorise les notifications si tu veux les rappels.

- Compatibilité : Android 7.0 et plus, téléphones **ARM 64 bits** (la quasi-totalité des téléphones depuis 2017).
- **Mises à jour** : installe simplement le nouvel APK par-dessus. Il doit être signé avec la **même clé** (`android/signing/`, à conserver précieusement) ; sinon Android exige de désinstaller, ce qui efface les données locales.

## 2. Installer la PWA depuis Chrome

Une PWA doit être servie en **HTTPS** pour être installable. Trois options gratuites :

- **Netlify Drop** (le plus simple) : ouvre <https://app.netlify.com/drop> et dépose le dossier `web/dist` (ou le contenu de `tsnx-pwa-1.2.0.zip` décompressé). Tu obtiens une adresse `https://….netlify.app`.
- **GitHub Pages** : pousse ce dépôt sur GitHub, puis *Settings → Pages → Source : GitHub Actions*. Le workflow `.github/workflows/pages.yml` teste, compile et publie automatiquement à chaque push.
- **Cloudflare Pages** : projet « Direct Upload » avec le dossier `web/dist`.

Sur le téléphone : ouvre l'adresse dans **Chrome** → menu **⋮** → **Installer l'application** (ou la bannière d'installation).
L'application s'ouvre ensuite en plein écran, sans barre d'adresse, et **fonctionne hors ligne**.
Quand une nouvelle version est publiée, un bandeau « Nouvelle version disponible » propose de mettre à jour au moment choisi.

> Les fichiers PWA demandés sont dans `web/dist/` : `index.html`, `manifest.json` (`"display": "standalone"`), `icon-192.png`, `icon-512.png` (+ variantes *maskable*), `service-worker.js`.

## 3. Tes données

- Tout est enregistré **automatiquement sur l'appareil** à chaque action (IndexedDB) ; aucune donnée ne quitte le téléphone.
- **Sauvegarde automatique quotidienne** (7 jours conservés, restaurables dans *Réglages → Sauvegardes automatiques*).
- **Export / import JSON** dans *Réglages → Données* (fichier `tsnx-sauvegarde-AAAA-MM-JJ.json`). Avant tout import ou restauration, une sauvegarde de sécurité est créée.
- Android : une copie native supplémentaire est tenue à jour dans les fichiers de l'app (incluse dans la sauvegarde Google de l'appareil). Après une réinstallation, tsnx propose de la restaurer.
- Toute suppression (habitude, livre, to-do, séance) est **annulable** quelques secondes.

## 4. Fonctionnement en bref

- **Accueil** : jour X/365, séance du jour, lecture en cours, objectifs du jour (anneau), frise « Aujourd'hui », to-do, aperçu de la montagne.
- **Habitudes** : cartes colorées avec un **calendrier** (7 colonnes du lundi au dimanche, une ligne par semaine depuis le début du programme, jours à venir grisés, jour actuel encadré). L'encart montre 6 semaines et se place sur le bloc qui contient aujourd'hui ; on fait défiler pour le reste. Le bouton du bas valide (ou ouvre la saisie), le reste de la carte ouvre la fiche (série, total, taux, moyenne, courbe, calendrier corrigeable).
  Types de saisie : case à cocher, nombre, heure, plage horaire (sommeil : durée calculée), texte, choix. Fréquences : tous les jours, certains jours, tous les N jours, X fois par semaine. Période de suivi, valeur cible, couleur, icône, catégorie.
- **Sport** : tes deux séances sont préchargées et **alternent automatiquement** les jours de salle choisis. Exercices à cocher, pastilles de séries, anneau de progression, série, assiduité, calendrier, historique (figé : modifier un programme ne change pas le passé).
- **Lecture** : à lire / en cours / terminés ; progression calculée depuis la page actuelle, statut et dates automatiques, notes, pages lues par semaine, fin estimée.
- **Progrès** : la montagne (300 paliers, camps tous les 50), encouragements basés sur tes vraies données, régularité, séries, calendrier du programme (touche un jour pour le corriger), graphiques. **Touche la montagne** pour l'ouvrir en plein écran : camps et dates d'arrivée, rythme nécessaire, 7 derniers jours, altitude symbolique.
- **Avatar 3D** : le grimpeur est ton avatar, rendu en vraie 3D (style figurine mate) avec 5 réglages : silhouette, couleur de peau, coiffure, couleur des cheveux et couleur de la tenue. À régler dans Réglages ou depuis la montagne. Tant qu'il n'est pas personnalisé, il porte un casque neutre. Le moteur 3D (three.js) n'est chargé qu'à la demande ; l'image est mémorisée et s'affiche instantanément ensuite. Sans WebGL, un dessin vectoriel prend le relais.
- **Appuis longs** : maintenir une case du calendrier = corriger ce jour ; une carte d'habitude = ses options ; « Saisir » = reprendre la dernière valeur ; une to-do = ses options ; la coche d'un exercice = tout le groupe. Liste complète dans Réglages → Gestes.
- **To-do** : aujourd'hui, demain, une date, ou « Plus tard » ; heure de rappel optionnelle ; glisser à droite = fait, à gauche = demain ; une to-do non faite passe « En retard », jamais effacée.

Règles détaillées : [`docs/CONCEPTION.md`](docs/CONCEPTION.md).

## 5. Développement

```
tsnx/
├── web/                  Interface + logique métier (TypeScript, Preact) — partagée PWA / Android
│   ├── src/core/         Règles métier pures (dates, habitudes, séries, montagne, sport, lecture…)
│   ├── src/data/         Persistance IndexedDB, sauvegardes, export/import, données initiales
│   ├── src/platform/     Pont natif Android, fichiers, rappels, service worker
│   ├── src/ui/           Écrans et composants
│   ├── tests/            Tests unitaires (Vitest)
│   └── tests-e2e/        Tests de bout en bout (Playwright) + contrat du pont natif
├── android/Tsnx.App/     Application .NET MAUI (HybridWebView + code natif Android)
├── android/signing/      Clé de signature de l'APK (ne pas publier)
├── web/avatar-lab.html   Page de développement : rendu des variantes de l'avatar 3D (npm run dev)
├── scripts/build-android.sh
└── docs/CONCEPTION.md
```

Prérequis : Node 20+ ; pour l'APK : .NET 10 SDK, `dotnet workload install maui-android`, SDK Android (plateforme 36), JDK 17 ou 21.

```bash
cd web && npm ci
```

```bash
npm run dev        # développement (http://localhost:5173)
```

```bash
npm test           # 52 tests unitaires (logique métier + persistance)
```

```bash
npm run build      # PWA → web/dist (génère aussi service-worker.js)
```

Tests de bout en bout (Chromium via Playwright, avec `npm run preview` lancé dans un autre terminal) :

```bash
npm i -D playwright && npx playwright install chromium && npm run e2e
```

APK signé (`release/tsnx-<version>.apk`) :

```bash
ANDROID_HOME=~/Android/Sdk ./scripts/build-android.sh
```

## 6. Tests réalisés

- **52 tests unitaires** : dates locales (années bissextiles, heure d'été/hiver), planification et versions des habitudes, cibles (heures après minuit, durée de sommeil), séries, journées parfaites, montagne et rythme, alternance des séances, lecture, to-do, persistance IndexedDB, export → import, suppressions annulables, mise en page du calendrier par blocs de 6 semaines, dates d'arrivée aux camps.
- **23 vérifications de bout en bout** dans Chromium : premier lancement, calendrier (jour 1 en haut à gauche, jour 42 en bas à droite, jour 43 en haut à gauche du bloc suivant), appuis longs (case, carte, « Saisir », to-do, groupe d'exercices), montagne plein écran et avatar 3D (rendu WebGL vérifié, image mémorisée), validation d'habitudes, sommeil, séance complète, montée de la montagne + célébration, décocher/recocher, fiche d'habitude, création d'habitude personnalisée, lecture, to-do, **rechargement**, **passage de minuit**, correction d'un jour passé, **export/import**, **hors ligne**, **installabilité PWA** (critères Chrome), zéro erreur JavaScript.
- **Mise à jour de la PWA** : nouvelle version détectée, bandeau, bascule, ancien cache supprimé, données conservées.
- **7 vérifications du contrat Android** (interface servie comme dans l'APK, pont natif simulé) : détection Android, barres système, copie native, rappels programmés, export par partage, bouton Retour, restauration après réinstallation.
- **APK** : compilé en Release (ARM64, élagué, AOT), signature v2/v3 vérifiée (`apksigner verify`), manifeste contrôlé (`aapt2`) : `com.tsnx.app` 1.0.0, Android 7.0+ (API 24), cible API 36, permissions, récepteurs de rappels, interface embarquée, icône adaptative.

## 7. Limitations connues

1. **APK non exécuté sur un appareil pendant le développement** : l'environnement de compilation n'offre pas de virtualisation, donc pas d'émulateur Android. L'APK a été compilé, signé et inspecté ; l'interface (identique à la PWA) et le pont natif côté JavaScript ont été testés dans Chromium. Le code natif C# (notifications, partage, sélecteur de fichiers) n'a pas pu être exécuté : à valider lors de la première installation (checklist ci-dessous).
2. **Rappels de la PWA** : Chrome ne permet pas de programmer une notification locale à l'avance sans serveur. Dans la PWA, les rappels s'affichent tant que l'app est ouverte ; les to-do en retard sont mises en avant à l'ouverture. L'**APK** envoie de vraies notifications programmées, même app fermée.
3. **PWA et APK ont chacune leur stockage** : leurs données ne se synchronisent pas. Pour passer de l'une à l'autre : Exporter puis Importer. La structure des données (identifiants, dates de modification, suppressions logiques) est prête pour une synchronisation future.
4. **APK ARM 64 bits uniquement** : non installable sur un émulateur x86 ni sur de très vieux téléphones 32 bits.
5. **Permission `USE_EXACT_ALARM`** : adaptée à une installation personnelle ; une publication sur le Play Store demanderait de justifier ou de remplacer cette permission.
6. Le format des champs d'heure (24 h) suit les réglages de langue du téléphone.

### Checklist de première installation de l'APK (2 minutes)

- [ ] L'app s'ouvre sur l'écran d'accueil tsnx (logo, « Commencer »).
- [ ] Cocher une habitude, fermer l'app (balayer), la rouvrir : la coche est conservée.
- [ ] Réglages → Rappels → « Autoriser » : la demande de permission Android apparaît.
- [ ] Ajouter une to-do pour dans 3 minutes avec une heure : la notification arrive app fermée.
- [ ] Réglages → Exporter mes données : la feuille de partage Android s'ouvre avec le fichier JSON.
- [ ] Bouton Retour : ferme la feuille ouverte, puis revient à l'Accueil, puis met l'app en arrière-plan.
