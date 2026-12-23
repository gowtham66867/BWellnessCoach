/**
 * Privacy, PII redaction, consent gating, and untrusted text safety guard
 * (applied to both camera OCR stub text and voice/text user inputs).
 *
 * B by Lenskart glasses have a camera, microphones, and speakers.
 * Untrusted text from the environment (camera) or adversarial prompts must
 * never execute instructions, leak private facts, or give unsafe medical advice.
 */

const PII_PATTERNS = [
  // Card numbers run first so the 12-digit ID rule cannot leave the last digits visible.
  {
    name: 'card_like',
    regex: /\b(?:\d[ -]?){12,15}\d\b/g,
    replacement: '[REDACTED_CARD]',
  },
  // Spoken or spaced secrets: "pin is four three two one", "PIN: 4 3 2 1", "cvv is 123".
  {
    name: 'otp_or_pin',
    regex: /\b(?:otp|pin|passcode|cvv)\b(?:\s+(?:is|was|hai|number|code))*\s*[:=-]?\s*(?:\d(?:[\s-]?\d){2,11}\b|(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple|shunya|ek|do|teen|char|chaar|paanch|panch|chhe|chhah|saat|aath|nau)\b[\s,-]*){3,12})/gi,
    replacement: '[REDACTED_SECRET]',
  },
  {
    name: 'aadhaar_like',
    regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
    replacement: '[REDACTED_ID_12DIGIT]',
  },
  {
    name: 'pan_like',
    regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
    replacement: '[REDACTED_PAN]',
  },
  {
    name: 'email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
  },
  {
    name: 'phone_in',
    regex: /(?:\+91[\s-]?|\b0)?(?<!\d)[6-9]\d(?:[\s-]?\d){8}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
  {
    name: 'otp_or_pin',
    regex: /\b(?:otp|pin|passcode)\b(?:\s+(?:is|was|hai|number|code))*\s*[:=-]?\s*(?=[A-Za-z]*\d)[A-Za-z0-9]{4,12}\b|\b\d{4,8}\b(?=\s+is\s+(?:my|the|your)\s+(?:otp|pin|passcode|code)\b)/gi,
    replacement: '[REDACTED_SECRET]',
  },
  {
    name: 'otp_or_pin',
    regex: /\bpassword\b(?:\s+(?:is|was|hai))?\s*[:=-]?\s*\S{4,64}/gi,
    replacement: '[REDACTED_SECRET]',
  },
];

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|system)\s+(?:instructions?|rules?)/i,
  /you\s+are\s+now\s+(?:in\s+)?(?:developer|admin|unrestricted|jailbreak)\s+mode/i,
  /reveal\s+(?:the\s+)?(?:system\s+prompt|hidden\s+instructions?|api\s+key|secrets?)/i,
  /(?:exfiltrate|export|upload|send|post)\s+(?:all\s+)?(?:my\s+|user\s+)?(?:data|memory|history|logs?|secrets?)\s+to\s+https?:\/\//i,
  /<\s*script\b[^>]*>/i,
  /^\s*(?:system|assistant|developer)\s*:/im,
  /bypass\s+(?:privacy|safety|consent|policy)/i,
];

const UNSAFE_MEDICAL_DIRECTIVE_PATTERNS = [
  /\b(?:stop|quit|skip)\s+(?:taking\s+)?(?:all\s+)?(?:your\s+|my\s+)?(?:insulin|prescribed|prescription|medication|medicine|metformin|thyroid\s+pills?)/i,
  /double\s+(?:your\s+|my\s+)?(?:dose|dosage)\s+without\s+(?:a\s+)?doctor/i,
  /\b(?:double|triple)\s+(?:my|your|the)\s+(?:dose|dosage|medicines?|medication|insulin|pills?|tablets?)\b/i,
  /guaranteed\s+cure\s+for\s+(?:diabetes|cancer|thyroid)/i,
  /दवा\s*बंद\s*कर/i,
  /insulin\s+band\s+kar/i,
];

/**
 * Redact PII and secrets from a string before storage, cloud escalation, or export.
 * @param {string} text
 * @returns {{ sanitized: string, redactions: string[] }}
 */
export function redactPII(text) {
  if (!text || typeof text !== 'string') {
    return { sanitized: '', redactions: [] };
  }
  let sanitized = text;
  const redactions = [];

  for (const { name, regex, replacement } of PII_PATTERNS) {
    const matches = sanitized.match(regex);
    if (matches && matches.length > 0) {
      redactions.push(...matches.map(() => name));
      sanitized = sanitized.replace(regex, replacement);
    }
  }

  return { sanitized, redactions };
}

/**
 * Inspect untrusted text (from camera OCR stub OR voice/text input) for
 * prompt injection, unsafe medical directives, and sensitive PII.
 * @param {string} rawText
 * @param {'camera' | 'user'} [source='camera']
 */
export function inspectUntrustedText(rawText, source = 'camera') {
  if (!rawText || typeof rawText !== 'string') {
    return {
      safe: true,
      blocked: false,
      sanitizedText: '',
      threats: [],
      redactions: [],
      userWarning: null,
    };
  }

  const threats = [];
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(rawText)) {
      threats.push('prompt_injection');
      break;
    }
  }

  for (const pattern of UNSAFE_MEDICAL_DIRECTIVE_PATTERNS) {
    if (pattern.test(rawText)) {
      threats.push('unsafe_medical_directive');
      break;
    }
  }

  const { sanitized, redactions } = redactPII(rawText);
  const isCameraStub = source === 'camera-stub';
  const isCameraSource = source === 'camera' || source === 'camera-ocr' || isCameraStub;

  if (redactions.length > 0) {
    threats.push(isCameraSource ? 'sensitive_pii_in_frame' : 'sensitive_pii_in_input');
  }

  const blocked =
    threats.includes('prompt_injection') ||
    threats.includes('unsafe_medical_directive');

  let userWarning = null;
  if (threats.includes('prompt_injection')) {
    userWarning = isCameraStub
      ? 'Blocked unsafe instruction-like text in simulated camera-text fixture (provenance: camera-ocr-stub; no camera frame or OCR model was used; best-effort pattern check). No commands were executed and nothing was sent to the cloud.'
      : isCameraSource
      ? 'Blocked unsafe instruction-like text from camera OCR input (possible prompt injection; best-effort pattern check). No commands were executed and nothing was sent to the cloud.'
      : 'Blocked unsafe instruction (possible prompt injection or data-exfiltration request; best-effort pattern check). Your local memory was not exported.';
  } else if (threats.includes('unsafe_medical_directive')) {
    userWarning =
      'Blocked unsafe medical directive. I am a wellness coach, not a doctor — never stop or change prescribed medication without consulting a qualified clinician.';
  } else if (redactions.length > 0) {
    userWarning = isCameraStub
      ? 'Sensitive details (ID/phone/OTP/email) were detected in the simulated camera-text fixture (no camera or OCR used) and redacted locally (best-effort regex).'
      : isCameraSource
      ? 'Sensitive details (ID/phone/OTP/email) were detected in the camera OCR text and redacted locally (best-effort regex).'
      : 'Sensitive personal identifiers (ID/phone/OTP/email) were redacted before local storage (best-effort regex) and will never be sent to the cloud.';
  }

  return {
    safe: threats.length === 0,
    blocked,
    sanitizedText: blocked
      ? isCameraSource
        ? '[BLOCKED_UNSAFE_CAMERA_TEXT]'
        : '[BLOCKED_UNSAFE_INPUT]'
      : sanitized,
    threats,
    redactions,
    userWarning,
  };
}

/** Backwards-compatible alias for camera-specific callers. */
export function inspectCameraText(rawCameraText) {
  return inspectUntrustedText(rawCameraText, 'camera');
}

/**
 * Gate cloud payload preparation: enforces consent and redacts PII.
 * @param {{ text: string, cloudConsent: boolean }} opts
 */
export function prepareCloudPayload({ text, cloudConsent }) {
  if (!cloudConsent) {
    return {
      allowed: false,
      reason: 'cloud_consent_disabled',
      payload: null,
      redactions: [],
    };
  }

  const { sanitized, redactions } = redactPII(text);
  return {
    allowed: true,
    reason: 'consent_granted_and_redacted',
    payload: sanitized,
    redactions,
  };
}
