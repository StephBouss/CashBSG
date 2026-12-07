import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";
import { Link } from "react-router-dom";
import { LEGAL_CONTACT_EMAIL, LEGAL_ENTITY, LEGAL_UPDATED_AT } from "@/lib/legal";

export default function MentionsLegalesPage() {
  const e = LEGAL_ENTITY;
  return (
    <LegalLayout title="Mentions légales" updatedAt={LEGAL_UPDATED_AT}>
      <LegalSection title="Éditeur du site">
        <p>
          Le site et l&apos;application Iwadu Cash sont édités par{" "}
          <strong>
            {e.name}
            {e.legalForm ? `, ${e.legalForm}` : ""}
          </strong>
          , structure établie au {e.country}.
        </p>
        {e.rccm && <p>RCCM : {e.rccm}</p>}
        {e.nif && <p>NIF : {e.nif}</p>}
        {e.address && <p>Siège social : {e.address}</p>}
        <p>
          Responsable de la publication : {e.publicationManager ?? `le représentant légal de ${e.name}`}.
        </p>
        <p>Contact : {LEGAL_CONTACT_EMAIL}</p>
      </LegalSection>

      <LegalSection title="Hébergement">
        <p>
          <strong>Site et application web</strong> : Vercel Inc., États-Unis (vercel.com).
        </p>
        <p>
          <strong>Base de données, authentification et fonctions serveur</strong> : Supabase Inc. (supabase.com),
          sur l&apos;infrastructure d&apos;Amazon Web Services, centre de données situé en Irlande (Union
          européenne).
        </p>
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
          {LEGAL_CONTACT_EMAIL}.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
