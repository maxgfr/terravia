/**
 * Entrées : clavier et tactile réduits à un même vocabulaire d'actions.
 *
 * Le jeu ne connaît ni touches ni doigts — il demande « la direction nord est-elle
 * demandée ? ». C'est ce qui permet d'ajouter le tactile sans toucher une ligne de
 * logique de jeu, et de tester le déplacement en simulant des actions.
 *
 * Deux lectures coexistent volontairement : `maintenue()` pour le déplacement continu,
 * `pressee()` pour les validations. Un menu qui utiliserait `maintenue()` défilerait de
 * dix entrées sur une pression.
 *
 * S'y ajoute le pointeur, souris ou doigt, exprimé dans le repère virtuel où les scènes
 * dessinent. Il ne se traduit pas en actions : viser un point n'est pas une direction, et
 * une entrée de menu n'est pas au même endroit d'une scène à l'autre. Les scènes le
 * lisent donc directement, via les zones cliquables du jeu.
 */

export const ACTIONS = ['nord', 'sud', 'est', 'ouest', 'valider', 'annuler', 'menu'] as const;
export type ActionJeu = (typeof ACTIONS)[number];

const TOUCHES: Record<string, ActionJeu> = {
  ArrowUp: 'nord',
  ArrowDown: 'sud',
  ArrowLeft: 'ouest',
  ArrowRight: 'est',
  KeyW: 'nord',
  KeyZ: 'nord',
  KeyS: 'sud',
  KeyA: 'ouest',
  KeyQ: 'ouest',
  KeyD: 'est',
  Enter: 'valider',
  Space: 'valider',
  KeyE: 'valider',
  Escape: 'annuler',
  Backspace: 'annuler',
  KeyX: 'annuler',
  KeyM: 'menu',
  // Pas de `Tab` : il est le seul moyen d'atteindre les boutons tactiles au clavier, et
  // l'intercepter enfermait le focus dans la page — on ne pouvait plus en sortir.
};

/**
 * The action of a key.
 *
 * Moving is a matter of place, so it reads the physical key: WASD and ZQSD are the same four.
 * The menu is a matter of letter: on an AZERTY keyboard M is not where a QWERTY one has it, and
 * the key the help names did nothing.
 */
function actionOf(event: KeyboardEvent): ActionJeu | undefined {
  return event.key?.toLowerCase() === 'm' ? 'menu' : TOUCHES[event.code];
}

function inDialog(event: KeyboardEvent): boolean {
  return Boolean((event.target as Element | null)?.closest?.('dialog'));
}

/** Position dans le repère virtuel du jeu, celui dans lequel les scènes dessinent. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Entrees {
  /** Vrai tant que l'action est demandée — pour le déplacement. */
  maintenue(action: ActionJeu): boolean;
  /** Vrai une seule fois par appui — pour les menus et les validations. */
  pressee(action: ActionJeu): boolean;
  /**
   * Dernière position du pointeur, en coordonnées virtuelles, ou `null` s'il n'y en a
   * pas — un écran tactile sans doigt posé, une souris sortie du canvas.
   */
  readonly pointeur: Point | null;
  /** Vrai la trame où le bouton vient d'être enfoncé. */
  cliquePresse(): boolean;
  /**
   * Vrai si le pointeur s'est déplacé depuis la trame précédente.
   *
   * C'est ce qui permet aux listes de ne suivre le survol que lorsqu'il est intentionnel :
   * une souris posée par hasard sur une ligne ne doit pas reprendre la main sur les
   * flèches à chaque trame.
   */
  pointeurBouge(): boolean;
  /** À appeler à la fin de chaque trame de logique. */
  finDeTrame(): void;
  /** Vrai si la dernière entrée venait d'un doigt : l'aide affichée s'y adapte. */
  readonly tactile: boolean;
  detruire(): void;
}

/** Ce dont les entrées ont besoin du canvas pour situer un clic dans le jeu. */
export interface CiblePointeur {
  readonly canvas: HTMLElement;
  pageToVirtual(pageX: number, pageY: number): Point;
}

interface BoutonTactile {
  readonly action: ActionJeu;
  readonly element: HTMLElement;
}

export function creerEntrees(hote: HTMLElement, cible?: CiblePointeur): Entrees {
  const actives = new Set<ActionJeu>();
  const nouvelles = new Set<ActionJeu>();
  // Before the first input, what the device points with: a phone opens on the touch wording.
  let tactile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  let pointeur: Point | null = null;
  let maintenu = false;
  let presse = false;
  /** The finger left before a frame had read the tap: its position goes with that frame. */
  let leve = false;
  let bouge = false;

  const activer = (action: ActionJeu): void => {
    if (!actives.has(action)) nouvelles.add(action);
    actives.add(action);
  };

  const desactiver = (action: ActionJeu): void => {
    actives.delete(action);
  };

  const surTouche = (evenement: KeyboardEvent): void => {
    // Un raccourci du navigateur n'appartient pas au jeu. `S`, `D`, `E` et `M` sont
    // mappés : sans ce filtre, Cmd+S, Cmd+D et Ctrl+A étaient purement et simplement
    // annulés dans la page.
    if (evenement.ctrlKey || evenement.metaKey || evenement.altKey) return;
    // What is typed in a text field is text.
    if (inDialog(evenement)) return;
    const action = actionOf(evenement);
    if (!action) return;
    // On a focused touch button, Enter and Space press that button and not « confirm ».
    if (action === 'valider' && (evenement.target as Element | null)?.closest?.('.tactile')) return;
    // Les flèches et l'espace font défiler la page : dans un jeu, jamais.
    evenement.preventDefault();
    if (evenement.repeat) return;
    tactile = false;
    activer(action);
  };

  const surRelache = (evenement: KeyboardEvent): void => {
    // macOS never says that a key was released while Command was down: the character went on
    // walking by itself. Everything is let go with Command instead.
    if (evenement.key === 'Meta') actives.clear();
    const action = actionOf(evenement);
    if (!action) return;
    // The key that opened the field is released inside it: it is let go all the same.
    if (!inDialog(evenement)) evenement.preventDefault();
    desactiver(action);
  };

  window.addEventListener('keydown', surTouche);
  window.addEventListener('keyup', surRelache);
  // Un changement d'onglet pendant qu'une touche est enfoncée laisserait le personnage
  // courir indéfiniment : on relâche tout dès que la fenêtre perd le focus.
  const surPerteFocus = (): void => actives.clear();
  window.addEventListener('blur', surPerteFocus);

  const boutons = construireTactile(hote, (action, enfonce) => {
    tactile = true;
    if (enfonce) activer(action);
    else desactiver(action);
  });

  const detacherPointeur = cible ? brancherPointeur(cible) : () => {};

  return {
    maintenue: (action) => actives.has(action),
    pressee: (action) => nouvelles.has(action),
    get pointeur() {
      return pointeur;
    },
    cliquePresse: () => presse,
    pointeurBouge: () => bouge,
    finDeTrame: () => {
      nouvelles.clear();
      presse = false;
      bouge = false;
      if (leve) pointeur = null;
      leve = false;
    },
    get tactile() {
      return tactile;
    },
    detruire() {
      window.removeEventListener('keydown', surTouche);
      window.removeEventListener('keyup', surRelache);
      window.removeEventListener('blur', surPerteFocus);
      detacherPointeur();
      for (const bouton of boutons) bouton.element.remove();
    },
  };

  /**
   * Suit la souris et le doigt sur le canvas, en coordonnées virtuelles.
   *
   * Les contrôles tactiles vivent à côté du canvas et non dedans : leurs appuis ne
   * passent donc jamais par ici, et appuyer sur la croix directionnelle ne déclenche pas
   * en plus un clic dans le monde.
   */
  function brancherPointeur(ou: CiblePointeur): () => void {
    const situer = (evenement: PointerEvent): void => {
      const vers = ou.pageToVirtual(evenement.clientX, evenement.clientY);
      if (!pointeur || pointeur.x !== vers.x || pointeur.y !== vers.y) bouge = true;
      pointeur = vers;
    };

    const enfoncer = (evenement: PointerEvent): void => {
      evenement.preventDefault();
      tactile = evenement.pointerType !== 'mouse';
      situer(evenement);
      maintenu = true;
      presse = true;
      leve = false;
    };

    const deplacer = (evenement: PointerEvent): void => {
      // Un doigt ne « survole » pas : tant qu'il n'est pas posé, il n'y a pas de
      // position à suivre, et l'on ne veut pas laisser de curseur fantôme derrière lui.
      if (evenement.pointerType !== 'mouse' && !maintenu) return;
      situer(evenement);
    };

    const relacher = (evenement: PointerEvent): void => {
      maintenu = false;
      if (evenement.pointerType === 'mouse') return;
      // A tap shorter than a frame was pressed nowhere, and did nothing.
      if (presse) leve = true;
      else pointeur = null;
    };

    const sortir = (): void => {
      maintenu = false;
      pointeur = null;
    };

    ou.canvas.addEventListener('pointerdown', enfoncer);
    ou.canvas.addEventListener('pointermove', deplacer);
    ou.canvas.addEventListener('pointerup', relacher);
    ou.canvas.addEventListener('pointercancel', sortir);
    ou.canvas.addEventListener('pointerleave', sortir);
    // Un bouton relâché hors du canvas laisserait le personnage marcher sans fin.
    window.addEventListener('pointerup', relacher);
    window.addEventListener('blur', sortir);

    return () => {
      ou.canvas.removeEventListener('pointerdown', enfoncer);
      ou.canvas.removeEventListener('pointermove', deplacer);
      ou.canvas.removeEventListener('pointerup', relacher);
      ou.canvas.removeEventListener('pointercancel', sortir);
      ou.canvas.removeEventListener('pointerleave', sortir);
      window.removeEventListener('pointerup', relacher);
      window.removeEventListener('blur', sortir);
    };
  }
}

/**
 * Contrôles tactiles : une croix directionnelle à gauche, deux boutons à droite.
 *
 * Ils vivent dans le DOM plutôt que sur le canvas : ils profitent ainsi de la taille
 * réelle de l'écran plutôt que de la résolution virtuelle de 320 pixels, et restent
 * assez grands pour le pouce sur n'importe quel téléphone.
 */
function construireTactile(
  hote: HTMLElement,
  surAction: (action: ActionJeu, enfonce: boolean) => void,
): BoutonTactile[] {
  // The buttons get their names from `appliquerLangueAuDocument`, once the language is known.
  const conteneur = document.createElement('div');
  conteneur.className = 'tactile';
  conteneur.innerHTML = `
    <div class="tactile-croix">
      <button data-action="nord">▲</button>
      <button data-action="ouest">◀</button>
      <button data-action="est">▶</button>
      <button data-action="sud">▼</button>
    </div>
    <div class="tactile-boutons">
      <button data-action="menu">☰</button>
      <button data-action="annuler">B</button>
      <button data-action="valider">A</button>
    </div>`;
  hote.appendChild(conteneur);
  // Un appui long sur le pavé directionnel ouvrait le menu contextuel d'Android — ou la
  // sélection de texte — au beau milieu d'un déplacement.
  conteneur.addEventListener('contextmenu', (evenement) => evenement.preventDefault());

  const boutons: BoutonTactile[] = [];
  for (const element of conteneur.querySelectorAll<HTMLElement>('button[data-action]')) {
    const action = element.dataset.action as ActionJeu;
    boutons.push({ action, element });

    const enfoncer = (evenement: PointerEvent): void => {
      evenement.preventDefault();
      element.setPointerCapture(evenement.pointerId);
      element.classList.add('enfonce');
      surAction(action, true);
    };
    const relacher = (evenement: PointerEvent): void => {
      evenement.preventDefault();
      element.classList.remove('enfonce');
      surAction(action, false);
    };

    element.addEventListener('pointerdown', enfoncer);
    element.addEventListener('pointerup', relacher);
    element.addEventListener('pointercancel', relacher);
    // Un doigt qui glisse hors du bouton doit le relâcher, sinon la direction reste
    // active après que le joueur a levé la main ailleurs.
    element.addEventListener('pointerleave', relacher);

    // A press without a pointer: Enter on the button reached with Tab, a screen reader, a voice
    // command. It is held for the time of one step, so that the arrows move the player too.
    element.addEventListener('click', (evenement) => {
      if (evenement.detail !== 0) return;
      surAction(action, true);
      setTimeout(() => surAction(action, false), 100);
    });
    // A tap must not leave the focus on the button: Enter on a keyboard would press it again.
    element.addEventListener('mousedown', (evenement) => evenement.preventDefault());
  }

  boutons.push({ action: 'valider', element: conteneur });
  return boutons;
}
