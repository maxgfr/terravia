/**
 * The one text field of the game: typing a seed.
 *
 * Everything else is drawn on the canvas, but a text field is worth more as a real one: the
 * keyboard of the phone opens, pasting works, and a screen reader announces it. The native
 * `<dialog>` brings the focus trap and Escape with it.
 */

export interface TextRequest {
  readonly label: string;
  readonly confirm: string;
  readonly cancel: string;
  readonly maxLength: number;
}

/** Asks for a line of text. `null` when the player gave up. */
export function askText(request: TextRequest): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'saisie';
    const form = document.createElement('form');
    form.method = 'dialog';

    const label = document.createElement('label');
    label.textContent = request.label;
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = request.maxLength;
    input.autocomplete = 'off';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    label.append(input);

    // The first submit button is the one Enter presses.
    const confirm = document.createElement('button');
    confirm.value = 'ok';
    confirm.textContent = request.confirm;
    const cancel = document.createElement('button');
    cancel.value = '';
    cancel.textContent = request.cancel;

    form.append(label, confirm, cancel);
    dialog.append(form);
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'ok' ? input.value : null);
    });
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
  });
}
