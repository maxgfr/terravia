/**
 * Le canvas de jeu et sa mise à l'échelle.
 *
 * Le rendu se fait dans une résolution virtuelle agrandie pour occuper l'écran. Deux
 * réglages s'y combinent, et l'un dépend de la densité du support :
 *
 *   - le **facteur** est entier sur un écran ordinaire, ce qui garde les pixels carrés ;
 *     sur un écran à forte densité — tout téléphone — il devient fractionnaire, parce
 *     que l'arrondi y coûtait un tiers de la taille du contenu sans qu'aucune
 *     irrégularité ne soit visible à trois pixels physiques par pixel CSS ;
 *   - les **dimensions** s'adaptent au format. Figées à 320×208, elles laissaient
 *     160 pixels de bande noire de chaque côté en 1080p, et sur un téléphone en portrait
 *     le jeu occupait le tiers supérieur de la page.
 *
 * Aucune scène ne code sa mise en page en dur : toutes lisent ces constantes, ce qui
 * rend les dimensions variables sans surprise. Les liaisons de module ESM étant
 * vivantes, une réaffectation ici se propage à tous les appelants.
 */

import { BootError } from '../i18n/boot.ts';

export const TILE_SIZE = 16;

/**
 * Bornes des dimensions virtuelles, en pixels.
 *
 * Les minimums sont ceux pour lesquels chaque écran a été dessiné : en dessous, les
 * panneaux ne tiendraient plus. Ce sont eux qui plafonnent le facteur, et donc la
 * taille du contenu. Les maximums ne sont qu'un garde-fou contre une vue démesurée.
 */
const LARGEUR_MIN = 320;
const LARGEUR_MAX = 1024;
const HAUTEUR_MIN = 208;
const HAUTEUR_MAX = 1024;

/**
 * Dimensions virtuelles courantes. Variables, mais jamais pendant une trame : elles ne
 * changent qu'au redimensionnement de la fenêtre.
 */
export let VIRTUAL_WIDTH = LARGEUR_MIN;
export let VIRTUAL_HEIGHT = HAUTEUR_MIN;

export interface Cadrage {
  /** Facteur d'agrandissement : entier sur écran ordinaire, libre à forte densité. */
  readonly scale: number;
  readonly largeur: number;
  readonly hauteur: number;
}

/**
 * Décide de l'échelle et des dimensions virtuelles pour une place donnée.
 *
 * L'échelle est choisie d'abord, comme le plus grand facteur que les deux dimensions
 * minimales peuvent payer. Les dimensions remplissent ensuite tout ce qui reste : c'est
 * ce qui fait la différence entre un jeu qui occupe l'écran et un jeu qui flotte au
 * milieu de bandes noires. Fonction pure, donc éprouvable sans navigateur.
 */
export function cadrer(largeurDispo: number, hauteurDispo: number, densite = 1): Cadrage {
  const brut = Math.min(largeurDispo / LARGEUR_MIN, hauteurDispo / HAUTEUR_MIN);

  // Sur un écran à forte densité — tout téléphone — on renonce à l'échelle entière.
  //
  // L'arrondi vers le bas y coûtait cher : 390 pixels de large permettent un facteur
  // 1,22, ramené à 1, et remplir l'écran revenait alors à montrer deux fois plus de
  // monde en tout petit — 24×28 tuiles pour un jeu dessiné pour 20×13, des caractères
  // de moins de deux millimètres. À trois pixels physiques par pixel CSS, l'irrégularité
  // d'un facteur fractionnaire ne se voit pas ; la perte de lisibilité, elle, se voyait.
  const scale = densite >= 2 || brut < 1 ? brut : Math.floor(brut);

  // Pas d'arrondi à la dimension paire : il coûtait jusqu'à un facteur d'échelle de
  // marge résiduelle, pour rien — le peintre arrondit déjà chaque coordonnée, et un
  // centre à la demi-unité ne se voit nulle part.
  return {
    scale,
    largeur: Math.max(LARGEUR_MIN, Math.min(LARGEUR_MAX, Math.floor(largeurDispo / scale))),
    hauteur: Math.max(HAUTEUR_MIN, Math.min(HAUTEUR_MAX, Math.floor(hauteurDispo / scale))),
  };
}

export interface Viewport {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** Facteur d'agrandissement CSS actuel (entier dès que la place le permet). */
  readonly scale: number;
  /** Convertit un point de la page en coordonnées virtuelles. */
  pageToVirtual(pageX: number, pageY: number): { x: number; y: number };
  destroy(): void;
}

export function createViewport(host: HTMLElement): Viewport {
  const canvas = document.createElement('canvas');
  canvas.width = VIRTUAL_WIDTH;
  canvas.height = VIRTUAL_HEIGHT;
  // Étiquette provisoire : `appliquerLangueAuDocument` la remplace dès que la langue
  // du joueur est connue. Elle était écrite en dur en français quelle que soit la langue.
  canvas.setAttribute('aria-label', 'Terravia');
  canvas.setAttribute('role', 'img');

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new BootError('boot.canvas');
  ctx.imageSmoothingEnabled = false;

  host.appendChild(canvas);

  let scale = 1;

  /**
   * Le canvas se dimensionne d'après la place que son conteneur lui laisse réellement,
   * mesurée à chaque changement de taille.
   *
   * Réserver un pourcentage fixe de la fenêtre — la version précédente prenait 62 % de
   * la hauteur en portrait — se trompe dès que les contrôles tactiles changent de
   * taille, que le clavier logiciel s'ouvre ou que la barre d'adresse se rétracte. La
   * mesure directe est juste dans tous ces cas.
   */
  /** Dernière boîte de contenu observée, rembourrage exclu. */
  let contenu: { largeur: number; hauteur: number } | null = null;

  const resize = (): void => {
    // `contentRect` exclut le rembourrage, `clientWidth` non : mesurer avec le second
    // ferait déborder le canvas de la largeur du rembourrage.
    const largeurDispo = contenu?.largeur ?? host.clientWidth ?? window.innerWidth;
    const hauteurDispo = contenu?.hauteur ?? host.clientHeight ?? window.innerHeight;
    if (largeurDispo <= 0 || hauteurDispo <= 0) return;

    const cadrage = cadrer(largeurDispo, hauteurDispo, window.devicePixelRatio || 1);
    scale = cadrage.scale;
    VIRTUAL_WIDTH = cadrage.largeur;
    VIRTUAL_HEIGHT = cadrage.hauteur;

    // Changer le buffer réinitialise le contexte, filtrage compris : on le réaffirme
    // juste après, sinon le premier rendu qui suit sort flou.
    if (canvas.width !== VIRTUAL_WIDTH) canvas.width = VIRTUAL_WIDTH;
    if (canvas.height !== VIRTUAL_HEIGHT) canvas.height = VIRTUAL_HEIGHT;
    canvas.style.width = `${Math.round(VIRTUAL_WIDTH * scale)}px`;
    canvas.style.height = `${Math.round(VIRTUAL_HEIGHT * scale)}px`;
    ctx.imageSmoothingEnabled = false;
  };

  resize();
  const observateur =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver((entrees) => {
          const rect = entrees[0]?.contentRect;
          if (rect) contenu = { largeur: rect.width, hauteur: rect.height };
          resize();
        })
      : null;
  observateur?.observe(host);
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('orientationchange', resize, { passive: true });

  return {
    canvas,
    ctx,
    get scale() {
      return scale;
    },
    pageToVirtual(pageX, pageY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (pageX - rect.left) / (rect.width / VIRTUAL_WIDTH),
        y: (pageY - rect.top) / (rect.height / VIRTUAL_HEIGHT),
      };
    },
    destroy() {
      observateur?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      canvas.remove();
    },
  };
}
