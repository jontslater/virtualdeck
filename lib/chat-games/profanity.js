'use strict';
const BLOCK = new Set(['fuck','shit','asshole','bitch','bastard','dick','cunt','piss','slut','whore','faggot','nigger','retard']);
function tokens(text){return String(text||'').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);} 
function containsProfanity(text){return tokens(text).some(t=>BLOCK.has(t));}
function censorProfanity(text){
  return String(text||'').replace(/[A-Za-z']+/g,(w)=>BLOCK.has(w.toLowerCase())?'****':w);
}
module.exports={containsProfanity,censorProfanity};
