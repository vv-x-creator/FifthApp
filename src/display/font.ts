/** A 3x5 font. Each digit is one row's three pixels as an octal number. */
export const GLYPHS: Record<string, string> = {
  A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553',
  H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555',
  O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557',
  V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247',
  0: '75557', 1: '26227', 2: '61247', 3: '61216', 4: '55711', 5: '74616', 6: '34757',
  7: '71122', 8: '75757', 9: '75716',
  '!': '22202', '?': '61202', '.': '00002', ',': '00024', ':': '02020', '-': '00700',
  '/': '11244', '+': '02720', "'": '22000', '>': '42124', '<': '12421',
};

/** Letters with a mark two rows above them: the letter underneath, and the mark's three pixels. */
export const ACCENTED: Record<string, readonly [base: string, mark: number]> = { Ä: ['A', 5], Ö: ['O', 5], Å: ['A', 2] };

/** Only for messages: names on older phones and servers don't know them. */
const MARKS: Record<string, string> = { '(': '12221', ')': '42224', '=': '07070', '%': '51245', '"': '55000' };
export const glyphOf = (char: string): string | undefined => GLYPHS[char] ?? MARKS[char];
export const canDraw = (char: string) => hasGlyph(char) || char in MARKS;

export const hasGlyph = (char: string) => char in GLYPHS || char in ACCENTED;
