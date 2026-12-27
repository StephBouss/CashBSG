import { LegalLayout, LegalProcessorCard, LegalSection, type LegalHighlight } from "@/components/legal/LegalLayout";
import {
  APDPVP,
  APDPVP_STATUS,
  LEGAL_CONTACT_EMAIL,
  LEGAL_ENTITY,
  LEGAL_PROCESSORS,
  PRIVACY_UPDATED_AT,
} from "@/lib/legal";

// Chaque point reprend un engagement détaillé plus bas dans la politique.
const HIGHLIGHTS: LegalHighlight[] = [
  { icon: "lock", title: "Jamais revendues", text: "Vos données ne sont ni vendues, ni louées, ni utilisées pour du profilage." },
  { icon: "eye-off", title: "Zéro publicité", text: "Aucun cookie publicitaire ni outil de mesure d'audience tiers." },
  { icon: "download", title: "Export libre", text: "Toutes vos données en JSON et CSV, depuis « Paramètres »." },
  { icon: "trash-2", title: "Suppression définitive", text: "Votre compte et ses données effacés en quelques clics." },
];

export default function PolitiqueConfidentialitePage() {
  const e = LEGAL_ENTITY;
  const declared = APDPVP_STATUS.declarationReceipt !== null;
  const authorizations = APDPVP_STATUS.transferAuthorizations;
  return (
    <LegalLayout
      title="Politique de confidentialité"
      updatedAt={PRIVACY_UPDATED_AT}
      icon="shield"
      intro="Ce que nous collectons, pourquoi, avec qui, et comment vous gardez la main sur vos données."
      highlights={HIGHLIGHTS}
    >
      <LegalSection title="1. Responsable du traitement et cadre légal">
        <p>
          Le responsable du traitement des données personnelles collectées par Iwadu Cash est{" "}
          <strong>{e.name}</strong>
          {e.legalForm ? ` (${e.legalForm})` : ""}
          {e.address ? `, ${e.address}` : `, ${e.country}`}. Contact : {LEGAL_CONTACT_EMAIL}.
        </p>
        <p>
          Ces traitements sont soumis à la loi gabonaise n°001/2011 du 25 septembre 2011 relative à la protection
          des données à caractère personnel, modifiée par la loi n°025/2023 du 12 juillet 2023, sous le contrôle de
          l&apos;{APDPVP.name}.
        </p>
      </LegalSection>

      <LegalSection title="2. Données collectées">
        <ul className="list-disc list-inside flex flex-col gap-1">
          <li>
            Données de compte : adresse email, mot de passe (stocké uniquement sous forme chiffrée), prénom et nom
            (saisis, ou transmis par Google en cas de connexion avec Google, puis modifiables), pays, numéro de
            téléphone (WhatsApp de préférence), date et heure d&apos;acceptation des CGU et de la présente
            politique, préférences (langue, devise, fuseau horaire, thème). En cas de connexion avec Google, la
            photo de profil Google peut s&apos;afficher dans l&apos;application ; elle n&apos;est pas enregistrée
            par Iwadu Cash.
          </li>
          <li>
            Données financières que vous saisissez : revenus, dépenses, catégories, objectifs, comptes
            d&apos;épargne et d&apos;investissement, et leurs mouvements.
          </li>
          <li>
            Abonnement et paiements : formule, date d&apos;expiration, demandes de changement de formule, et pour
            chaque paiement en ligne la formule, la durée, le montant, le statut, les dates et les références de
            transaction fournies par SasPay.
          </li>
          <li>
            Historique de vos échanges avec l&apos;assistant IA, vos Bilans Iwadu mensuels, et un journal
            d&apos;utilisation de l&apos;IA (date et type de chaque demande, volume de texte traité, coût) qui sert à
            appliquer les limites de votre formule et à maîtriser nos coûts.
          </li>
          <li>Notifications générées par l&apos;application (rappels de factures, échéances, défi 7 jours).</li>
          <li>
            Parrainage : votre code personnel, le lien entre un parrain et ses filleuls, et les mois offerts. Un
            parrain ne voit que des compteurs (inscrits, passés payants), jamais l&apos;identité ni les données de
            ses filleuls.
          </li>
          <li>
            Défi « 7 jours : où part mon argent ? » : date de début et bilan généré. Seuls les totaux par catégorie
            des dépenses notées pendant le défi sont transmis à l&apos;assistant IA.
          </li>
          <li>
            Jeux et habitudes (série, baobab) : pour chaque jour où vous utilisez l&apos;application, la date et le
            type d&apos;action (opération notée ou « Rien dépensé aujourd&apos;hui »), jamais le montant ; vos
            réglages (jeux activés ou non, rappel du soir et son heure, version du parcours guidé déjà vue) ; pour
            le jeu « Devinez votre semaine », la catégorie posée, votre estimation et le montant réel calculé au
            moment de votre réponse. Ces données servent uniquement à faire fonctionner ces jeux, ne sont visibles par aucun autre
            utilisateur, et sont supprimées avec votre compte. Vous pouvez couper les jeux à tout moment dans
            « Paramètres ».
          </li>
          <li>
            Avis de la phase de test, si vous remplissez le formulaire « Donner mon avis » : nom, pays, vos
            impressions et suggestions, vos notes, et vos réponses facultatives (profil, outils de budget, moyens de
            paiement préférés, prix acceptable). Ils servent uniquement à améliorer Iwadu Cash et à étudier les
            besoins par pays. Sans compte, une empreinte chiffrée de votre adresse IP, renouvelée chaque jour, sert
            seulement à limiter les envois abusifs.
          </li>
          <li>
            Rapports d&apos;erreur techniques (message d&apos;erreur, page concernée, navigateur), utilisés
            uniquement pour corriger les anomalies.
          </li>
          <li>
            Données techniques de connexion (adresse IP, journaux) traitées par nos hébergeurs pour assurer la
            sécurité et le fonctionnement du service.
          </li>
        </ul>
        <p>
          Iwadu Cash est réservé aux personnes âgées d&apos;au moins 18 ans et ne collecte pas sciemment de données
          concernant des mineurs. Le compte d&apos;une personne mineure peut être supprimé avec ses données.
        </p>
        <p>
          Iwadu Cash ne vous demande ni pièce d&apos;identité, ni coordonnées bancaires, ni données sensibles au
          sens de la loi. Lors d&apos;un paiement, votre numéro Mobile Money est saisi sur la page de paiement de
          SasPay : Iwadu Cash ne le conserve pas.
        </p>
      </LegalSection>

      <LegalSection title="3. Finalités et base légale">
        <p>
          Ces données servent uniquement à fournir le service que vous avez demandé en créant votre compte (calculs
          de budget, rapports, rappels, assistant IA, gestion de votre formule), à en assurer la sécurité et à en
          corriger les anomalies. Elles ne sont ni vendues, ni louées, ni utilisées à des fins publicitaires ou de
          profilage commercial.
        </p>
        <p>
          <strong>Prénom, nom, pays et téléphone.</strong> Votre prénom personnalise l&apos;application, votre pays
          adapte l&apos;indicatif téléphonique et l&apos;affichage local, et votre numéro de téléphone sert
          uniquement à vous envoyer des rappels d&apos;échéance et à vous assister lorsque vous nous sollicitez. Ce
          numéro n&apos;est jamais partagé avec des tiers, jamais vendu et jamais utilisé à des fins publicitaires.
          La date d&apos;acceptation des CGU est conservée comme preuve de votre accord. Ces informations sont
          modifiables à tout moment dans « Paramètres » et supprimées avec votre compte.
        </p>
        <p>
          L&apos;assistant IA repose sur votre consentement exprès : il ne fonctionne qu&apos;après que vous avez coché
          la case prévue à cet effet sur la page « Iwadu ». La date de votre accord est enregistrée. Vous pouvez le
          retirer à tout moment depuis « Paramètres », rubrique « Mes données » : plus aucune donnée n&apos;est alors
          envoyée à l&apos;assistant, sans effet sur le reste du service.
        </p>
      </LegalSection>

      <LegalSection title="4. Destinataires et sous-traitants">
        <p>
          Seuls {e.name} et, pour les besoins de l&apos;administration du service, les administrateurs habilités
          d&apos;Iwadu Cash ont accès à vos données. Les prestataires techniques suivants les traitent pour notre
          compte :
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {LEGAL_PROCESSORS.map((p) => (
            <LegalProcessorCard key={p.key} processor={p} />
          ))}
        </div>
        <p>
          <strong>Ce que reçoit l&apos;assistant IA (DeepSeek).</strong> Il n&apos;intervient que lorsque vous lui
          posez une question ou quand vous ouvrez la page « Iwadu », qui prépare une fois par mois votre Bilan Iwadu
          du mois écoulé. Lui sont transmis : votre question et les 10 derniers messages de la conversation (pour une
          question), et un résumé chiffré du mois concerné (totaux, principaux postes de dépenses, objectifs
          d&apos;épargne). Ni votre nom, ni votre email, ni votre identifiant, ni le libellé de vos transactions ne
          lui sont transmis.
        </p>
        <p>
          <strong>Ce que reçoit le service de paiement (SasPay).</strong> Il n&apos;intervient que lorsque vous
          payez une formule. Lui sont transmis : votre nom (ou, à défaut, la partie de votre email située avant
          « @ »), votre email, votre pays, le montant et la formule payée, et une référence interne du paiement.
          Aucune de vos données financières saisies dans Iwadu Cash ne lui est transmise. Le paiement lui-même
          (numéro Mobile Money, validation) se fait sur la page de SasPay, selon sa propre politique de
          confidentialité.
        </p>
        <p>
          <strong>Ce que reçoit le service d&apos;envoi d&apos;emails (Resend).</strong> Il n&apos;intervient que
          lorsqu&apos;un email vous est envoyé, par exemple la confirmation d&apos;un paiement. Lui sont transmis :
          votre email, votre nom, et le contenu du message (formule, montant, date de fin d&apos;accès). Aucune de
          vos données financières saisies dans Iwadu Cash ne lui est transmise.
        </p>
      </LegalSection>

      <LegalSection title="5. Transferts hors du Gabon">
        <p>
          L&apos;utilisation de ces prestataires implique un transfert de données vers l&apos;Union européenne, les
          États-Unis, Singapour (siège de Supabase Pte. Ltd., qui opère l&apos;hébergement de la base de données)
          et, pour l&apos;assistant IA, la Chine. Conformément à l&apos;article 171 de la loi
          n°001/2011 modifiée, ces transferts sont soumis à l&apos;autorisation de l&apos;APDPVP.{" "}
          {declared ? (
            <>
              Le traitement a été déclaré à l&apos;APDPVP (récépissé n°{APDPVP_STATUS.declarationReceipt})
              {authorizations.length > 0
                ? `, et les transferts ont été autorisés : ${authorizations
                    .map((a) => `${a.country} (réf. ${a.reference})`)
                    .join(", ")}`
                : ""}
              .
            </>
          ) : (
            <>
              Le traitement est en cours de déclaration auprès de l&apos;APDPVP, et les transferts vers
              l&apos;Irlande et Singapour (Supabase), les États-Unis (Vercel, Google, Resend) et la Chine (DeepSeek) font
              l&apos;objet
              de demandes d&apos;autorisation en cours.
            </>
          )}{" "}
          Lors d&apos;un paiement, les données transmises à SasPay sont traitées par Payix LLC, société enregistrée
          au Bénin et aux États-Unis.
          L&apos;assistant IA est facultatif : le transfert vers la Chine n&apos;a lieu qu&apos;avec votre consentement
          exprès (article 173 de la même loi).
          Sans cet accord, aucune donnée n&apos;est envoyée à DeepSeek.
        </p>
      </LegalSection>

      <LegalSection title="6. Sécurité">
        <p>
          Les échanges sont chiffrés (HTTPS). L&apos;accès aux données exige une authentification, et des règles
          de sécurité appliquées directement par la base de données (Row Level Security) limitent chaque
          utilisateur à ses propres données. Aucune mesure n&apos;offrant une sécurité absolue, {e.name} vous
          informera dans les meilleurs délais en cas de violation de données susceptible de vous affecter.
        </p>
      </LegalSection>

      <LegalSection title="7. Durées de conservation">
        <ul className="list-disc list-inside flex flex-col gap-1">
          <li>Données de compte, financières et historique IA : tant que votre compte existe.</li>
          <li>Rapports d&apos;erreur techniques : 30 jours, puis suppression automatique.</li>
          <li>Avis de la phase de test : 12 mois à compter de leur envoi.</li>
          <li>
            Paiements en ligne : 10 ans, durée de conservation des pièces comptables (Acte uniforme OHADA relatif
            au droit comptable). Ils sont conservés même après la suppression de votre compte, mais détachés de
            celui-ci : formule, durée, montant, statut, dates et références de transaction SasPay, sans votre nom
            ni votre email.
          </li>
          <li>
            À la suppression de votre compte : effacement définitif de votre compte et de toutes les autres
            données associées. Seule une trace minimale de la suppression (date, identifiant technique) est
            conservée pour preuve.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="8. Vos droits">
        <p>
          Vous disposez d&apos;un droit d&apos;information, d&apos;accès, de rectification, d&apos;effacement et
          d&apos;opposition au traitement de vos données, ainsi que du droit de récupérer vos données.
        </p>
        <ul className="list-disc list-inside flex flex-col gap-1">
          <li>Rectification : directement depuis la page « Paramètres ».</li>
          <li>Effacement : suppression définitive du compte depuis « Paramètres », rubrique « Zone dangereuse ».</li>
          <li>
            Accès et portabilité : bouton « Exporter mes données » dans « Paramètres » (toutes vos données au
            format JSON et vos transactions au format CSV).
          </li>
          <li>
            Opposition ou toute autre demande : en écrivant à {LEGAL_CONTACT_EMAIL}. Une réponse vous est apportée dans
            un délai d&apos;un mois.
          </li>
        </ul>
        <p>
          Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir l&apos;APDPVP :{" "}
          <a href={APDPVP.website} target="_blank" rel="noreferrer" className="underline">
            {APDPVP.website.replace("https://", "")}
          </a>
          , {APDPVP.email}, {APDPVP.postal}.
        </p>
      </LegalSection>

      <LegalSection title="9. Cookies et stockage local">
        <p>
          Iwadu Cash utilise uniquement le stockage local du navigateur strictement nécessaire au fonctionnement
          du service (maintien de votre session, préférences d&apos;affichage, code de parrainage du lien
          d&apos;inscription, conservé au plus 30 jours). Aucun cookie publicitaire ni outil
          de mesure d&apos;audience tiers n&apos;est utilisé.
        </p>
      </LegalSection>

      <LegalSection title="10. Modifications">
        <p>
          Cette politique peut évoluer. En cas de modification importante, vous en serez informé dans
          l&apos;application. La date de dernière mise à jour figure en haut de cette page.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
