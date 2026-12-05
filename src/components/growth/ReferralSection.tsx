import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useGrowthOverview } from "@/hooks/useGrowth";
import { referralLink } from "@/lib/referral";

/**
 * Parrainage dans les Paramètres : lien personnel, partage et compteurs.
 * Un mois est offert au parrain quand un filleul passe à une formule
 * payante ; il s'ajoute au prochain renouvellement.
 */
export function ReferralSection() {
  const { data, isLoading, isError } = useGrowthOverview();
  const [copied, setCopied] = useState(false);

  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement de votre lien…</p>;
  if (isError || !data) {
    return <p className="text-sm text-muted-foreground">Votre lien de parrainage est momentanément indisponible.</p>;
  }

  const link = referralLink(data.referralCode);
  const shareText = `Je suis mon budget avec Iwadu Cash. Inscris-toi avec mon lien : ${link}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const stats = [
    { label: "Inscrits", value: data.signedUp },
    { label: "Passés payants", value: data.converted },
    { label: "Mois offerts à venir", value: data.pendingFreeMonths },
  ];

  return (
    <div
      className="p-4 rounded-lg border flex flex-col gap-3"
      style={{ borderColor: "rgba(16,185,129,0.15)", background: "rgba(16,185,129,0.02)" }}
    >
      <div className="flex items-start gap-3">
        <Icon i="gift" size={20} style={{ color: "var(--color-primary)" }} />
        <p className="text-xs text-muted-foreground leading-relaxed">
          Partagez votre lien. Quand une personne inscrite avec ce lien passe à une formule payante, vous recevez{" "}
          <strong className="text-foreground">un mois offert</strong>, ajouté à votre prochain renouvellement.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          readOnly
          value={link}
          aria-label="Votre lien de parrainage"
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-xs text-foreground bg-transparent"
          style={{ borderColor: "rgba(16,185,129,0.25)" }}
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={copy}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white"
            style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
          >
            <Icon i={copied ? "check" : "copy"} size={14} className="text-white" />
            {copied ? "Copié" : "Copier"}
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold text-foreground"
            style={{ borderColor: "rgba(16,185,129,0.25)" }}
          >
            <Icon i="message-circle" size={14} />
            WhatsApp
          </a>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Code : <span className="font-mono font-semibold text-foreground">{data.referralCode}</span>
      </p>

      <div className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg p-2 text-center" style={{ background: "rgba(16,185,129,0.06)" }}>
            <p className="text-base font-semibold text-foreground">{s.value}</p>
            <p className="text-[11px] leading-tight text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
