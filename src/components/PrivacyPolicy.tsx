// Page publique /confidentialite : politique de confidentialité de la billetterie (lien en pied de page
// et case à cocher obligatoire à l'inscription). Texte à faire relire par un juriste avant l'exploitation.
import React, { useEffect, useState } from 'react';
import { api, DEFAULT_BRAND, type Brand } from '../lib/api';

export const PRIVACY_VERSION = '2026-10';

export const PrivacyPolicy: React.FC = () => {
  const [info, setInfo] = useState<{ brand: Brand; phone: string; organizationName: string } | null>(null);
  useEffect(() => {
    api<{ brand: Brand; phone: string; organizationName: string }>('GET', '/api/public/events')
      .then(r => setInfo(r)).catch(() => setInfo({ brand: DEFAULT_BRAND, phone: '', organizationName: '' }));
  }, []);
  const brand = info?.brand.brandName || DEFAULT_BRAND.brandName;
  const org = info?.organizationName || info?.brand.organizationName || brand;
  const phone = info?.phone || info?.brand.phone || '';
  useEffect(() => { document.title = `Confidentialité — ${brand}`; }, [brand]);

  const h2 = 'mt-6 text-base font-black text-slate-950';
  return (
    <div className="min-h-screen bg-sky-50 px-4 py-8 text-slate-800">
      <article className="mx-auto max-w-2xl rounded-3xl border-2 border-sky-200 bg-white p-6 text-sm leading-relaxed shadow-sm">
        <a href="/" className="text-xs font-bold text-rose-800 underline">← Retour à la billetterie</a>
        <h1 className="mt-3 text-2xl font-black text-slate-950">Politique de confidentialité</h1>
        <p className="text-xs text-slate-500">{brand} · version {PRIVACY_VERSION}</p>

        <h2 className={h2}>1. Qui est responsable de vos données ?</h2>
        <p>{org}, qui exploite la billetterie {brand}{phone ? ` (assistance : ${phone})` : ''}. Les organisateurs des événements reçoivent les informations nécessaires à l'accueil de leurs participants et s'engagent à ne pas les utiliser à d'autres fins.</p>

        <h2 className={h2}>2. Quelles données ?</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Votre compte</strong> : nom, numéro de téléphone (votre identifiant), e-mail si vous le donnez, mot de passe (enregistré sous forme d'empreinte irréversible : personne, pas même nous, ne peut le lire).</li>
          <li><strong>Vos achats</strong> : commandes, montants, numéro utilisé pour le paiement Mobile Money, noms inscrits sur les billets.</li>
          <li><strong>Vos entrées</strong> : date, heure et porte du contrôle de chaque billet.</li>
          <li><strong>Formulaire « Nous contacter »</strong> : nom, e-mail ou téléphone et message, utilisés uniquement pour vous répondre, puis supprimés après la durée de conservation.</li>
          <li><strong>Organisateurs</strong> : structure, coordonnées de transfert des reversements (opérateur Mobile Money, numéro, titulaire), date et version du contrat et de l'accord de partenariat acceptés.</li>
        </ul>
        <p className="mt-2">Nous ne recevons <strong>jamais</strong> votre code PIN Mobile Money ni le numéro complet de votre carte : le paiement se fait chez notre prestataire de paiement (FlexPay) et chez votre opérateur.</p>

        <h2 className={h2}>3. Pourquoi ?</h2>
        <p>Uniquement pour vous vendre vos billets, les contrôler à l'entrée, vous assister (perte de billet, remboursement), tenir la comptabilité exigée par la loi et prévenir la fraude. Pas de publicité, pas de revente de données, pas de traceurs publicitaires : le site n'utilise qu'un cookie de connexion. Pour compter les visiteurs de la page d'accueil, votre navigateur garde seulement les dates de votre dernière visite comptée (jour, semaine, mois) : ni identifiant, ni adresse IP ne sont enregistrés.</p>

        <h2 className={h2}>4. Qui y a accès ?</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>L'administration de la billetterie.</li>
          <li>L'organisateur de l'événement : la liste de ses participants (nom, téléphone, catégorie).</li>
          <li>Les agents de contrôle à l'entrée voient seulement le nom inscrit sur le billet, jamais votre téléphone ni le prix payé.</li>
          <li>Le prestataire de paiement, pour le paiement lui-même.</li>
        </ul>

        <h2 className={h2}>5. Combien de temps ?</h2>
        <p>Vos noms et numéros sont anonymisés automatiquement au plus tard 24 mois après l'événement (délai réglé par l'administration), et votre compte l'est s'il reste inactif aussi longtemps. Les montants des ventes sont conservés sans votre nom pour la comptabilité. Les sauvegardes de sécurité (chiffrées, réservées à l'administration) peuvent encore contenir des données effacées jusqu'à leur remplacement automatique, au plus tard après 30 jours.</p>

        <h2 className={h2}>6. Sécurité</h2>
        <p>Connexion chiffrée (HTTPS), mots de passe protégés par empreinte, billets signés contre la falsification, double authentification pour le personnel, sauvegardes chiffrées, accès limité selon le rôle de chacun et journal des opérations.</p>

        <h2 className={h2}>7. Vos droits</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Consulter et emporter vos données</strong> : menu de votre compte → « Télécharger mes données ».</li>
          <li><strong>Corriger</strong> : contactez l'assistance.</li>
          <li><strong>Supprimer votre compte</strong> : menu de votre compte → « Supprimer mon compte ». Vos billets déjà achetés restent valables mais ne portent plus votre nom.</li>
          <li><strong>Réclamation</strong> : contactez d'abord l'assistance{phone ? ` (${phone})` : ''}. En République démocratique du Congo, la protection des données personnelles est encadrée notamment par le Code du numérique (ordonnance-loi n° 23/010 du 13 mars 2023).</li>
        </ul>

        <h2 className={h2}>8. Mot de passe oublié</h2>
        <p>L'assistance vérifie votre identité (en vous rappelant au numéro du compte et en vous demandant une commande récente) avant de vous donner un mot de passe provisoire. Elle ne vous demandera jamais votre mot de passe ni votre code PIN.</p>
      </article>
    </div>
  );
};
