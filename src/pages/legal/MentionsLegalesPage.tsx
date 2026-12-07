import { LegalLayout, LegalProcessorCard, LegalSection } from "@/components/legal/LegalLayout";
import { Icon } from "@/components/ui/Icon";
import { Link } from "react-router-dom";
import { LEGAL_CONTACT_EMAIL, LEGAL_ENTITY, LEGAL_UPDATED_AT, legalProcessor } from "@/lib/legal";
import type { ComponentProps } from "react";

type IconName = ComponentProps<typeof Icon>["i"];

export default function MentionsLegalesPage() {
  const e = LEGAL_ENTITY;
  const facts: { icon: IconName; label: string; value: string }[] = [
    { icon: "briefcase", label: "Raison sociale", value: e.legalForm ? `${e.name} · ${e.legalForm}` : e.name },
    ...(e.rccm ? [{ icon: "file-text" as const, label: "RCCM", value: e.rccm }] : []),
    ...(e.nif ? [{ icon: "file-bar-chart" as const, label: "NIF", value: e.nif }] : []),
    { icon: "map-pin", label: "Siège social", value: e.address ?? e.country },
    { icon: "user", label: "Responsable de la publication", value: e.publicationManager ?? `Le représentant légal de ${e.name}` },
    { icon: "mail", label: "Contact", value: LEGAL_CONTACT_EMAIL },
  ];

  return (
    <LegalLayout
      title="Mentions légales"
      updatedAt={LEGAL_UPDATED_AT}
      icon="info"
      intro="Qui édite Iwadu Cash, qui l'héberge et comment nous joindre : l'essentiel, en toute transparence."
    >
      <LegalSection title="Éditeur du site">
        <p>
          Le site et l&apos;application Iwadu Cash sont édités par <strong>{e.name}</strong>, structure établie au{" "}
          {e.country}.
        </p>
        <dl className="mt-2 grid gap-3 sm:grid-cols-2">
          {facts.map((f) => (
            <div
              key={f.label}
              className="flex items-start gap-3 rounded-xl p-3.5"
              style={{ background: "rgba(15,95,81,0.05)", border: "1px solid rgba(15,95,81,0.12)" }}
            >
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                style={{ background: "rgba(15,95,81,0.12)", color: "var(--color-primary)" }}
              >
                <Icon i={f.icon} size={16} />
              </span>
              <div className="min-w-0">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{f.label}</dt>
                <dd className="font-medium text-foreground break-words">{f.value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </LegalSection>

      <LegalSection title="Hébergement">
        <p>Le service repose sur deux hébergeurs :</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <LegalProcessorCard processor={legalProcessor("vercel")} />
          <LegalProcessorCard processor={legalProcessor("supabase")} />
        </div>
      </LegalSection>

      <LegalSection title="Propriété intellectuelle">
        <p>
          L&apos;ensemble des éléments du site et de l&apos;application Iwadu Cash (textes, logo, charte graphique,
          code source) est la propriété de {e.name} et est protégé par le droit de la propriété intellectuelle.
          Toute reproduction ou représentation, totale ou partielle, sans autorisation préalable écrite, est
          interdite.
        </p>
      </LegalSection>

      <LegalSection title="Données personnelles">
        <p>
          Le traitement des données personnelles des utilisateurs est régi par la loi gabonaise n°001/2011 du 25
          septembre 2011 relative à la protection des données à caractère personnel, modifiée par la loi
          n°025/2023 du 12 juillet 2023. Le détail figure dans la{" "}
          <Link to="/confidentialite" className="underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Nature du service">
        <p>
          Iwadu Cash est un outil de gestion de budget personnel. Les réponses de l&apos;assistant IA sont générées
          automatiquement à partir des données saisies par l&apos;utilisateur et ne constituent en aucun cas un
          conseil financier, comptable, fiscal ou juridique professionnel.
        </p>
      </LegalSection>

      <LegalSection title="Droit applicable">
        <p>
          Les présentes mentions légales sont régies par le droit gabonais. Pour toute question :{" "}
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
