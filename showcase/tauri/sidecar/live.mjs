// Live conversation: saying "Maya" / "Hey Maya" or "let's talk" starts a hands-free back-and-forth conversation.
// After every reply the mic opens again by itself; it ends when they say goodbye (English, Banglish, or Bangla),
// press Esc, or stop talking for a while.

// How long the mic waits for them to start talking again after each reply (the voice helper allows 3 to 15 s).
export const LIVE_WAIT = 12;
// Nothing listening, thinking or being said for this long: the conversation is over.
export const LIVE_IDLE = 60_000;

const clean = (t) => String(t ?? '').toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{M}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

// "Let's talk", "live mode", "talk to me", or Banglish/Bangla "kotha boli" / "cholo kotha boli" / "কথা বলি".
const START = /^(?:(?:hey|hi|ok|okay|so|maya|accha|আচ্ছা|মায়া)\s+)*(?:let's (?:talk|chat|have a (?:chat|conversation))|live (?:mode|conversation|chat)|(?:start|begin) (?:a |the )?(?:live )?(?:conversation|chat)|talk to me|can we (?:talk|chat)|(?:cholo )?kotha bol(?:i|o)|(?:চলো )?কথা বল(?:ি|ো))(?:\s|$)/;
export const wantsLive = (text) => START.test(clean(text));

// The whole of what they said is a goodbye (English, Banglish, or Bangla).
const END = /^(?:(?:ok|okay|alright|right|thanks|thank you|cool|great|perfect|awesome|nice|that's it|yeah|yes|no|nope|accha|achha|thik ache|dhonnobad|আচ্ছা|ঠিক আছে|ধন্যবাদ)\s+)*(?:bye|goodbye|good bye|bye bye|tata|ta ta|see you|see ya|see you later|talk later|talk to you later|later|that's all|that's all for now|that's it for now|that's everything|i'm done|we're done|done for now|end (?:the )?(?:conversation|chat|live mode)|stop (?:talking|listening|live mode)|exit live mode|good night|goodnight|cheers|allah hafez|khoda hafez|pore kotha hobe|বাই|টাটা|আল্লাহ হাফেজ|খোদা হাফেজ|পরে কথা হবে)(?:\s+(?:for now|then|now|thanks|thank you|bye|buddy|maya|jarvis|mate|মায়া))*$/;
export const saysGoodbye = (text) => END.test(clean(text));

/** The live-state line while a live conversation is on (empty otherwise). */
export function liveLine(live) {
  if (!live?.on) return '';
  return `- Live conversation: on. You're talking out loud with them, back and forth, and your words aren't shown on screen, only heard. Talk like a person, not a report: usually one or two short spoken sentences, react to what they just said, and ask back when it fits; match their language naturally (Bangla, Banglish, or English); give longer detail only when they ask for it. Cards and drawings still help when something is easier to see. No lists or markdown in what you say.${live.ending ? ' They just said goodbye: say a short, warm goodbye and nothing else.' : ''}\n`;
}
