// Modèles du contrat de billetterie et de l'accord de partenariat (docs/entreprise), intégrés à l'application.
// L'administrateur peut les remplacer par sa version finale (Administration → Documents organisateurs).
import contractTemplate from '../../docs/entreprise/CONTRAT-BILLETTERIE-ORGANISATEUR.md?raw';
import partnershipTemplate from '../../docs/entreprise/ACCORD-PARTENARIAT.md?raw';
import { api } from '../lib/api';

export interface OrganizerDocuments { version: string; contract: string; partnership: string; custom: boolean; updatedAt: string | null }

export const CONTRACT_TEMPLATE = contractTemplate;
export const PARTNERSHIP_TEMPLATE = partnershipTemplate;

/** Textes en vigueur : version personnalisée par l'administrateur, sinon les modèles. */
export async function loadDocuments(): Promise<OrganizerDocuments> {
  const r = await api<{ version: string; contract: string | null; partnership: string | null; updatedAt: string | null }>('GET', '/api/public/documents');
  return {
    version: r.version,
    contract: r.contract || CONTRACT_TEMPLATE,
    partnership: r.partnership || PARTNERSHIP_TEMPLATE,
    custom: !!(r.contract || r.partnership),
    updatedAt: r.updatedAt,
  };
}
