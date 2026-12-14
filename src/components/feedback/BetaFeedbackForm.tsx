import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { useSubmitBetaFeedback } from "@/hooks/useBetaFeedback";
import { MARKET_COUNTRIES, marketCountry, paymentMethods, PROFILE_OPTIONS, priceRanges, TOOL_OPTIONS } from "@/lib/betaMarket";

const MAX_TEXT = 4000;

function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-foreground">
        {label}
        {required && <span style={{ color: "#EF4444" }}> *</span>}
      </span>
      {hint && <span className="text-xs text-muted-foreground -mt-1">{hint}</span>}
      {children}
    </div>
  );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className="min-h-[40px] px-3.5 rounded-full text-sm font-medium transition-colors"
      style={
        selected
          ? { background: "#0F5F51", color: "#fff", border: "1px solid #0F5F51" }
          : { background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", color: "var(--color-ink)", border: "1px solid rgba(0,0,0,0.14)" }
      }
    >
      {children}
    </button>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-5 rounded-2xl p-5 sm:p-6" style={{ border: "1px solid rgba(0,0,0,0.08)", background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.55)" }}>
      <legend className="px-2 font-headings font-semibold text-foreground" style={{ fontSize: "17px" }}>
        {title}
      </legend>
      {subtitle && <p className="text-xs text-muted-foreground -mt-3">{subtitle}</p>}
      {children}
    </fieldset>
  );
}

const inputClass = "w-full min-h-[44px] rounded-xl px-3.5 py-2.5 text-sm bg-transparent border text-foreground";
const inputStyle = { borderColor: "rgba(0,0,0,0.16)", background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)" };

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

interface Props {
  defaultName?: string;
  defaultCountry?: string;
}

/**
 * Formulaire d'avis de la phase de test (page publique /avis et /app/avis).
 * La seconde partie (étude de marché) s'adapte au pays : devise des tranches
 * de prix et opérateurs Mobile Money proposés.
 */
export function BetaFeedbackForm({ defaultName = "", defaultCountry = "GA" }: Props) {
  const submit = useSubmitBetaFeedback();
  const [name, setName] = useState(defaultName);
  const [country, setCountry] = useState(defaultCountry || "GA");
  const [impressions, setImpressions] = useState("");
  const [improvements, setImprovements] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [nps, setNps] = useState<number | null>(null);
  const [profile, setProfile] = useState<string | null>(null);
  const [tools, setTools] = useState<string[]>([]);
  const [payments, setPayments] = useState<string[]>([]);
  const [price, setPrice] = useState<string | null>(null);
  const [website, setWebsite] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const market = useMemo(() => marketCountry(country), [country]);
  const ranges = useMemo(() => priceRanges(market.currency), [market.currency]);
  const methods = useMemo(() => paymentMethods(country), [country]);

  const onCountryChange = (code: string) => {
    setCountry(code);
    // Les réponses liées au pays ne valent plus pour le nouveau pays.
    setPrice(null);
    setPayments((prev) => prev.filter((p) => paymentMethods(code).includes(p)));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!name.trim()) return setLocalError("Indiquez votre nom.");
    if (!impressions.trim()) return setLocalError("Dites-nous ce que vous pensez de l'application.");
    submit.mutate({
      name: name.trim(),
      country,
      impressions: impressions.trim(),
      improvements: improvements.trim(),
      rating,
      nps,
      profile,
      currentTools: tools,
      paymentMethods: payments,
      priceRange: price,
      currency: market.currency,
      website,
    });
  };

  if (submit.isSuccess) {
    return (
      <div className="rounded-2xl p-8 text-center flex flex-col items-center gap-3" style={{ border: "1px solid rgba(16,185,129,0.3)", background: "rgba(16,185,129,0.08)" }}>
        <div className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: "rgba(16,185,129,0.15)" }}>
          <Icon i="check-circle" size={28} style={{ color: "#10B981" }} />
        </div>
        <p className="font-headings font-semibold text-foreground" style={{ fontSize: "20px" }}>
          Merci {name.trim().split(" ")[0]} !
        </p>
        <p className="text-sm text-muted-foreground max-w-md">
          Votre avis a bien été envoyé. Chaque retour est lu et nous aide à décider des prochaines améliorations
          d&apos;Iwadu Cash.
        </p>
      </div>
    );
  }

  const error = localError ?? (submit.error as Error | null)?.message ?? null;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <Section title="Vous">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Nom" required>
            <input
              className={inputClass}
              style={inputStyle}
              value={name}
              maxLength={120}
              autoComplete="name"
              onChange={(e) => setName(e.target.value)}
              placeholder="Votre nom ou prénom"
            />
          </Field>
          <Field label="Pays" required>
            <select className={inputClass} style={inputStyle} value={country} onChange={(e) => onCountryChange(e.target.value)}>
              {MARKET_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Section>

      <Section title="Votre avis sur l'application">
        <Field label="Vos impressions" hint="Ce qui vous a plu, surpris ou gêné en utilisant Iwadu Cash." required>
          <textarea
            className={`${inputClass} min-h-[110px]`}
            style={inputStyle}
            value={impressions}
            maxLength={MAX_TEXT}
            onChange={(e) => setImpressions(e.target.value)}
          />
        </Field>
        <Field label="À modifier ou à ajouter" hint="Une fonction qui manque, un écran pas clair, un bug…">
          <textarea
            className={`${inputClass} min-h-[110px]`}
            style={inputStyle}
            value={improvements}
            maxLength={MAX_TEXT}
            onChange={(e) => setImprovements(e.target.value)}
          />
        </Field>
        <Field label="Note globale">
          <div className="flex gap-1.5" role="radiogroup" aria-label="Note sur 5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} sur 5`}
                onClick={() => setRating(n)}
                className="w-11 h-11 rounded-xl flex items-center justify-center transition-transform hover:scale-110"
              >
                <Icon i="star" size={26} style={{ color: rating != null && n <= rating ? "#F59E0B" : "#D1D5DB", fill: rating != null && n <= rating ? "#F59E0B" : "none" }} />
              </button>
            ))}
          </div>
        </Field>
        <Field label="Recommanderiez-vous Iwadu Cash à un proche ?" hint="0 = pas du tout, 10 = sans hésiter">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Recommandation de 0 à 10">
            {Array.from({ length: 11 }, (_, n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={nps === n}
                onClick={() => setNps(n)}
                className="w-10 h-10 rounded-lg text-sm font-semibold transition-colors"
                style={
                  nps === n
                    ? { background: n >= 9 ? "#10B981" : n >= 7 ? "#F59E0B" : "#EF4444", color: "#fff" }
                    : { border: "1px solid rgba(0,0,0,0.14)", color: "var(--color-ink)" }
                }
              >
                {n}
              </button>
            ))}
          </div>
        </Field>
      </Section>

      <Section
        title={`Votre usage ${market.flag}`}
        subtitle={`Quelques questions pour adapter Iwadu Cash à votre pays (${market.label}). Toutes facultatives.`}
      >
        <Field label="Vous êtes…">
          <div className="flex flex-wrap gap-2">
            {PROFILE_OPTIONS.map((p) => (
              <Chip key={p} selected={profile === p} onClick={() => setProfile(profile === p ? null : p)}>
                {p}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Comment suivez-vous votre budget aujourd'hui ?" hint="Plusieurs réponses possibles">
          <div className="flex flex-wrap gap-2">
            {TOOL_OPTIONS.map((t) => (
              <Chip key={t} selected={tools.includes(t)} onClick={() => setTools(toggle(tools, t))}>
                {t}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Comment préféreriez-vous payer un abonnement ?" hint="Plusieurs réponses possibles">
          <div className="flex flex-wrap gap-2">
            {methods.map((m) => (
              <Chip key={m} selected={payments.includes(m)} onClick={() => setPayments(toggle(payments, m))}>
                {m}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Combien paieriez-vous par mois pour Iwadu Cash ?" hint={`Montants en ${market.currency}`}>
          <div className="flex flex-wrap gap-2">
            {ranges.map((r) => (
              <Chip key={r} selected={price === r} onClick={() => setPrice(price === r ? null : r)}>
                {r}
              </Chip>
            ))}
          </div>
        </Field>
      </Section>

      {/* Champ piège : invisible pour un humain, rempli par les robots. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>
          Site web
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>

      {error && (
        <p className="text-sm" role="alert" style={{ color: "#EF4444" }}>
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground max-w-md">
          Vos réponses servent uniquement à améliorer Iwadu Cash et à étudier les besoins par pays. Elles sont
          conservées 12 mois.
        </p>
        <button
          type="submit"
          disabled={submit.isPending}
          className="min-h-[48px] px-7 rounded-xl text-sm font-semibold text-white transition-transform duration-200 hover:scale-105 active:scale-95 disabled:opacity-60 disabled:hover:scale-100"
          style={{ background: "linear-gradient(135deg, #10B981, #059669)", boxShadow: "0 8px 24px rgba(16,185,129,0.3)" }}
        >
          {submit.isPending ? "Envoi…" : "Envoyer mon avis"}
        </button>
      </div>
    </form>
  );
}
