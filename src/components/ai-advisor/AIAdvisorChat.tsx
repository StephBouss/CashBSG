import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { useAiMessages, sendAdvisorMessage } from "@/hooks/useAiMessages";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useAiUsageStatus, quotaBlock } from "@/hooks/useAiUsage";
import { effectivePlan } from "@/lib/plan";

// Formules sans palier supérieur commercialisé : pas d'invitation à monter en gamme.
const TOP_PLANS = new Set(["pro", "duo", "business"]);

const timeFormatter = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

export function AIAdvisorChat() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const { data: messages = [] } = useAiMessages();
  const { data: usage } = useAiUsageStatus();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Grille v2 — compteurs lus depuis le journal ai_usage (même source que
  // la vérification serveur) : supprimer des messages ne rend aucun quota.
  const plan = profile ? effectivePlan(profile.plan, profile.planExpiresAt) : "free";
  const canUpgrade = !TOP_PLANS.has(plan);
  const block = quotaBlock(usage);
  const quotaReached = block !== null;
  const monthRemaining = usage?.monthLimit != null ? Math.max(0, usage.monthLimit - usage.monthUsed) : null;
  const dayRemaining = usage?.dayLimit != null ? Math.max(0, usage.dayLimit - usage.dayUsed) : null;
  const weekRemaining = usage?.weekLimit != null ? Math.max(0, usage.weekLimit - usage.weekUsed) : null;
  const plural = (n: number) => (n > 1 ? "s" : "");
  const counterText = !usage
    ? "Votre conseiller financier"
    : block
    ? block.reason === "day"
      ? "Limite du jour atteinte"
      : block.reason === "week"
      ? "Limite de la semaine atteinte · retour lundi"
      : "Limite du mois atteinte"
    : weekRemaining != null
    ? `Phase de test : ${weekRemaining} question${plural(weekRemaining)} restante${plural(weekRemaining)} cette semaine`
    : monthRemaining == null
      ? "Questions illimitées"
      : `${monthRemaining} question${plural(monthRemaining)} restante${plural(monthRemaining)} ce mois-ci` +
        (dayRemaining != null && dayRemaining < monthRemaining ? ` · ${dayRemaining} aujourd'hui` : "");

  const onSend = async () => {
    const message = input.trim();
    if (!message || sending || quotaReached) return;

    setInput("");
    setSending(true);
    setError(null);

    try {
      await sendAdvisorMessage(message);
      queryClient.invalidateQueries({ queryKey: ["ai-messages", user?.id] });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      queryClient.invalidateQueries({ queryKey: ["ai-usage-status", user?.id] });
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b" style={{ borderColor: "rgba(0,0,0,0.08)" }}>
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-xl"
            style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))", color: "white" }}
          >
            ✨
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Iwadu</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {counterText}
            </p>
          </div>
        </div>
      </div>

      {/* Chat messages */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-4">
        {messages.length === 0 && (
          <p className="text-sm text-muted-foreground text-center mt-8">
            Posez une question sur vos finances pour commencer la conversation.
          </p>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className="flex" style={{ justifyContent: msg.role === "user" ? "flex-end" : "flex-start" }}>
            {/* 90% sur mobile (les réponses longues n'ont pas la place de respirer
             * sur un écran étroit à 65%), resserré progressivement sur grand écran. */}
            <div className="max-w-[90%] sm:max-w-[75%] lg:max-w-[65%]">
              <div
                className="px-4 py-3 rounded-lg"
                style={{
                  background: msg.role === "user" ? "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" : "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)",
                  color: msg.role === "user" ? "white" : "var(--color-ink)",
                  border: msg.role === "assistant" ? "1px solid rgba(0,0,0,0.08)" : "none",
                  whiteSpace: "pre-wrap",
                  wordWrap: "break-word",
                }}
              >
                <p className="text-sm leading-relaxed">{msg.content}</p>
              </div>
              <p
                className="text-xs mt-1.5"
                style={{ color: "rgba(0,0,0,0.5)", textAlign: msg.role === "user" ? "right" : "left" }}
              >
                {timeFormatter.format(new Date(msg.createdAt))}
              </p>
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div
              className="px-4 py-3 rounded-lg text-sm text-muted-foreground"
              style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", border: "1px solid rgba(0,0,0,0.08)" }}
            >
              Le conseiller réfléchit…
            </div>
          </div>
        )}
      </div>

      {/* Input area */}
      <div className="px-4 sm:px-6 py-4 border-t" style={{ borderColor: "rgba(0,0,0,0.08)" }}>
        {error && <p className="text-xs text-danger mb-2">{error}</p>}
        {block && (
          <p className="text-xs mb-2" style={{ color: "#EF4444" }}>
            {block.reason === "day"
              ? `Vous avez posé vos ${block.limit} questions du jour. Elles reviennent demain.`
              : block.reason === "week"
              ? `Pendant la phase de test, vous avez droit à ${block.limit} questions par semaine. Elles reviennent lundi.`
              : `Vous avez utilisé vos ${block.limit} questions de ce mois-ci. Votre quota se renouvelle le 1er du mois.`}
            {canUpgrade && block.reason !== "week" && (
              <>
                {" "}
                <Link to="/app/mise-a-niveau" className="underline font-medium">
                  Passer à une formule supérieure
                </Link>
              </>
            )}
          </p>
        )}
        <div
          className="flex items-center gap-3 px-4 py-3 rounded-lg"
          style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", border: "1px solid rgba(0,0,0,0.08)" }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSend()}
            placeholder="Posez une question..."
            maxLength={4000}
            disabled={sending || quotaReached}
            style={{ flex: 1, background: "transparent", border: "none", outline: "none", fontSize: "14px", color: "var(--color-ink)" }}
          />
          <button
            onClick={onSend}
            disabled={sending || quotaReached || !input.trim()}
            className="flex-shrink-0 p-2 rounded-lg disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))", color: "white" }}
          >
            <Icon i="send" size={16} className="text-white" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground mt-2 text-center">
          Les réponses d'Iwadu sont fournies à titre informatif et ne constituent pas un conseil financier. L'IA peut
          faire des erreurs — vérifiez les informations importantes.
        </p>
      </div>
    </div>
  );
}
