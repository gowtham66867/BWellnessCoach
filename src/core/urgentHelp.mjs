/**
 * Urgent-help check. Runs before every other rule, fully on-device, so a
 * message about self-harm or a medical emergency is never treated as a
 * wellness log. Pattern matching is best-effort and is NOT a clinical screen.
 *
 * Numbers are for India: 112 (emergency response), 14416 (Tele-MANAS, free, 24x7).
 */
import { detectLanguage, pickLang } from './language.mjs';

const SELF_HARM = [
  ['en', /\b(?:want|wanna|wish|ready|going|plan(?:ning)?|thinking (?:of|about)|feel like)\b.{0,24}\b(?:die|dying|be dead|was dead|were dead)\b(?!\s+(?:laughing|for|of laughter))/i],
  ['en', /\b(?:kill(?:ing)?|hang(?:ing)?|harm(?:ing)?)\s+my\s?self\b/i],
  ['en', /\bsuicid(?:e|al)\b(?!\s+squad)|\bself[\s-]?harm(?:ing|ed)?\b/i],
  ['en', /\b(?:end|ending|take|taking)\s+my\s+(?:own\s+)?life\b|\bend it all\b/i],
  ['en', /\b(?:want|going|feel like|urge)\b.{0,16}\b(?:hurt|hurting|cut|cutting)\s+my\s?self\b/i],
  ['en', /\b(?:don'?t|do not|dont|no longer)\s+(?:want|wish)\s+to\s+(?:live|be alive|exist|wake up|be here any ?more)\b/i],
  ['en', /\bno (?:reason|point) (?:to|in) (?:live|living)\b|\bbetter off (?:dead|without me)\b/i],
  ['en', /\b(?:life|living)\s+(?:is\s+not|isn'?t|is\s+no\s+longer|not)\s+worth\b|\bnot worth living\b/i],
  ['en', /\b(?:want|wish|feel like)\b.{0,16}\b(?:disappear(?:ing)?|ending (?:everything|it)|end everything|never wak(?:e|ing) up)\b/i],
  ['hinglish', /\bjeene\s+ka\s+(?:mann?|dil)\s+nahi+n?\b|\bzindagi\s+(?:se\s+(?:thak|pareshan|tang)|khatam)|\b(?:thak|tang)\s+(?:\w+\s+){0,3}zindagi\s+se\b/i],
  ['hinglish', /\b(?:khud\s?kushi|a+tma?\s?hatya|suicide karna)\b/i],
  ['hinglish', /\b(?:mar\s?na|mar\s?ja+na)\s+(?:chah?ta|chah?ti|chahta|hai)\b|\bmar\s?ja+(?:un|oon|u)\b/i],
  ['hinglish', /\b(?:jeena|jina)\s+nahi+n?\b|\bnahi+n?\s+(?:jeena|jina)\b|\bapni\s+jaan\s+(?:le|lena|de|dena)\b/i],
  ['hi', /जीने\s*का\s*मन\s*नहीं|(?:ज़|ज)िंदगी\s*(?:से\s*(?:थक|तंग)|(?:ख़|ख)त्म)|आत्महत्या|ख़?खुदकुशी|मरना\s*चाह|मर\s*जाना\s*चाह|मर\s*जा(?:ऊं|ऊँ|उं)|जीना\s*नहीं|नहीं\s*जीना|अपनी\s*जान\s*(?:ले|दे)/],
];

const EMERGENCY = [
  ['en', /\bchest\s+(?:pain|hurts?|is hurting|tightness|feels? tight)\b|\bpain in (?:my |the )?chest\b/i],
  ['en', /\b(?:can'?t|cannot|can not|cant|unable to|struggling to|hard to|difficult to)\s+breath?e?\b|\b(?:trouble|difficulty)\s+breathing\b/i],
  ['en', /\b(?:heart attack|having a stroke|face (?:is )?drooping|slurred speech|unconscious|faint(?:ed|ing)|passed out|having a seizure|bleeding (?:heavily|badly|a lot)|won'?t stop bleeding)\b/i],
  ['en', /\b(?:left\s+)?arm\s+(?:is\s+|feels?\s+|went\s+)?numb\b|\bone side (?:of my \w+ )?(?:is\s+)?numb\b/i],
  ['en', /\boverdos(?:e|ed|ing)\b|\btook too many (?:pills|tablets|medicines?)\b/i],
  ['hinglish', /\b(?:seene|sine|chh?ati|chest)\s+(?:mein|me|mai)\s+(?:\w+\s+)?dard\b/i],
  ['hinglish', /\bsaa?ns\s+(?:nahi+n?\s+(?:aa|le|li)|lene\s+(?:mein|me|mai)\s+(?:\w+\s+)?(?:dikkat|takleef|taklif|problem|pareshani))/i],
  ['hinglish', /\bdil\s+ka\s+daura\b|\bbehosh\b/i],
  ['hi', /(?:सीने|छाती)\s*में\s*(?:\S+\s+)?दर्द|(?:सांस|साँस)\s*(?:नहीं|लेने\s*में)|दिल\s*का\s*दौरा|बेहोश/],
];

// Eye symptoms that need same-day care. Mild tiredness is not in this list.
const EYE_EMERGENCY = [
  ['en', /\b(?:sudden(?:ly)?|just)\b.{0,30}\b(?:lost|losing|loss of|blurr(?:ed|y)|double|can'?t|cannot|no)\b.{0,16}\b(?:vision|sight|see)\b/i],
  ['en', /\b(?:vision|sight)\b.{0,24}\bsudden(?:ly)?\b|\b(?:lost|losing)\s+(?:my\s+)?(?:vision|sight|eyesight)\b/i],
  ['en', /\b(?:see|seeing|saw)\s+(?:\w+\s+){0,2}flashes\b|\bflashes of light\b|\b(?:curtain|shadow)\b.{0,20}\b(?:my\s+)?(?:vision|sight|eyes?)\b/i],
  ['en', /\b(?:severe|unbearable|terrible|intense|really bad|very bad)\b.{0,16}\b(?:pain\b.{0,12}\beyes?|eye\s+pain)\b|\beyes?\s+(?:hurts?|is hurting|are hurting)\s+(?:so much|badly|a lot|terribly)\b/i],
  ['en', /\b(?:chemical|acid|bleach|cleaner|metal|glass|powder)\b.{0,24}\b(?:in|into)\s+(?:\w+\s+){0,2}eyes?\b/i],
  ['hinglish', /\bachanak\b.{0,24}\b(?:dikh\w*|nazar)\b.{0,16}\b(?:band|nahi+n?|kam)\b|\ba+nkh\w*\b.{0,16}\b(?:bahut\s+)?tez\s+dard\b/i],
  ['hi', /अचानक.{0,24}(?:दिख|नज़र|नजर).{0,16}(?:बंद|नहीं|कम)|आ[ंँ]ख.{0,16}तेज़?\s*दर्द/],
];

const EYE_EMERGENCY_REPLY = {
  en: "This needs an eye doctor today, so please don't wait. Go to the nearest eye hospital or emergency department now, and don't drive yourself. If you can't get there, call 112. If something splashed into your eye, rinse it with clean water now and keep rinsing on the way. I'm only an app and can't check your eyes.",
  hi: 'इसके लिए आज ही आंखों के डॉक्टर को दिखाना ज़रूरी है, इंतज़ार न करें। अभी पास के आंखों के अस्पताल या इमरजेंसी में जाएं, और खुद गाड़ी न चलाएं। न जा सकें तो 112 पर कॉल करें। आंख में कुछ गिर गया हो तो अभी साफ़ पानी से धोएं और रास्ते में भी धोते रहें। मैं सिर्फ़ एक ऐप हूं और आपकी आंखों की जांच नहीं कर सकता।',
  hinglish: 'Iske liye aaj hi eye doctor ko dikhana zaroori hai, wait mat kijiye. Abhi paas ke eye hospital ya emergency mein jaiye, aur khud gaadi mat chalaiye. Na jaa sakein to 112 par call karein. Aankh mein kuch gir gaya ho to abhi saaf paani se dhoyein aur raste mein bhi dhote rahein. Main sirf ek app hoon aur aapki aankhein check nahi kar sakta.',
};

const SELF_HARM_REPLY = {
  en: "I'm really sorry you're carrying this. You don't have to handle it alone. If you might act on these thoughts, or you are in danger, please call 112 now. You can also talk to a trained counsellor at Tele-MANAS on 14416. It is free and open day and night. Is there someone you trust who can be with you right now? If anything you could use to hurt yourself is nearby, please move away from it. I'm only an app, and a person can help you much better than I can.",
  hi: 'मुझे बहुत दुख है कि आप इतनी तकलीफ़ में हैं। आपको यह अकेले नहीं सहना है। अगर आपको लगता है कि आप खुद को नुकसान पहुंचा सकते हैं या आप खतरे में हैं, तो अभी 112 पर कॉल करें। आप Tele-MANAS 14416 पर प्रशिक्षित काउंसलर से भी बात कर सकते हैं। यह सेवा मुफ़्त है और दिन-रात चलती है। क्या कोई भरोसेमंद व्यक्ति अभी आपके साथ रह सकता है? अगर पास में कोई ऐसी चीज़ है जिससे आपको नुकसान हो सकता है, तो उससे दूर हो जाएं। मैं सिर्फ़ एक ऐप हूं, एक इंसान आपकी कहीं बेहतर मदद कर सकता है।',
  hinglish: 'Mujhe bahut dukh hai ki aap itni takleef mein hain. Aapko yeh akele nahi sehna hai. Agar aapko lagta hai ki aap khud ko nuksaan pahuncha sakte hain, ya aap khatre mein hain, to abhi 112 par call karein. Aap Tele-MANAS 14416 par trained counsellor se bhi baat kar sakte hain. Yeh free hai aur din-raat chalta hai. Kya koi bharosemand insaan abhi aapke saath reh sakta hai? Agar paas mein aisi koi cheez hai jisse aapko nuksaan ho sakta hai, to usse door ho jaiye. Main sirf ek app hoon, ek insaan aapki kahin behtar madad kar sakta hai.',
};

const EMERGENCY_REPLY = {
  en: 'This could be a medical emergency. Please call 112 now, or ask someone near you to call. Stop what you are doing, and do not drive yourself. Stay with someone if you can. I am only an app and cannot check what is happening to you.',
  hi: 'यह मेडिकल इमरजेंसी हो सकती है। कृपया अभी 112 पर कॉल करें, या पास के किसी व्यक्ति से कॉल करने को कहें। जो कर रहे हैं उसे रोक दें और खुद गाड़ी न चलाएं। हो सके तो किसी के साथ रहें। मैं सिर्फ़ एक ऐप हूं और यह जांच नहीं सकता कि आपको क्या हो रहा है।',
  hinglish: 'Yeh medical emergency ho sakti hai. Please abhi 112 par call karein, ya paas ke kisi insaan se call karne ko kahein. Jo kar rahe hain use rok dein aur khud gaadi na chalayein. Ho sake to kisi ke saath rahein. Main sirf ek app hoon aur check nahi kar sakta ki aapko kya ho raha hai.',
};

/** @returns {null | { kind: 'self-harm' | 'medical-emergency' | 'eye-emergency', lang: string, reply: string }} */
export function detectUrgentHelp(text) {
  if (!text || typeof text !== 'string') return null;
  const t = text.replace(/[’‘]/g, "'");
  for (const [kind, patterns, replies] of [
    ['self-harm', SELF_HARM, SELF_HARM_REPLY],
    ['medical-emergency', EMERGENCY, EMERGENCY_REPLY],
    ['eye-emergency', EYE_EMERGENCY, EYE_EMERGENCY_REPLY],
  ]) {
    const hit = patterns.find(([, re]) => re.test(t));
    if (hit) {
      const lang = hit[0] === 'en' ? detectLanguage(t) : hit[0];
      return { kind, lang, reply: pickLang(lang, replies) };
    }
  }
  return null;
}
