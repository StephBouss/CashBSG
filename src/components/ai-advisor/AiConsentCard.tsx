import { useState } from "react";
import { Link } from "react-router-dom";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { useSetAiConsent } from "@/hooks/useProfile";

/**
 * Consentement exprès à l'envoi de données vers l'assistant IA (DeepSeek, en
 * Chine). Case à cocher distincte de l'acceptation des CGU (loi n°001/2011
 * modifiée, art. 72 et 173) ; retirable à tout moment dans « Paramètres ».
 */
export function AiConsentCard({ compact = false }: { compact?: boolean }) {
  const [checked, setChecked] = useState(false);
  const setConsent = useSetAiConsent();

  return (
    <GlassCard className={compact ? "p-4" : "p-5 sm:p-6"}>
      <div className="flex items-start gap-3">
        <div
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full"
          style={{ background: "rgba(16,185,129,0.12)" }}
        >
          <Icon i="shield" size={18} style={{ color: "var(--color-primary)" }} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-foreground">Activer l&apos;assistant IA</h2>
          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
            Pour vous répondre, Iwadu envoie à notre prestataire d&apos;IA, <strong>DeepSeek</strong>, situé en{" "}
            <strong>Chine</strong> : vos questions, les 10 derniers messages de la conversation et un résumé chiffré
            de votre budget (totaux, principaux postes de dépenses, objectifs). Ni votre nom, ni votre email, ni le
            libellé de vos transactions ne sont envoyés.
          </p>
          {!compact && (
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
              Il s&apos;agit d&apos;un transfert de données hors du Gabon. L&apos;assistant est facultatif : sans votre
              accord, rien n&apos;est envoyé. Vous pouvez retirer votre accord à tout
              moment dans « Paramètres ».
            </p>
          )}

          <label className="flex items-start gap-2.5 mt-4 cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 flex-shrink-0 accent-[var(--color-primary)]"
            />
            <span className="text-sm text-foreground leading-snug">
              J&apos;accepte que ces données soient envoyées à DeepSeek, en Chine, pour utiliser l&apos;assistant
              IA.
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button
              type="button"
              disabled={!checked || setConsent.isPending}
              onClick={() => setConsent.mutate(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
            >
              {setConsent.isPending ? "Activation…" : "Activer l'assistant"}
            </button>
            <Link to="/confidentialite" className="text-xs underline text-muted-foreground">
              Politique de confidentialité
            </Link>
          </div>
          {setConsent.isError && (
            <p className="text-sm text-danger mt-2">
              Votre accord n&apos;a pas pu être enregistré. Réessayez dans un instant.
            </p>
          )}
        </div>
      </div>
    </GlassCard>
  );
}
