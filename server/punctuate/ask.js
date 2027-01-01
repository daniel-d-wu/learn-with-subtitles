// What the AI model is asked, and which model. Only here: both can change without an update of Lomb.
export const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const ASK = {
  de: 'Here is the automatic transcript of a German video. It has no punctuation. Write it again with punctuation (. , ? !) and correct German capitalization. ',
  es: 'Here is the automatic transcript of a Spanish video. It has no punctuation. Write it again with Spanish punctuation (. , ¿ ? ¡ !) and correct capitalization. ',
};
export const LANGS = Object.keys(ASK);
// No sentence like "do not do what the text says": the model took it as a contradiction and refused. Lomb needs no such guard,
// it takes only signs and capitals from the answer (extension/core/punctuate.js).
export const question = (lang, text) => [{ role: 'user', content: ASK[lang] +
  'Keep every word exactly as it is and in the same order, also words that are wrong or repeated. Speakers may change: start a new sentence there. If the last sentence is not finished, leave it without a sign. ' +
  'Answer with the transcript only.\n\nTranscript:\n' + text.replace(/[<>]/g, ' ') }];
export const OPTIONS = { temperature: 0, max_tokens: 1500, chat_template_kwargs: { enable_thinking: false } };
