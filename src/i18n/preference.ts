/**
 * Choix de la langue au démarrage.
 *
 * L'anglais est la langue par défaut : le jeu est publié sur un lien public, et c'est
 * ce que la majorité des visiteurs comprendra. Le français reste complet et se choisit
 * dans les réglages, atteignables depuis l'écran-titre comme depuis le menu de pause.
 *
 * La langue du navigateur n'est **pas** consultée. Elle l'était, et c'était une
 * mauvaise idée : deux personnes ouvrant le même lien voyaient deux jeux différents,
 * sans comprendre pourquoi ni comment revenir en arrière. Un défaut unique, plus un
 * réglage visible, se raisonne mieux qu'une détection automatique.
 */

import { LANGUES, estCleConnue, traduire, type Langue } from './index.ts';

export const LANGUE_PAR_DEFAUT: Langue = 'en';

/**
 * La langue à utiliser au lancement.
 *
 * Seule une préférence déjà exprimée par le joueur l'emporte sur le défaut ; une valeur
 * inconnue — stockage corrompu, ancienne version — est ignorée plutôt que propagée.
 */
export function langueParDefaut(enregistree: string | null): Langue {
  if (enregistree && (LANGUES as readonly string[]).includes(enregistree)) {
    return enregistree as Langue;
  }
  return LANGUE_PAR_DEFAUT;
}

/**
 * Répercute la langue choisie sur le document lui-même.
 *
 * La page était figée à `lang="fr"` alors qu'elle s'ouvre en anglais : un lecteur d'écran
 * prononçait donc l'anglais avec des phonèmes français, et les moteurs de recherche
 * indexaient la page comme française. L'étiquette du canvas, elle, était écrite en dur
 * en français quelle que soit la langue.
 *
 * Sans DOM — sous les tests — la fonction ne fait rien.
 */
export function appliquerLangueAuDocument(langue: Langue, etiquetteCanvas?: string): void {
  if (typeof document === 'undefined') return;
  // Le document des tests n'est qu'une doublure : on ne suppose aucune de ses parties.
  if (document.documentElement) document.documentElement.lang = langue;
  const canvas = document.querySelector?.('canvas');
  if (canvas && etiquetteCanvas) canvas.setAttribute('aria-label', etiquetteCanvas);
  // The touch buttons show an arrow or a letter: their name is all a screen reader has.
  for (const bouton of document.querySelectorAll?.<HTMLElement>('.tactile button') ?? []) {
    const cle = `a11y.touche.${bouton.dataset.action}`;
    if (estCleConnue(cle)) bouton.setAttribute('aria-label', traduire(langue, cle));
  }
}
