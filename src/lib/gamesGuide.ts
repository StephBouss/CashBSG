import { TREE_STAGES } from "@/lib/baobab";
import { GUESS_CLOSES, GUESS_OPENS } from "@/lib/weeklyGuess";

/**
 * Source unique des textes des jeux : fiches de la page « Jeux et habitudes »,
 * questions fréquentes et étapes du parcours guidé. Les règles chiffrées
 * viennent des mêmes constantes que le jeu, pour que l'explication ne
 * contredise jamais la règle (test : gamesGuide.test.ts compare avec le SQL).
 */

/** Jours de repos par mois calendaire (streak_compute : c_rest_per_month). */
export const REST_DAYS_PER_MONTH = 2;

/** Heure du rappel du soir (engagement_settings.reminder_hour). */
export const REMINDER_HOURS = { min: 17, max: 21, default: 19 } as const;

/** Durée du défi « où part mon argent ? ». */
export const CHALLENGE_DAYS = 7;

export type GameId = "serie" | "baobab" | "defi-7-jours" | "devinez";

export interface GameCard {
  /** Ancre de la fiche : /app/jeux#<id>. */
  id: GameId;
  name: string;
  icon: string;
  objective: string;
  steps: string[];
  benefit: string;
}

const lastStage = TREE_STAGES[TREE_STAGES.length - 1];

/** Fiches dans l'ordre d'affichage (un jeu n'a de fiche qu'à partir du lot qui le livre). */
export const GAME_CARDS: readonly GameCard[] = [
  {
    id: "serie",
    name: "La série",
    icon: "zap",
    objective: "Prendre l'habitude de noter vos dépenses chaque jour.",
    steps: [
      "Notez une opération dans la journée.",
      "Rien dépensé ? Appuyez sur « Rien dépensé aujourd'hui ».",
      `Un empêchement ? Vous avez ${REST_DAYS_PER_MONTH} jours de repos par mois, utilisés automatiquement.`,
    ],
    benefit: "Des chiffres complets, donc un budget fiable.",
  },
  {
    id: "baobab",
    name: "Le baobab",
    icon: "sparkles",
    objective: "Voir vos efforts grandir dans le temps.",
    steps: [
      "Chaque jour suivi le fait grandir.",
      `Il passe par ${TREE_STAGES.length} étapes, de la graine au ${lastStage.name.toLowerCase()}.`,
      "Il ne rétrécit jamais, même si votre série s'arrête.",
    ],
    benefit: "Une preuve visible de votre constance.",
  },
  {
    id: "defi-7-jours",
    name: "Le défi 7 jours",
    icon: "target",
    objective: "Découvrir où part votre argent.",
    steps: [
      "Lancez le défi.",
      `Notez chaque dépense dans le tracker pendant ${CHALLENGE_DAYS} jours.`,
      `Le ${CHALLENGE_DAYS}e jour, recevez votre bilan. Il est préparé par l'assistant Iwadu : votre accord vous sera demandé avant.`,
    ],
    benefit: "Vos principaux postes de dépenses, expliqués simplement.",
  },
  {
    id: "devinez",
    name: "Devinez votre semaine",
    icon: "help-circle",
    objective: "Comparer ce que vous croyez dépenser et la réalité.",
    steps: [
      `Du ${GUESS_OPENS.weekday} ${GUESS_OPENS.hour} h au ${GUESS_CLOSES.weekday} soir, une question vous attend.`,
      "Estimez votre dépense.",
      "Découvrez le vrai montant.",
    ],
    benefit: "Repérer les dépenses qui passent inaperçues.",
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const GAMES_FAQ: readonly FaqItem[] = [
  {
    question: "Que se passe-t-il si je manque un jour ?",
    answer: "Un jour de repos est utilisé s'il vous en reste. Sinon la série repart, mais votre baobab garde tout.",
  },
  {
    question: "Si je note aujourd'hui une dépense d'hier, est-ce que hier compte ?",
    answer: "La dépense est bien enregistrée à sa date, mais c'est aujourd'hui qui est compté comme suivi.",
  },
  {
    question: "Est-ce que quelqu'un voit mes résultats ?",
    answer: "Aucun autre utilisateur ne voit vos résultats, et il n'y a pas de classement.",
  },
  {
    question: "Est-ce que je gagne de l'argent ?",
    answer: "Non. Ces jeux servent à mieux suivre votre budget.",
  },
  {
    question: "Puis-je tout désactiver ?",
    answer: "Oui, à tout moment, dans les Paramètres. Vos opérations ne sont pas touchées.",
  },
];

export const GAMES_PRINCIPLE =
  "Ici, on récompense votre régularité, jamais vos montants. Dépenser plus ou moins ne change rien à vos jeux : notez tout, simplement.";

export const REST_DAYS_EXPLANATION = `Si vous oubliez un jour, un jour de repos le couvre automatiquement : ${REST_DAYS_PER_MONTH} par mois, renouvelés le 1er.`;

/** Élément mis en avant par une étape du parcours (attribut data-tour). */
export type TourTarget = "add" | "no-spend" | "streak-week" | "streak-tree" | "streak-help" | "weekly-guess";

export interface TourStep {
  id: string;
  /** Version du parcours qui a ajouté l'étape (tour_latest_version côté SQL). */
  version: number;
  /** null : carte centrée. */
  target: TourTarget | null;
  title: string;
  text: string;
  /** Étape retirée quand la journée est déjà suivie (son bouton n'est plus affiché). */
  hiddenWhenDayDone?: boolean;
}

/** Dernière version du parcours connue de l'application. */
export const TOUR_VERSION = 2;

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: "bienvenue",
    version: 1,
    target: null,
    title: "Bienvenue dans vos habitudes",
    text: "30 secondes par jour suffisent pour savoir où va votre argent. On vous montre ?",
  },
  {
    id: "ajout",
    version: 1,
    target: "add",
    title: "Notez au fil de la journée",
    text: "Chaque dépense notée remplit votre journée, même la plus petite.",
  },
  {
    id: "rien-depense",
    version: 1,
    target: "no-spend",
    title: "Une journée sans dépense compte aussi",
    text: "Un appui ici, et votre journée est notée.",
    hiddenWhenDayDone: true,
  },
  {
    id: "serie",
    version: 1,
    target: "streak-week",
    title: "Votre série",
    text: `Elle compte vos jours suivis. Vous avez ${REST_DAYS_PER_MONTH} jours de repos par mois en cas d'oubli.`,
  },
  {
    id: "baobab",
    version: 1,
    target: "streak-tree",
    title: "Votre baobab",
    text: "Il grandit à chaque jour suivi et ne rétrécit jamais.",
  },
  {
    id: "aide",
    version: 1,
    target: "streak-help",
    title: "Besoin d'un rappel ?",
    text: "L'objectif de chaque jeu est expliqué ici, à tout moment.",
  },
  {
    id: "devinez",
    version: 2,
    // La carte n'apparaît que pendant le jeu : sinon, carte centrée.
    target: "weekly-guess",
    title: "Devinez votre semaine",
    text: `Chaque ${GUESS_OPENS.weekday} à ${GUESS_OPENS.hour} h, estimez une dépense de la semaine et découvrez le vrai montant.`,
  },
];
