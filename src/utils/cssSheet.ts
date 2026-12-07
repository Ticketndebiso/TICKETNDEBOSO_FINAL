// src/utils/cssSheet.ts — feuilles de style ajoutées SANS balise <style>.
// Depuis la 3.10.93 la politique de sécurité du serveur (style-src-elem) refuse les balises <style> écrites dans la page : un
// attaquant qui parviendrait à injecter du HTML ne peut plus y glisser de style (masquer un bouton, imiter un écran de connexion).
// Une feuille construite par le code (CSSOM : adoptedStyleSheets) reste permise : c'est le moyen des écrans qui ont leur propre CSS
// (invitation « Faire-part », impression des cartes, fenêtre d'impression).
import { useLayoutEffect } from 'react';

/** Ajoute `css` au document (ou à celui d'une fenêtre d'impression) ; renvoie la fonction qui le retire. */
export function addSheet(css: string, doc: Document = document): () => void {
  const view = doc.defaultView as (Window & typeof globalThis) | null;
  const Sheet = view?.CSSStyleSheet;
  if (Sheet && 'adoptedStyleSheets' in doc && 'replaceSync' in Sheet.prototype) {
    const sheet = new Sheet();
    sheet.replaceSync(css);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
    return () => { doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(s => s !== sheet); };
  }
  // Navigateur ancien (avant Chrome 73, Safari 16.4, Firefox 101) : repli par une balise <style>.
  const el = doc.createElement('style');
  el.textContent = css;
  doc.head.appendChild(el);
  return () => el.remove();
}

/** Feuille de style liée à la vie d'un composant (posée avant l'affichage, retirée au démontage). */
export function useSheet(css: string): void {
  useLayoutEffect(() => addSheet(css), [css]);
}
