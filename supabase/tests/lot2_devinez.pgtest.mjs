// Tests SQL du lot 2 : « Devinez votre semaine ». Lancés par run-pglite.mjs
// quand la migration 20261229090000_gamification_devinez.sql est chargée.
const E = "00000000-0000-0000-0000-0000000000e0"; // Gabon (UTC+1)
const F = "00000000-0000-0000-0000-0000000000f0"; // États-Unis (New York, UTC-5 en mars)
const H = "00000000-0000-0000-0000-0000000000a1"; // trop peu de dépenses
const T = "00000000-0000-0000-0000-0000000000a2"; // repli sur le total
const K1 = "00000000-0000-0000-0000-0000000000c1";
const K2 = "00000000-0000-0000-0000-0000000000c2";
const K3 = "00000000-0000-0000-0000-0000000000c3";
const R = "00000000-0000-0000-0000-0000000000c9";

export default async function lot2({ db, q, su, as, anon, err, ok }, migs) {
  if (!migs.includes("20261229090000_gamification_devinez.sql")) return;
  await su();
  await db.exec(`update public.app_settings set value = '{"enabled": true}' where key = 'gamification'`);
  for (const [id, pays] of [[E, "GA"], [F, "US"], [H, "GA"], [T, "GA"]]) {
    await db.exec(`insert into auth.users (id, email) values ('${id}', '${id}@t'); insert into public.profiles (id, pays) values ('${id}', '${pays}')`);
  }
  await db.exec(`insert into public.categories (id, user_id, nom) values ('${K1}', '${E}', 'Alimentation'), ('${K2}', '${E}', 'Transport'), ('${K3}', '${E}', 'Loisirs')`);
  await db.exec(`insert into public.recurring_transactions (id, user_id, type) values ('${R}', '${E}', 'depense')`);
  const pay = (u, cat, m, d, extra = "") =>
    db.exec(`insert into public.expenses (user_id, category_id, montant, statut, date_paiement${extra ? ", " + extra.split("=")[0] : ""})
             values ('${u}', ${cat ? `'${cat}'` : "null"}, ${m}, 'paye', '${d}'${extra ? ", " + extra.split("=")[1] : ""})`);
  // Semaine du lundi 1er au dimanche 7 mars 2027.
  await pay(E, K1, 5000, "2027-03-01 09:00+00");
  await pay(E, K1, 3000, "2027-03-03 09:00+00");
  await pay(E, K2, 6000, "2027-03-02 09:00+00");
  await pay(E, K2, 6000, "2027-03-05 09:00+00");
  await pay(E, K3, 50000, "2027-03-06 09:00+00"); // une seule dépense : catégorie non retenue
  await pay(E, K2, 100000, "2027-03-04 09:00+00", `recurring_id='${R}'`); // récurrente : exclue
  await pay(E, K1, 70000, "2027-03-04 09:00+00", `deleted_at='2027-03-05'`); // supprimée : exclue
  await pay(E, K1, 99000, "2027-02-27 09:00+00"); // semaine précédente : exclue
  await db.exec(`insert into public.expenses (user_id, category_id, montant, statut) values ('${E}', '${K1}', 80000, 'a_payer')`); // non payée
  await pay(H, null, 1000, "2027-03-02 09:00+00");
  await pay(H, null, 1000, "2027-03-03 09:00+00");
  await pay(T, null, 1000, "2027-03-02 09:00+00");
  await pay(T, null, 2000, "2027-03-03 09:00+00");
  await pay(T, null, 4000, "2027-03-04 09:00+00");

  // --- Fenêtre selon le fuseau ----------------------------------------------
  const win = async (u, t) => (await q(`select * from public.weekly_guess_window_at('${u}', '${t}')`))[0];
  let w = await win(E, "2027-03-07 16:59+00");
  ok(!w.is_open, "dimanche 17 h 59 à Libreville : fermé");
  w = await win(E, "2027-03-07 17:00+00");
  ok(w.is_open && String(w.week_start.toISOString?.() ?? w.week_start).startsWith("2027-03-01"), "dimanche 18 h : ouvert, semaine du 1er");
  ok((await win(E, "2027-03-09 22:59+00")).is_open, "mardi 23 h 59 : ouvert");
  ok(!(await win(E, "2027-03-09 23:00+00")).is_open, "mercredi 0 h : fermé");
  ok((await win(E, "2027-03-07 22:00+00")).is_open && !(await win(F, "2027-03-07 22:00+00")).is_open, "22 h UTC : ouvert à Libreville, pas encore à New York");
  ok((await win(F, "2027-03-07 23:00+00")).is_open, "18 h à New York : ouvert");
  ok(!(await win(E, "2027-03-04 12:00+00")).is_open, "jeudi : fermé");

  // --- Choix de la catégorie -------------------------------------------------
  let p = (await q(`select * from public.weekly_guess_pick('${E}', '2027-03-01')`))[0];
  ok(p.kind === "category" && p.category_id === K2 && p.category_name === "Transport", "plus gros total parmi les catégories à 2 dépenses (récurrente et supprimée exclues)");
  await db.exec(`insert into public.weekly_guesses (user_id, week_start, category_id, category_name, guess, actual, answered_at)
                 values ('${E}', '2027-02-22', '${K2}', 'Transport', 1, 1, now())`);
  p = (await q(`select * from public.weekly_guess_pick('${E}', '2027-03-01')`))[0];
  ok(p.category_id === K1, "évite la catégorie de la semaine précédente si une autre convient");
  ok((await q(`select * from public.weekly_guess_pick('${H}', '2027-03-01')`)).length === 0, "moins de 3 dépenses : pas de question");
  p = (await q(`select * from public.weekly_guess_pick('${T}', '2027-03-01')`))[0];
  ok(p.kind === "total" && p.category_id === null, "aucune catégorie à 2 dépenses : total de la semaine");
  ok(Number((await q(`select public.weekly_guess_actual('${E}', '2027-03-01', '${K2}') as a`))[0].a) === 12000, "montant réel hors récurrente");

  // --- Question figée, montant jamais révélé avant la réponse ----------------
  const OPEN = "2027-03-07 18:30+00";
  let st = (await q(`select public.weekly_guess_state('${E}', '${OPEN}') as s`))[0].s;
  ok(st.status === "question" && st.category_name === "Alimentation", "question créée : Alimentation");
  ok(!("actual" in st) && !("guess" in st), "la question ne contient pas le montant réel");
  await as(E);
  const direct = await q(`select * from public.weekly_guesses where week_start = '2027-03-01'`);
  ok(direct.length === 1 && direct[0].actual === null, "lecture directe : montant réel absent avant la réponse");
  await su();
  await pay(E, K2, 90000, "2027-03-06 10:00+00"); // ferait gagner Transport : la question reste figée
  await pay(E, K1, 2000, "2027-03-07 10:00+00"); // compte dans le réel calculé à la réponse
  st = (await q(`select public.weekly_guess_state('${E}', '${OPEN}') as s`))[0].s;
  ok(st.category_name === "Alimentation", "catégorie figée au premier affichage");

  // --- Réponse -----------------------------------------------------------------
  ok((await err(`select public.weekly_guess_submit_at('${E}', -1, '${OPEN}')`)) !== null, "montant négatif refusé");
  ok((await err(`select public.weekly_guess_submit_at('${E}', 10000000000000, '${OPEN}')`)) !== null, "montant démesuré refusé");
  ok((await err(`select public.weekly_guess_submit_at('${E}', 9000, '2027-03-10 12:00+00')`)) !== null, "réponse hors période refusée");
  const res = (await q(`select public.weekly_guess_submit_at('${E}', 9000, '${OPEN}') as r`))[0].r;
  ok(Number(res.actual) === 10000 && Number(res.guess) === 9000, "réel calculé et figé à la réponse (5 000 + 3 000 + 2 000)");
  ok(res.label === "En plein dans le mille !", "écart de 10 % : en plein dans le mille");
  ok((await err(`select public.weekly_guess_submit_at('${E}', 1, '${OPEN}')`)) !== null, "double réponse refusée");
  await pay(E, K1, 5000, "2027-03-07 11:00+00");
  st = (await q(`select public.weekly_guess_state('${E}', '${OPEN}') as s`))[0].s;
  ok(st.status === "answered" && Number(st.actual) === 10000, "résultat figé ensuite");
  st = (await q(`select public.weekly_guess_state('${E}', '2027-03-11 12:00+00') as s`))[0].s;
  ok(st.status === "closed" && st.last_result && Number(st.last_result.actual) === 10000, "fermé : dernier résultat disponible");

  st = (await q(`select public.weekly_guess_state('${H}', '${OPEN}') as s`))[0].s;
  ok(st.status === "not_enough", "pas assez de dépenses : message dédié");
  ok((await q(`select * from public.weekly_guesses where user_id = '${H}'`)).length === 0, "aucune ligne créée sans question");
  const tot = (await q(`select public.weekly_guess_submit_at('${T}', 8000, '${OPEN}') as r`))[0].r;
  ok(tot.kind === "total" && Number(tot.actual) === 7000 && tot.label === "Tout près !", "total : 8 000 pour 7 000 → tout près");

  // --- Libellés : bornes de 10, 25 et 50 % -------------------------------------
  const label = async (g, a) => (await q(`select public.weekly_guess_label(${g}, ${a}) as l`))[0].l;
  ok((await label(110, 100)) === "En plein dans le mille !" && (await label(90, 100)) === "En plein dans le mille !", "10 % : mille");
  ok((await label(111, 100)) === "Tout près !" && (await label(125, 100)) === "Tout près !", "25 % : tout près");
  ok((await label(126, 100)) === "Pas loin." && (await label(50, 100)) === "Pas loin.", "50 % : pas loin");
  ok((await label(151, 100)) === "Surprise !" && (await label(0, 100)) === "Surprise !", "plus de 50 % : surprise");

  // --- Jeux désactivés -----------------------------------------------------------
  await db.exec(`insert into public.engagement_settings (user_id, enabled) values ('${F}', false)`);
  ok((await q(`select public.weekly_guess_state('${F}', '2027-03-07 23:30+00') as s`))[0].s.status === "disabled", "jeux coupés sur le compte : désactivé");
  await db.exec(`update public.app_settings set value = '{"enabled": false}' where key = 'gamification'`);
  ok((await q(`select public.weekly_guess_state('${T}', '${OPEN}') as s`))[0].s.status === "disabled", "interrupteur général fermé : désactivé");
  await db.exec(`update public.app_settings set value = '{"enabled": true}' where key = 'gamification'`);

  // --- Attaques --------------------------------------------------------------------
  await as(T);
  ok((await q(`select * from public.weekly_guesses where user_id = '${E}'`)).length === 0, "T ne lit pas les estimations de E");
  ok((await err(`insert into public.weekly_guesses (user_id, week_start) values ('${T}', '2027-03-08')`)) !== null, "pas d'écriture directe");
  ok((await err(`update public.weekly_guesses set actual = 1`)) !== null, "pas de mise à jour directe");
  ok((await err(`delete from public.weekly_guesses`)) !== null, "pas de suppression directe");
  for (const f of [
    `weekly_guess_state('${E}', now())`,
    `weekly_guess_submit_at('${E}', 1, now())`,
    `weekly_guess_pick('${E}', '2027-03-01')`,
    `weekly_guess_actual('${E}', '2027-03-01', null)`,
    `weekly_guess_window_at('${E}', now())`,
    `games_active_for('${E}')`,
  ]) ok((await err(`select public.${f}`)) !== null, `fonction interne refusée : ${f.split("(")[0]}`);
  await anon();
  ok((await err(`select public.get_weekly_guess()`)) !== null, "anonyme : get_weekly_guess refusé");
  ok((await err(`select public.submit_weekly_guess(1)`)) !== null, "anonyme : submit_weekly_guess refusé");
  ok((await err(`select * from public.weekly_guesses`)) !== null, "anonyme : table refusée");

  // --- Parcours, export, suppression ---------------------------------------------
  await su();
  ok((await q(`select public.tour_latest_version() as v`))[0].v === 2, "parcours : version 2");
  await as(E);
  const ex = (await q(`select public.export_my_data() as e`))[0].e;
  ok(Array.isArray(ex.weekly_guesses) && ex.weekly_guesses.length === 2 && !("user_id" in ex.weekly_guesses[0]), "export : weekly_guesses sans user_id");
  await su();
  await db.exec(`delete from auth.users where id = '${E}'`);
  ok((await q(`select * from public.weekly_guesses where user_id = '${E}'`)).length === 0, "suppression du compte : plus d'estimations");
}
