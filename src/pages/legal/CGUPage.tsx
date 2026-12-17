import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";
import { LEGAL_CONTACT_EMAIL, LEGAL_ENTITY, LEGAL_UPDATED_AT } from "@/lib/legal";

export default function CGUPage() {
  return (
    <LegalLayout title="Conditions générales d'utilisation" updatedAt={LEGAL_UPDATED_AT}>
      <LegalSection title="1. Objet">
        <p>
          Les présentes conditions générales d&apos;utilisation (CGU) régissent l&apos;accès et l&apos;utilisation de
          l&apos;application Iwadu Cash, un service de gestion de budget personnel (suivi des revenus, dépenses,
          épargne, investissements, objectifs financiers et assistant IA), édité par {LEGAL_ENTITY.name} (voir
          les mentions légales). Les présentes CGU sont acceptées expressément lors de la création du compte, en
          cochant la case prévue à cet effet ou, pour une inscription via Google, en poursuivant après en avoir été
          informé.
        </p>
      </LegalSection>

      <LegalSection title="2. Création de compte">
        <p>
          Iwadu Cash est réservé aux personnes âgées d&apos;au moins 18 ans. En créant un compte, l&apos;utilisateur
          déclare avoir atteint cet âge. Iwadu Cash peut supprimer un compte ouvert par une personne mineure.
        </p>
        <p>
          L&apos;utilisation d&apos;Iwadu Cash nécessite la création d&apos;un compte (par email/mot de passe ou via
          Google). L&apos;utilisateur s&apos;engage à fournir des informations exactes et à préserver la
          confidentialité de ses identifiants. Chaque compte est personnel et incessible.
        </p>
      </LegalSection>

      <LegalSection title="3. Offres et tarifs">
        <p>
          Iwadu Cash propose une offre gratuite (Gratuit) et trois offres payantes : Essentiel, Pro et Duo. Duo
          donne accès à deux comptes (le titulaire, qui paie l&apos;abonnement, et son partenaire) ; chacun conserve
          ses données personnelles privées. Les prix, limites et fonctionnalités de chaque offre figurent sur la page
          « Mettre à niveau votre offre » et font foi au moment de la souscription.
        </p>
        <p>
          Les offres payantes sont souscrites pour un mois ou pour un an. Le paiement annuel correspond à dix mois
          facturés pour douze mois d&apos;accès. Le paiement se fait en ligne, en Mobile Money, sur la page de
          paiement sécurisée de SasPay vers laquelle l&apos;application vous redirige ; l&apos;offre est activée dès
          la confirmation du paiement, pour la durée payée. Il n&apos;y a pas de renouvellement automatique : pour
          prolonger une offre, il suffit de la payer à nouveau. Les frais de transaction Mobile Money sont à la
          charge de l&apos;utilisateur : ils s&apos;ajoutent au prix de l&apos;offre, et le montant total à régler est
          indiqué avant la souscription.
        </p>
        <p>
          <strong>Tarif fondateur.</strong> Lorsque l&apos;offre est ouverte, les premiers abonnés payants, dans la
          limite du nombre de places annoncé, conservent le prix de leur offre tant que leur abonnement est renouvelé
          sans interruption.
        </p>
        <p>
          À l&apos;expiration d&apos;une offre payante non renouvelée, le compte repasse automatiquement sur
          l&apos;offre gratuite. Aucune donnée n&apos;est supprimée : les données au-delà de la période
          d&apos;historique de l&apos;offre gratuite sont masquées, et redeviennent visibles en cas de nouvel
          abonnement. L&apos;export complet de vos données reste possible dans toutes les offres.
        </p>
      </LegalSection>

      <LegalSection title="4. Parrainage" id="parrainage">
        <p>
          Chaque utilisateur dispose d&apos;un lien de parrainage personnel, disponible dans les Paramètres. Une
          personne qui crée son compte avec ce lien devient son filleul, à condition que le compte ait été créé depuis
          moins de 7 jours, qu&apos;il n&apos;ait jamais souscrit d&apos;offre payante et qu&apos;il n&apos;ait pas
          déjà de parrain. On ne peut pas se parrainer soi-même ni parrainer son propre parrain.
        </p>
        <p>
          Lorsque le filleul souscrit pour la première fois une offre payante et que son paiement est validé, le
          parrain reçoit un mois offert. Ce mois s&apos;ajoute à la durée de son prochain renouvellement d&apos;une
          offre payante ; il n&apos;est ni remboursable, ni convertible en argent, ni cessible. Un même filleul ne
          donne droit qu&apos;à un seul mois offert. Iwadu Cash peut annuler un mois obtenu par fraude (comptes
          fictifs, auto-parrainage déguisé).
        </p>
      </LegalSection>

      <LegalSection title="5. Garantie Iwadu Cash" id="garantie">
        <p>
          Si, après 30 jours d&apos;utilisation du tracker de dépenses pendant une offre payante, vous n&apos;avez pas
          repéré au moins 10 000 FCFA de dépenses évitables, votre mois suivant est offert. Pour en bénéficier,
          contactez-nous depuis l&apos;adresse de votre compte en décrivant votre utilisation ; la demande est
          examinée au vu des dépenses saisies sur la période.
        </p>
        <p>
          La garantie prend la forme d&apos;un mois offert, ajouté à votre prochain renouvellement, selon le même
          mécanisme que le parrainage. Elle ne donne lieu à aucun remboursement en argent et s&apos;applique une
          fois par compte.
        </p>
      </LegalSection>

      <LegalSection title="6. Assistant IA">
        <p>
          L&apos;assistant IA d&apos;Iwadu Cash génère des recommandations à partir des données financières saisies
          par l&apos;utilisateur, transmises à un prestataire tiers d&apos;intelligence artificielle pour traitement.
          L&apos;assistant est facultatif : il n&apos;est activé qu&apos;avec l&apos;accord exprès de l&apos;utilisateur,
          donné par une case à cocher distincte, et cet accord peut être retiré à tout moment depuis la page
          « Paramètres » (voir la politique de confidentialité). Ces recommandations sont fournies à titre indicatif uniquement et ne sauraient engager la responsabilité
          d&apos;Iwadu Cash quant aux décisions financières prises par l&apos;utilisateur.
        </p>
      </LegalSection>

      <LegalSection title="7. Utilisation raisonnable du service">
        <p>
          L&apos;utilisateur s&apos;engage à ne pas détourner le service de sa finalité, notamment à ne pas
          solliciter de manière excessive ou automatisée l&apos;assistant IA ou les autres fonctionnalités du
          service. Des limites d&apos;usage (par exemple, un nombre maximal de messages envoyés à l&apos;assistant
          IA sur une période donnée) peuvent être appliquées pour garantir la disponibilité du service à
          l&apos;ensemble des utilisateurs.
        </p>
      </LegalSection>

      <LegalSection title="8. Disponibilité du service">
        <p>
          Iwadu Cash met en œuvre les moyens raisonnables pour assurer la disponibilité et la sécurité du service,
          sans garantie d&apos;absence d&apos;interruption. Des opérations de maintenance peuvent temporairement
          rendre le service indisponible.
        </p>
      </LegalSection>

      <LegalSection title="9. Résiliation">
        <p>
          L&apos;utilisateur peut cesser d&apos;utiliser le service et supprimer définitivement son compte et ses
          données à tout moment, directement depuis la page « Paramètres » de l&apos;application (rubrique « Zone
          dangereuse »). Pour toute question relative à la résiliation : {LEGAL_CONTACT_EMAIL}.
        </p>
      </LegalSection>

      <LegalSection title="10. Modification des CGU">
        <p>
          Les présentes CGU peuvent être modifiées à tout moment. Les utilisateurs seront informés de toute
          modification substantielle. La poursuite de l&apos;utilisation du service vaut acceptation des CGU
          modifiées.
        </p>
      </LegalSection>

      <LegalSection title="11. Droit applicable et juridiction compétente">
        <p>
          Les présentes CGU sont régies par le droit gabonais. En cas de différend, les parties recherchent
          d&apos;abord une solution amiable en écrivant à {LEGAL_CONTACT_EMAIL}. À défaut d&apos;accord dans
          un délai de trente jours, le litige est porté devant les juridictions compétentes de Libreville
          (Gabon), sous réserve des règles impératives protégeant le consommateur.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
