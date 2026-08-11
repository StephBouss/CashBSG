-- IC-010 (suite) — Corrige une incohérence de données préexistante détectée
-- par le nouveau test de monotonicité ("un plan supérieur n'est jamais plus
-- restrictif") ajouté dans security.integration.test.ts.
--
-- Constat : la migration 20260807130000 a relevé plan_catalog.tracker_limit
-- de Free à 50 (IC-021) mais n'a pas touché celui d'Essentiel, resté à son
-- ancienne valeur (10) — un compte payant à 5 000 FCFA/mois se retrouvait
-- donc avec moins de dépenses Tracker/mois qu'un compte gratuit.
--
-- Décision produit (validée) : Essentiel devient illimité sur le Tracker,
-- aligné avec Pro/Business — Essentiel = tout illimité sauf quota IA
-- plafonné, cohérence conservée avec le reste du catalogue.
--
-- Rollback : update public.plan_catalog set tracker_limit = 10 where plan = 'essentiel';

update public.plan_catalog set tracker_limit = null where plan = 'essentiel';
