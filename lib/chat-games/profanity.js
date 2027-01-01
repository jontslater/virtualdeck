'use strict';

const BLOCK = new Set(('fuck fucker fucking fucked fuk fck shit shitty shits bullshit asshole assholes ass arse bitch bitches bitchy bastard ' +
  'dick dicks cock cocks cunt cunts piss pissed slut sluts whore whores fag faggot faggots nigger nigga niggers retard retarded ' +
  'twat wanker prick pussy porn porno sex sexy penis vagina boobs tits rape rapist nazi hitler kike spic chink tranny dyke ' +
  'motherfucker jackass dumbass dildo cum jizz stfu wtf kys').split(' '));
const STEMS = /(fuck|shit|nigg|fagg|cunt|whore|bitch|motherf)/;

function clean(word) {
  return word.toLowerCase().replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/[1!]/g, 'i').replace(/0/g, 'o').replace(/[$5]/g, 's');
}

function bad(word) {
  const w = clean(word).replace(/[^a-z]/g, '');
  if (!w) return false;
  if (w === 'scunthorpe' || w === 'shiitake') return false;
  return BLOCK.has(w) || STEMS.test(w);
}

function containsProfanity(text) {
  const s = String(text || '');
  if (/kill\s*(your|ur)\s*self/i.test(s)) return true;
  return s.split(/\s+/).some(bad) || s.split(/[^\p{L}\p{N}@$]+/u).some(bad);
}

function censorProfanity(text) {
  return String(text || '').split(/(\s+)/).map((w) => (bad(w) ? '****' : w)).join('');
}

/** Free text that is safe to show on stream, or '' when it should be dropped. */
function safeFreeText(text, max = 60) {
  const s = String(text || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();
  if (!s || containsProfanity(s)) return '';
  if (/https?:|www\.|\.(com|net|org|gg|tv|io)\b/i.test(s)) return '';
  return s.length > max ? `${s.slice(0, max - 1).trim()}…` : s;
}

module.exports = { containsProfanity, censorProfanity, safeFreeText };
