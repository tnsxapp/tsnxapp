# Clé de signature de l'APK

- `tsnx-release.keystore` : clé de signature (RSA 4096, valable ~27 ans), alias `tsnx`.
- `keystore.password` et `key.password` : son mot de passe (identique, un fichier par usage pour `apksigner` ; fichiers locaux, ne pas publier).

**À conserver précieusement, hors du téléphone.** Android n'accepte une mise à jour de l'application que
si elle est signée avec la même clé. Sans elle, il faudrait désinstaller l'app pour installer une nouvelle
version, ce qui efface ses données locales (exporte-les d'abord depuis Réglages → Exporter mes données).

Si ces fichiers sont absents, `scripts/build-android.sh` en génère de nouveaux.
