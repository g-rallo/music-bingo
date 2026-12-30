// Every text the players see, in the three languages.
// The title and description for shared links are in index.html: WhatsApp does not run JavaScript.

const texts = {
  ca: {
    title: "Bingo de Cap\u00a0d'Any 2027",
    intro: 'Escriu el teu nom i juga. No\u00a0hi\u00a0ha dos cartrons iguals!',
    nameLabel: 'Com et dius?',
    nameMissing: 'Escriu el teu nom per jugar.',
    start: 'Vull el meu cartró',
    hint: 'Sona una de les teves? Toca-la! Per desmarcar-la, torna-la a tocar.',
    line: 'Línia!',
    lineShout: 'Crida-ho ben fort!',
    bingo: 'Bingo!',
    bingoText: '{name}, les tens totes!',
    showSongs: 'Mostra les meves cançons',
    happy: 'Feliç 2027!',
    grid: 'El teu cartró',
    count: '{ticked} de {total} cançons marcades',
    notSaved: 'Aquest navegador no desa la partida: no tanquis ni recarreguis la pàgina.',
    loadError: "No s'ha pogut carregar el bingo. Comprova la connexió.",
    tooFewSongs: "Falten cançons: el cartró en necessita {squares} i només n'hi ha {songs}.",
    retry: 'Torna-ho a provar',
  },
  es: {
    title: 'Bingo de Nochevieja 2027',
    intro: 'Escribe tu nombre y juega. ¡No hay dos cartones iguales!',
    nameLabel: '¿Cómo te llamas?',
    nameMissing: 'Escribe tu nombre para jugar.',
    start: 'Quiero mi cartón',
    hint: '¿Suena una de las tuyas? ¡Tócala! Para desmarcarla, tócala otra vez.',
    line: '¡Línea!',
    lineShout: '¡Grítalo bien fuerte!',
    bingo: '¡Bingo!',
    bingoText: '¡{name}, las tienes todas!',
    showSongs: 'Enseñar mis canciones',
    happy: '¡Feliz 2027!',
    grid: 'Tu cartón',
    count: '{ticked} de {total} canciones marcadas',
    notSaved: 'Este navegador no guarda la partida: no cierres ni recargues la página.',
    loadError: 'No se ha podido cargar el bingo. Comprueba la conexión.',
    tooFewSongs: 'Faltan canciones: el cartón necesita {squares} y solo hay {songs}.',
    retry: 'Volver a intentarlo',
  },
  en: {
    title: "New Year's Bingo 2027",
    intro: 'Enter your name and play. No two cards are the same!',
    nameLabel: "What's your name?",
    nameMissing: 'Enter your name to play.',
    start: 'Get my card',
    hint: 'Is one of yours playing? Tap it! To undo, tap it again.',
    line: 'Line!',
    lineShout: 'Shout it out loud!',
    bingo: 'Bingo!',
    bingoText: '{name}, you got them all!',
    showSongs: 'Show my songs',
    happy: 'Happy 2027!',
    grid: 'Your card',
    count: '{ticked} of {total} songs ticked',
    notSaved: 'This browser does not save the game: do not close or reload the page.',
    loadError: 'The bingo could not be loaded. Check your connection.',
    tooFewSongs: 'Not enough songs: the card needs {squares} and there are only {songs}.',
    retry: 'Try again',
  },
};

const phoneLanguage = (navigator.language || '').toLowerCase().split('-')[0];
export const language = Object.hasOwn(texts, phoneLanguage) ? phoneLanguage : 'en';

export function text(key, values = {}) {
  return texts[language][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
}
