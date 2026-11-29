/** k-anonimato: un agregado calculado sobre 1..k-1 estudiantes no se muestra. 0 es "sin datos". */
export const hidden = (n: number | null | undefined, k: number) => typeof n === 'number' && n > 0 && n < k;
