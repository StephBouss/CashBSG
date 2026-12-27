# E-mails d'authentification (français)

Modèles HTML des e-mails envoyés par Supabase Auth. Par défaut, Supabase les envoie en anglais.

## Installer en production

1. Ouvrez le tableau de bord Supabase, projet **IwaduCash_BD**.
2. Allez dans **Authentication → Emails → Templates**.
3. Pour chaque ligne du tableau ci-dessous :
   - ouvrez le modèle correspondant ;
   - saisissez l'objet indiqué ;
   - remplacez le corps par tout le contenu du fichier HTML ;
   - enregistrez.

| Modèle dans Supabase | Fichier | Objet |
|---|---|---|
| Confirm signup | `confirmation.html` | Confirmez votre adresse e-mail – Iwadu Cash |
| Reset password | `recovery.html` | Réinitialisez votre mot de passe – Iwadu Cash |
| Magic link | `magic_link.html` | Votre lien de connexion – Iwadu Cash |
| Invite user | `invite.html` | Une invitation vous attend sur Iwadu Cash |
| Change email address | `email_change.html` | Confirmez votre nouvelle adresse e-mail – Iwadu Cash |
| Password changed (Security notifications) | `password_changed_notification.html` | Votre mot de passe a été modifié – Iwadu Cash |

Le dernier modèle est un avis de sécurité. Activez-le dans **Authentication → Emails → Security notifications**, s'il n'est pas déjà actif.

`supabase/config.toml` déclare les mêmes modèles, mais seulement pour l'environnement local.

## Quels e-mails l'application envoie aujourd'hui

- **Confirmation d'inscription** : seulement si « Confirm email » est réactivé, après le branchement de Resend.
- **Mot de passe oublié** : envoyé depuis `/reinitialiser-mot-de-passe`.
- **Les autres modèles** : partent seulement depuis le tableau de bord (invitation, lien magique) ou plus tard. Ils sont traduits pour que rien ne parte en anglais.

## Règles de rédaction

- **Variables de lien et d'adresse uniquement** : `{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}`.
- **Jamais de données saisies à l'inscription**, comme `{{ .Data.prenom }}` : la personne qui s'inscrit les choisit librement, avec l'adresse de quelqu'un d'autre si elle le veut. Les insérer permettrait d'envoyer, depuis notre domaine, un message au contenu piégé à un tiers. Le test `src/lib/authEmailTemplates.test.ts` le vérifie.
- **Mise en forme** : tableaux et styles en ligne, pour la compatibilité avec les messageries. Pas d'image externe. Texte blanc sur `#047857`, avec un contraste supérieur à 4,5:1.
- **Rédaction** : vouvoiement, aucune formule genrée. Chaque e-mail dit quoi faire si la demande ne vient pas de la personne qui le reçoit.
