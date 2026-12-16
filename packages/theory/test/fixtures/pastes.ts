/**
 * Pastes shaped like charts copied from La Cuerda: the same header lines,
 * chords, labels and spacing as real copies, with the words replaced by
 * invented lines (song words are copyrighted). The hymn is in the public
 * domain: "Santo, Santo, Santo", Spanish text by Juan B. Cabrera (d. 1916).
 */

/** Artist, title, AUTOR and site code; no blank lines, no labels; spacing lost. */
export const LOST_SPACING = `Grupo Ejemplo
Canción de prueba
AUTOR: Ana Ejemplo
gejm0021
G
¿A dónde iré cuando caiga la tarde?
Bm
¿a quién daré mi canción al llegar?
G D A
¿y quién vendrá a encender la mañana en el valle?
D
¿quién guardará la ciudad al dormir?
Bm
¿y quién oirá cuando llame en la noche?
G D A
¿quién abrirá la ventana del mar? ¿quién más, Señor?
D F#m G
Padre, ¿a dónde podría correr?
D F#m G
Padre, ¿qué otro camino podré tener?
Em
Solo en tu casa la mesa está puesta
G A
Luz del camino y fuente eres Tú
D F#m Bm
Padre, ¿a dónde podría correr?
`;

/** Capitals, an ALBUM line, an inline "INTRO" with a typo (Dmm) and an intro in another key. */
export const INLINE_INTRO = `Grupo Ejemplo
Rey de luz
AUTOR: Grupo Ejemplo
ALBUM: Disco de prueba
gejm0321
INTRO Em Bm Dmm Em A
E B C#m
REY DE LUZ YO TE CANTO
A E
REY DEL ALBA ALZO HOY MI CANCIÓN
B A
QUE MI CANTO LLEGUE HASTA TI
E B C#m
MI ALEGRÍA ES ALABARTE
A E
MI DESEO ES ESTAR DONDE ESTÁS
B A
QUE MI CANTO SIEMPRE SEA PARA TI
E
NADIE BRILLA COMO TÚ
C#m
NADIE BRILLA COMO TÚ
A B E
NADIE BRILLA COMO TÚ, SEÑOR
B C#m
REY DEL ALBA, LUZ DE LA MAÑANA
A E
TE CANTAMOS HOY
B A
MIENTRAS SUBO A TU MONTE
E
BRILLA TÚ
`;

/** The copy missed the first letter ("ntro :"), slash chords, a chorus that comes back as a tag. */
export const CLIPPED_INTRO = `Grupo Ejemplo
Qué grande es
AUTOR: Ana Ejemplo
ALBUM: Disco de prueba
gejm0041
ntro : Em C Em C
Em C
Tú abriste el camino
G D/F#
Lo abriste con tus manos
Em C
Para encontrar mi casa
G D/F#
Para darme un hogar
Em C
Qué grande eres, Dios
G D/F#
Qué grande eres, Rey
Em C
Yo te daría mi voz
G D/F#
Para cantar de Ti
Em C
He mirado el cielo
G D/F#
He mirado el monte
Em
Todo canta tu nombre
G D/F#
Todo canta tu amor
Em
Qué grande eres, Dios
Em C
Cristo, Cristo, quiero ser como Tú
G D/F#
Cristo, Cristo
`;

/** An unlabeled start, then "CORO" with the part between // marks (sung twice). */
export const SLASH_REPEAT = `Grupo Ejemplo
Así vengo
AUTOR: Ana Ejemplo
gejm0202
E C#m
Así vengo a ti, sin nada en las manos
A
solo mi canción, no traigo nada más
F#m B7
Todo es tuyo, Señor.
E C#m
Así vengo a ti, sin nada que esconder
A
solo el corazón, lo dejo aquí ante ti
F#m B7
Tómalo, Señor, así vengo.
CORO
E B
// Recíbeme como un canto de amor
C#m A
como una ofrenda sencilla y fiel en
E B
tu altar, suave aroma quiero
A
ser, Señor. //
`;

/** Columns kept, blank lines between blocks, no labels, a capo line and a tab block. */
export const SANTO = `Santo, Santo, Santo
Capo 2

C    G    Am   F

C           G          Am        F
¡Santo! ¡Santo! ¡Santo! Señor omnipotente,
C          G          Dm      G
siempre el labio mío loores te dará;

     F       C        G
Santo es tu nombre, Señor,
     F       C   G   C
cantamos hoy a ti.

C           G          Am      F
¡Santo! ¡Santo! ¡Santo! la inmensa muchedumbre
C          G          D       G
de ángeles que cumplen tu santa voluntad,

     F       C        G
Santo es tu nombre, Señor,
     F       C   G   C
cantamos hoy a ti.

Am          F          G           E
Ángeles y santos se postran ante ti
e|---0---1---3---|
B|---1-------1---|

     F       C        G
Santo es tu nombre, Señor,
     F       C   G   C
cantamos hoy a ti.
`;

/** Every label form chart sites use. */
export const LABELS = `[Intro]
G  D

Estrofa 1
G        D
Primera línea aquí

Pre-coro
C        D
Línea antes del coro

CORO:
G        C
Línea del coro
Coro x2

-Puente-
Em       C
Línea del puente

Interludio
G  D  G

Estribillo
G        C
Otra línea

Final
G
`;

/** Solfège chords: Do, Rem, Sol7, Fa#m, La/Do#. */
export const SOLFEGE = `Tono: Re
Re          La/Do#      Sim
Cantaré de tu bondad, Señor
Sol         Re          Mi7    La
cada día alzaré mi voz a ti
Rem    Sol7    Do    Fa#m
Una línea para probar
`;

/**
 * La Cuerda layout with a tab intro, typed by hand with invented words and
 * an invented riff: "INTR0" with a zero, tab lines with slides, hammer-ons
 * and an X, a walk-down joined by dashes, INTRO again before verse 2 and a
 * bare CORO at the end. Verse and chorus have no blank line between them.
 */
export const TAB_INTRO = `Grupo Ejemplo
Luz del alba
AUTOR: Ana Ejemplo
gejm0042
INTR0
G Em
E---------------------------------
B-----------------------10--------
G-7s9-7------7-9-----7s9----------
D-----------9--------------------
C G
E----------------------12----12-----
B----------10-10H12-12----12--------
G---9--11-----------------------9s11-
D9--------------------------------X5
C G
cuando la noche se va del valle
C G
canto contigo bajo el sol
Am C D
abro la puerta de mi casa
Am C D
y entra la luz del alba
G
sube la luz
Em
sube la voz
C D C/E--D/F#
todo despierta en ti
G
luz del alba
Em
luz de mi vida
C D
llena mi casa hoy
Am Bm C
llena mi voz
G
luz del alba
INTRO
C G
cuando el camino se hace largo
C G
canto contigo bajo el sol
Am C D
abro la puerta de mi casa
Am C D
y entra la luz del alba
CORO
`;
