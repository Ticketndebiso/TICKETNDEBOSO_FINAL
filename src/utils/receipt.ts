// src/utils/receipt.ts — compatibilité : le « relevé » d'un reversement est désormais le bon de reversement
// complet (src/utils/reports.ts, 2.9.3).
import type { OrganizerPayout } from '../types';
import { printPayoutVoucher } from './reports';

export function printPayoutReceipt(p: OrganizerPayout, brand = 'Ticket Nde Biso', opts: { printedBy?: string; printedRole?: string; cdfRate?: number; eventCode?: string } = {}) {
  printPayoutVoucher(p, {
    brand, cdfRate: opts.cdfRate || 0, currency: 'USD', printedBy: opts.printedBy || '—', printedRole: opts.printedRole || '—',
  }, opts.eventCode || '');
}
