import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { useGamesActive, useSetEngagement } from "@/hooks/useGamification";

/**
 * Paramètres « Habitudes et rappels » : un geste pour activer ou couper les
 * jeux (cartes, enregistrement des jours, rappels). La page Jeux reste
 * accessible pour les réactiver.
 */
export function HabitsSettings() {
  const { engagement } = useGamesActive();
  const setEngagement = useSetEngagement();
  const enabled = engagement?.enabled ?? true;

  return (
    <>
      <div className="flex items-center justify-between gap-3 p-1">
        <div className="min-w-0">
          <p id="habits-toggle-label" className="text-sm font-semibold text-foreground">
            Activer les jeux et la série
          </p>
          <p className="text-xs text-muted-foreground">
            Une fois coupé : plus de cartes de jeu ni d&apos;enregistrement de vos jours. Vos opérations ne sont pas
            touchées.
          </p>
          {setEngagement.isError && (
            <p className="mt-1 text-xs font-semibold" style={{ color: "var(--color-danger)" }}>
              L&apos;enregistrement a échoué. Réessayez.
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-labelledby="habits-toggle-label"
          disabled={!engagement || setEngagement.isPending}
          onClick={() => setEngagement.mutate({ enabled: !enabled })}
          className="relative inline-flex h-11 w-16 flex-shrink-0 items-center rounded-full disabled:opacity-60"
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-1 h-7 rounded-full transition-colors"
            style={{
              background: enabled ? "var(--color-primary)" : "color-mix(in srgb, var(--color-foreground) 20%, transparent)",
            }}
          />
          <span
            aria-hidden="true"
            className="absolute h-5 w-5 rounded-full bg-white shadow transition-transform"
            style={{ left: 8, transform: enabled ? "translateX(24px)" : "none" }}
          />
          <span className="sr-only">{enabled ? "Activé" : "Désactivé"}</span>
        </button>
      </div>
      <Link
        to="/app/jeux"
        className="flex min-h-11 items-center gap-2 p-1 text-sm font-medium"
        style={{ color: "var(--accent-text)" }}
      >
        <Icon i="help-circle" size={16} />
        Comprendre les jeux
      </Link>
    </>
  );
}
