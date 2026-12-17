# Paiement en ligne SasPay

Encaissement uniquement (checkout hébergé SasPay : Mobile Money ou carte).
Aucun décaissement (payout) n'est utilisé.

## Fonctionnement

1. Page Offres → `saspay-checkout` : `prepare_payment()` vérifie la formule et
   calcule le prix côté base (le client n'envoie que formule + période), puis
   une session SasPay est créée (`fee_charge_mode: ADD_ON`, devise XAF,
   expiration 2 h). Le client est redirigé vers `checkout_url`.
2. Retour sur `/app/paiement/retour?paiement=<id>` → `saspay-confirm` relit
   l'état réel (`GET /checkout-sessions/{id}/status/`, puis
   `GET /payments/{transaction_id}/verify/` : SUCCESS, XAF, montant exact).
3. Webhook `transaction.*` → `saspay-webhook` vérifie la signature et l'âge,
   puis relit l'état des paiements en attente des 3 derniers jours.
4. `mark_payment_paid()` active la formule une seule fois par paiement
   (mois offerts, parrainage, tarif fondateur, notification) via
   `grant_paid_plan()`, partagé avec l'activation admin.

Pas de renouvellement automatique : le client prolonge depuis la page Offres.

## Secrets des fonctions Edge (jamais dans le dépôt)

| Secret | Valeur |
|---|---|
| `SASPAY_API_KEY` | `sk_test_…` pour les essais, `sk_live_…` en production. Scope **PAYIN** suffisant. |
| `SASPAY_WEBHOOK_SECRET` | `signing_secret` affiché une seule fois à la création du webhook |
| `APP_URL` | URL publique de l'application, `https://`, sans `/` final |
| `SASPAY_API_URL` | Facultatif. Par défaut déduite de la clé : `sk_live_` → `https://api.saspay.me/api/v1`, sinon bac à sable `https://sandbox-api.saspay.me/api/v1` |

`ALLOWED_ORIGINS` (déjà utilisé par les autres fonctions) doit contenir l'URL de l'application.

## Tableau de bord SasPay (app.saspay.me, section Développeur)

- Clé API : scope PAYIN (ou BOTH).
- Webhook : URL `https://<projet>.supabase.co/functions/v1/saspay-webhook`,
  événements `transaction.success`, `transaction.failed`,
  `transaction.cancelled`. Copier le `signing_secret` immédiatement.
- Aucune IP à whitelister : elle ne concerne que les retraits.

## Mise en service

```bash
supabase db push --remote           # migration 20261217090000_saspay_payments.sql
supabase secrets set SASPAY_API_KEY=… SASPAY_WEBHOOK_SECRET=… APP_URL=…
supabase functions deploy saspay-checkout
supabase functions deploy saspay-confirm
supabase functions deploy saspay-webhook --no-verify-jwt
```

## Tests

- Automatiques : `src/lib/saspay.test.ts` (signature, statuts, montants).
- SQL : testé localement (PGlite) — prix, remise testeurs limitée à 3
  paiements, idempotence, parrainage, activation admin, droits.
- À faire avec la clé `sk_test_…` : un checkout de bout en bout, puis
  l'événement `webhook.test` depuis le tableau de bord. Non vérifié tant que
  la clé n'est pas fournie.
