// Contrat de billetterie et accord de partenariat : textes PRIVÉS, jamais intégrés au site public.
// Le serveur ne les remet qu'aux organisateurs connectés et à l'administrateur.
import { api } from '../lib/api';

export interface OrganizerDocuments { version: string; contract: string; partnership: string; custom: boolean; updatedAt: string | null }

export async function loadDocuments(): Promise<OrganizerDocuments> {
  const r = await api<OrganizerDocuments & { contract: string | null; partnership: string | null }>('GET', '/api/organizer/documents');
  return { ...r, contract: r.contract || 'Document indisponible : contactez l\'administrateur.', partnership: r.partnership || 'Document indisponible : contactez l\'administrateur.' };
}
