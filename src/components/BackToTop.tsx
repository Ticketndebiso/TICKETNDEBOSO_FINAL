// src/components/BackToTop.tsx — bouton « Haut de page » (3.10.93) : apparaît après un long défilement, utile sur téléphone.
import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export const BackToTop: React.FC = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 700);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!show) return null;
  return (
    <button type="button" aria-label="Revenir en haut de la page" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="print:hidden fixed bottom-4 left-4 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-slate-300 bg-white/95 text-slate-800 shadow-lg backdrop-blur-xs hover:border-slate-800 sm:bottom-6 sm:left-6">
      <ArrowUp className="h-5 w-5" />
    </button>
  );
};
