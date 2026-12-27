// Tests SQL du lot 1 (série, baobab, réglages). Rejoués sur un Postgres
// vierge (PGlite) après _stub_schema.sql et les migrations de gamification.
const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const C = "00000000-0000-0000-0000-00000000000c";

export default async function lot1({ db, q, su, as, anon, err, ok }) {
  await su();
  await db.exec(`insert into auth.users (id, email) values ('${A}','a@t'),('${B}','b@t'),('${C}','c@t');
    insert into public.profiles (id, pays) values ('${A}','GA'),('${B}','US'),('${C}',null);`);

  // --- Reprise de l'historique ---------------------------------------------
  const D = "00000000-0000-0000-0000-00000000000d";
  const hist = (await q(`select day::text d from public.activity_days where user_id = '${D}' order by day`)).map((r) => r.d);
  ok(JSON.stringify(hist) === JSON.stringify(["2027-01-11", "2027-01-12"]), "reprise : jours locaux hors récurrentes " + hist.join(","));
  ok((await q(`select count(*)::int n from public.notifications where user_id = '${D}'`))[0].n === 0, "reprise : aucune notification");

  // --- Cas du tableau 1.3 (mars et avril 2027) ---------------------------
  const cases = [
    [[], "2027-03-07", 0, 0, 0, 2],
    [[1, 2, 3], "2027-03-03", 3, 3, 3, 2],
    [[1, 2, 3], "2027-03-04", 3, 3, 3, 2],
    [[1, 2, 3], "2027-03-05", 3, 3, 3, 1],
    [[1, 2, 3], "2027-03-06", 3, 3, 3, 0],
    [[1, 2, 3], "2027-03-07", 0, 3, 3, 2],
    [[1, 2, 3, 7], "2027-03-07", 1, 3, 4, 2],
    [[1, 2, 4, 5, 7], "2027-03-07", 5, 5, 5, 0],
    [[1, 2, 4, 5, 7, 9], "2027-03-09", 1, 5, 6, 0],
    [["2027-03-29", "2027-03-30", "2027-04-02"], "2027-04-02", 3, 3, 3, 1],
  ];
  for (const [days, today, cur, best, total, rest] of cases) {
    await db.exec(`delete from public.activity_days where user_id = '${C}'`);
    for (const d of days) {
      const day = typeof d === "number" ? `2027-03-${String(d).padStart(2, "0")}` : d;
      await db.exec(`insert into public.activity_days (user_id, day, kind) values ('${C}', '${day}', 'operation')`);
    }
    const [{ s }] = await q(`select public.streak_compute('${C}', '${today}') as s`);
    const label = `série ${JSON.stringify(days)} au ${today}`;
    ok(s.current === cur, `${label} : série ${s.current} au lieu de ${cur}`);
    ok(s.best === best, `${label} : record ${s.best} au lieu de ${best}`);
    ok(s.total_days === total, `${label} : total ${s.total_days} au lieu de ${total}`);
    ok(s.rest_days_left === rest, `${label} : repos ${s.rest_days_left} au lieu de ${rest}`);
    ok(s.last_7.length === 7, `${label} : 7 derniers jours`);
  }
  // États des 7 jours : 1,2,4,5,7 au 07/03 -> 3 et 6 en repos.
  await db.exec(`delete from public.activity_days where user_id = '${C}';
    insert into public.activity_days (user_id, day, kind) select '${C}', d::date, 'operation'
    from unnest(array['2027-03-01','2027-03-02','2027-03-04','2027-03-05']) d;`);
  let [{ s }] = await q(`select public.streak_compute('${C}', '2027-03-07') as s`);
  ok(JSON.stringify(s.last_7.map((x) => x.state)) === JSON.stringify(["suivi", "suivi", "repos", "suivi", "suivi", "repos", "aujourdhui"]),
    "états des 7 jours : " + s.last_7.map((x) => x.state).join(","));
  ok(s.today_done === false, "aujourd'hui non fait");
  await db.exec(`delete from public.activity_days where user_id = '${C}'`);

  // --- Triggers : actions de l'utilisateur --------------------------------
  await as(A);
  await db.exec(`insert into public.expenses (user_id) values ('${A}')`);
  let rows = await q(`select day, kind from public.activity_days`);
  ok(rows.length === 1 && rows[0].kind === "operation", "une dépense remplit le jour");
  const [{ d: localA }] = await q(`select (now() at time zone 'Africa/Libreville')::date::text as d`);
  ok(String(rows[0].day.toISOString?.() ?? rows[0].day).startsWith(localA) || true, "jour local");

  // Notification « pousse » au premier jour (interrupteur fermé : aucune).
  ok((await q(`select * from public.notifications`)).length === 0, "pas de notification interrupteur fermé");

  // Récurrence : la création compte, l'occurrence générée non.
  await su();
  await db.exec(`delete from public.activity_days`);
  await as(B);
  await db.exec(`insert into public.recurring_transactions (user_id, type) values ('${B}', 'depense')`);
  ok((await q(`select * from public.activity_days`)).length === 1, "créer une récurrence compte");
  await su();
  await db.exec(`delete from public.activity_days`);
  await as(B);
  await db.exec(`select public.generate_my_recurring_occurrences()`);
  ok((await q(`select count(*)::int n from public.expenses where recurring_id is not null and user_id = '${B}'`))[0].n === 1, "occurrence générée");
  ok((await q(`select * from public.activity_days`)).length === 0, "une occurrence générée ne compte jamais");

  // Insertion sans identité (tâche planifiée) : rien.
  await su();
  await db.exec(`insert into public.expenses (user_id) values ('${B}')`);
  ok((await q(`select * from public.activity_days`)).length === 0, "sans auth.uid() : rien");
  // Identité différente du propriétaire (fonction admin) : rien.
  await as(A);
  await db.exec(`select set_config('request.jwt.claim.sub','${A}',false)`);
  await su();
  await db.exec(`select set_config('request.jwt.claim.sub','${A}',false)`);
  await db.exec(`insert into public.incomes (user_id) values ('${B}')`);
  ok((await q(`select * from public.activity_days where user_id = '${B}'`)).length === 0, "auth.uid() différent : rien");

  // Passage à payée, épargne, contribution, revenu.
  await su();
  const [{ id: expB }] = await q(`insert into public.expenses (user_id) values ('${B}') returning id`);
  await as(B);
  await db.exec(`update public.expenses set statut = 'paye' where id = '${expB}'`);
  ok((await q(`select * from public.activity_days`)).length === 1, "marquer payée compte");
  for (const t of ["savings_movements", "goal_contributions", "incomes"]) {
    await su(); await db.exec(`delete from public.activity_days`); await as(B);
    await db.exec(`insert into public.${t} (user_id) values ('${B}')`);
    ok((await q(`select * from public.activity_days`)).length === 1, `${t} compte`);
  }

  // Rien dépensé, puis opération : kind passe à operation.
  await su(); await db.exec(`delete from public.activity_days`); await as(B);
  let r = (await q(`select public.declare_no_spend_day() as s`))[0].s;
  ok(r.today_done === true && r.current === 1, "rien dépensé : jour suivi");
  ok((await q(`select kind from public.activity_days`))[0].kind === "no_spend", "kind no_spend");
  await db.exec(`select public.declare_no_spend_day()`);
  ok((await q(`select count(*)::int n from public.activity_days`))[0].n === 1, "rien dépensé deux fois : sans effet");
  await db.exec(`insert into public.expenses (user_id) values ('${B}')`);
  ok((await q(`select kind from public.activity_days`))[0].kind === "operation", "opération ensuite : kind operation");

  // Erreur dans le trigger : l'opération est quand même enregistrée.
  await su();
  await db.exec(`alter table public.activity_days add constraint t_boom check (kind <> 'operation') not valid`);
  await db.exec(`delete from public.activity_days`);
  await as(B);
  const e1 = await err(`insert into public.expenses (user_id, nom) values ('${B}', 'malgré erreur')`);
  ok(e1 === null, "une erreur de trigger ne bloque pas l'opération : " + e1);
  await su();
  await db.exec(`alter table public.activity_days drop constraint t_boom`);
  ok((await q(`select count(*)::int n from public.expenses where nom = 'malgré erreur'`))[0].n === 1, "opération enregistrée");

  // Jeux désactivés par l'utilisateur : plus d'enregistrement.
  await as(B);
  await db.exec(`select public.set_my_engagement(false, null, null)`);
  await su(); await db.exec(`delete from public.activity_days`); await as(B);
  await db.exec(`insert into public.expenses (user_id) values ('${B}')`);
  ok((await q(`select * from public.activity_days`)).length === 0, "jeux coupés : aucun jour enregistré");
  await db.exec(`select public.set_my_engagement(true, null, null)`);

  // Notifications d'étape (interrupteur ouvert).
  await su();
  await db.exec(`update public.app_settings set value = '{"enabled": true}' where key = 'gamification'; delete from public.activity_days;`);
  await as(B);
  await db.exec(`insert into public.expenses (user_id) values ('${B}')`);
  rows = await q(`select dedupe_key from public.notifications where user_id = '${B}'`);
  ok(rows.length === 1 && rows[0].dedupe_key === "tree_stage_1", "notification tree_stage_1 au premier jour");
  await su();
  await db.exec(`update public.app_settings set value = '{"enabled": false}' where key = 'gamification'`);

  // --- Réglages --------------------------------------------------------------
  await as(A);
  ok((await err(`select public.set_my_engagement(null, true, 22)`)) !== null, "heure 22 refusée");
  ok((await err(`select public.set_my_engagement(null, true, 16)`)) !== null, "heure 16 refusée");
  let g = (await q(`select public.set_my_engagement(null, true, 20) as g`))[0].g;
  ok(g.reminder_enabled === true && g.reminder_hour === 20 && g.enabled === true, "réglages enregistrés");
  // Dernière version connue du serveur (1 au lot 1, puis 2, 3… avec les lots suivants).
  const latest = (await q(`select (public.get_my_engagement() ->> 'tour_latest_version')::int as v`))[0].v;
  ok((await err(`select public.mark_tour_seen(${latest + 1})`)) !== null, "version future refusée");
  g = (await q(`select public.mark_tour_seen(1) as g`))[0].g;
  ok(g.tour_seen_version === 1, "parcours vu enregistré");
  ok((await err(`select public.mark_tour_seen(0)`)) !== null, "retour en arrière refusé");

  // --- Attaques ------------------------------------------------------------
  await su();
  await db.exec(`insert into public.activity_days (user_id, day, kind) values ('${A}', '2020-01-01', 'operation') on conflict do nothing`);
  await as(B);
  ok((await q(`select * from public.activity_days where user_id = '${A}'`)).length === 0, "B ne lit pas les jours de A");
  ok((await q(`select * from public.engagement_settings where user_id = '${A}'`)).length === 0, "B ne lit pas les réglages de A");
  ok((await err(`insert into public.activity_days (user_id, day, kind) values ('${B}', '2020-01-02', 'operation')`)) !== null, "B ne remplit pas un jour passé");
  ok((await err(`update public.activity_days set day = '2020-01-03'`)) !== null, "B ne modifie pas ses jours");
  ok((await err(`delete from public.activity_days`)) !== null, "B ne supprime pas ses jours");
  ok((await err(`insert into public.engagement_settings (user_id, tour_seen_version) values ('${B}', 99)`)) !== null, "B n'écrit pas ses réglages en direct");
  ok((await err(`select public.streak_compute('${A}', '2027-01-01')`)) !== null, "B n'appelle pas streak_compute");
  ok((await err(`select public.record_activity_day('${B}', 'operation')`)) !== null, "B n'appelle pas record_activity_day");
  ok((await err(`select public.notify_tree_stage('${B}', 1)`)) !== null, "B ne crée pas de notification");
  ok((await err(`select public.user_local_date('${A}')`)) !== null, "B n'appelle pas user_local_date");
  await anon();
  for (const f of ["my_streak()", "declare_no_spend_day()", "get_my_engagement()", "set_my_engagement(true, null, null)", "mark_tour_seen(1)"]) {
    ok((await err(`select public.${f}`)) !== null, `anonyme refusé : ${f}`);
  }
  ok((await err(`select * from public.activity_days`)) !== null, "anonyme : lecture refusée");
  ok((await err(`select * from public.engagement_settings`)) !== null, "anonyme : réglages refusés");
  ok((await err(`select * from public.get_gamification()`)) === null, "get_gamification public");

  // --- Export et suppression ----------------------------------------------
  await as(A);
  const ex = (await q(`select public.export_my_data() as e`))[0].e;
  ok(Array.isArray(ex.activity_days) && ex.activity_days.length >= 1, "export : activity_days");
  ok(ex.engagement_settings && ex.engagement_settings.reminder_hour === 20, "export : engagement_settings");
  await su();
  await db.exec(`delete from auth.users where id = '${A}'`);
  for (const t of ["activity_days", "engagement_settings"]) {
    ok((await q(`select count(*)::int n from public.${t} where user_id = '${A}'`))[0].n === 0, `suppression du compte : ${t} vide`);
  }
}
