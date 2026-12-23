/**
 * Local-first Meal Check-In (Food pillar).
 *
 * - Accepts explicit user-entered foods and rough portions.
 * - Asks rather than guesses when food input is empty or "unknown".
 * - Never estimates calories, macros, or micronutrients, never diagnoses,
 *   never imposes restrictions, and never assumes allergies or conditions.
 * - Requires explicit user confirmation (with Edit / Cancel) before logging.
 */

import { inspectUntrustedText } from './privacy.mjs';
import { pickLang } from './language.mjs';
import { PROVENANCE } from './memory.mjs';

export const MEAL_LABELS = ['breakfast', 'lunch', 'dinner', 'snack', 'meal'];
export const PORTION_LEVELS = ['light', 'moderate', 'heavy', 'unspecified'];

const UNKNOWN_FOOD_RE = /^(?:unknown|not\s*sure|don'?t\s*know|dk|nothing|none|na|n\/a|pata\s*nahi|kuch\s*nahi|\?+)$/i;

/**
 * Parse comma/and/aur-separated food items into a clean list without inventing items.
 */
export function parseFoodItems(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  return rawText
    .split(/[,;\n]+|\s+(?:and|aur|with)\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !UNKNOWN_FOOD_RE.test(s));
}

/**
 * Build a confirmation draft for a local meal check-in without saving it yet.
 */
export function createMealDraft({
  itemsText = '',
  mealLabel = 'meal',
  portion = 'unspecified',
  lang = 'en',
} = {}) {
  const safeMeal = MEAL_LABELS.includes(mealLabel) ? mealLabel : 'meal';
  const safePortion = PORTION_LEVELS.includes(portion) ? portion : 'unspecified';
  const raw = String(itemsText || '').trim();

  if (!raw || UNKNOWN_FOOD_RE.test(raw)) {
    return {
      valid: false,
      status: 'needs-input',
      reason: 'empty_or_unknown_food',
      prompt: pickLang(lang, {
        en: 'What did you eat or drink? Enter at least one item (for example: "2 rotis, dal, cucumber") — I will not guess.',
        hi: 'आपने क्या खाया या पिया? कम से कम एक चीज़ लिखें (जैसे: "2 रोटी, दाल") — मैं अनुमान नहीं लगाऊंगा।',
        hinglish: 'Aapne kya khaya ya piya? Kam se kam ek item likhein (jaise: "2 roti, dal") — main guess nahi karunga.',
      }),
    };
  }

  const inspection = inspectUntrustedText(raw, 'user');
  if (inspection.blocked) {
    return {
      valid: false,
      status: 'blocked',
      reason: inspection.threats.join(','),
      prompt: inspection.userWarning,
    };
  }

  const foods = parseFoodItems(inspection.sanitizedText);
  if (foods.length === 0) {
    return {
      valid: false,
      status: 'needs-input',
      reason: 'empty_or_unknown_food',
      prompt: pickLang(lang, {
        en: 'Please enter the foods you had so I can log them accurately without guessing.',
        hi: 'कृपया अपने भोजन का नाम लिखें ताकि मैं बिना अनुमान लगाए इसे दर्ज कर सकूं।',
        hinglish: 'Please apne khane ke items likhein taaki main bina guess kiye log kar sakun.',
      }),
    };
  }

  const unknowns = [
    'Exact nutrient quantities (kcal, protein, carbs, fat) are unknown and not estimated.',
    'Allergies, intolerances, and medical conditions are not assumed.',
  ];
  const hasUnknownFoods = inspection.sanitizedText.split(/[,;\n]+|\s+(?:and|aur|with)\s+/i).some((s) => UNKNOWN_FOOD_RE.test(s.trim()));
  if (hasUnknownFoods) unknowns.unshift('Some foods are unknown; only named items are included.');
  if (safePortion === 'unspecified') {
    unknowns.unshift('Rough portion size is unspecified (you can edit it or leave it unspecified).');
  }

  const draft = {
    hasUnknownFoods,
    valid: true,
    status: 'pending-confirmation',
    mealLabel: safeMeal,
    foods,
    portion: safePortion,
    provenance: PROVENANCE.USER_ENTERED,
    redactions: inspection.redactions,
    localOnly: inspection.redactions.length > 0,
    unknowns,
    lang,
  };

  draft.nextStep = suggestModestMealNextStep(draft, lang);
  return draft;
}

/**
 * Modest, optional next step grounded ONLY in the user's confirmed meal inputs.
 * Never claims nutrient quantities, diagnoses, imposes restrictions, or assumes
 * allergies or medical conditions.
 */
export function suggestModestMealNextStep(draft, lang = 'en') {
  const portion = draft?.portion || 'unspecified';
  const mealLabel = draft?.mealLabel || 'meal';
  const joined = (draft?.foods || []).join(' ').toLowerCase();
  const hasWaterOrTea = /\b(water|paani|pani|tea|chai|buttermilk|chaas|lassi|soup|broth)\b/i.test(joined);

  let core;
  if (portion === 'heavy') {
    core = pickLang(lang, {
      en: 'Optional next step: if comfortable, a gentle 10-minute stroll or a few sips of water can help you feel settled.',
      hi: 'वैकल्पिक अगला कदम: यदि सहज लगे, तो 10 मिनट की हल्की चहलकदमी या थोड़ा पानी पीना आरामदायक हो सकता है।',
      hinglish: 'Optional next step: agar comfortable lage, toh 10 min ki halki walk ya thoda paani peena accha lag sakta hai.',
    });
  } else if (portion === 'light' || mealLabel === 'snack') {
    core = pickLang(lang, {
      en: 'Optional next step: check in with your hunger/energy in an hour or two and sip water as needed.',
      hi: 'वैकल्पिक अगला कदम: एक-दो घंटे में अपनी भूख/ऊर्जा देखें और जरूरत के अनुसार पानी पिएं।',
      hinglish: 'Optional next step: 1-2 ghante mein apni hunger/energy notice karein aur zaroorat ke hisaab se paani piyein.',
    });
  } else if (!hasWaterOrTea) {
    core = pickLang(lang, {
      en: 'Optional next step: a glass of water alongside or after your meal if it fits your routine.',
      hi: 'वैकल्पिक अगला कदम: यदि आपकी दिनचर्या के अनुकूल हो, तो भोजन के साथ या बाद में एक गिलास पानी पिएं।',
      hinglish: 'Optional next step: agar suit kare toh meal ke saath ya baad mein ek glass paani le sakte hain.',
    });
  } else {
    core = pickLang(lang, {
      en: 'Optional next step: give your eyes a brief screen-free pause while finishing your meal.',
      hi: 'वैकल्पिक अगला कदम: भोजन के समय स्क्रीन से थोड़ा दूर रहकर आंखों को आराम दें।',
      hinglish: 'Optional next step: meal ke waqt screen se thoda break lekar aankhon ko aaram dein.',
    });
  }

  const disclaimer = pickLang(lang, {
    en: 'No calories/macros estimated; adjust freely for your own needs.',
    hi: 'कोई कैलोरी/पोषक तत्व अनुमानित नहीं हैं; अपनी आवश्यकता के अनुसार चुनें।',
    hinglish: 'Koi calories/macros estimate nahi kiye gaye; apni needs ke hisaab se decide karein.',
  });

  return `${core} (${disclaimer})`;
}

/**
 * Format a confirmed meal draft into a concise local summary string for MemoryStore.
 */
export function formatConfirmedMealSummary(draft) {
  const portionPart = draft.portion === 'unspecified' ? 'portion: unspecified' : `portion: ${draft.portion}`;
  return `${draft.mealLabel}: ${draft.foods.join(', ')} (${portionPart})${draft.hasUnknownFoods ? '; some foods unknown' : ''}`;
}
