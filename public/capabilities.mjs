/**
 * Runtime capability & permission inspector for iPhone Safari and Android Chrome.
 * Reports actual browser/runtime state honestly without claiming unproven hardware
 * or offline voice capabilities.
 */

async function safePermissionState(name) {
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return 'unknown (Permissions API unsupported)';
  }
  try {
    const res = await navigator.permissions.query({ name });
    return res.state; // 'granted' | 'denied' | 'prompt'
  } catch {
    // Safari throws TypeError for 'microphone'/'camera' in permissions.query
    return 'prompt-on-use (browser does not pre-query)';
  }
}

function checkLocalStorage() {
  try {
    const k = '__b_coach_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export async function probeRuntimeCapabilities() {
  const isSecure = Boolean(window.isSecureContext);
  const hasSpeechRec = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const hasSpeechSynth = 'speechSynthesis' in window;
  let hasLocalTtsVoice = false;
  if (hasSpeechSynth && typeof window.speechSynthesis.getVoices === 'function') {
    try {
      hasLocalTtsVoice = (window.speechSynthesis.getVoices() || []).some((v) => v && v.localService === true);
    } catch {
      hasLocalTtsVoice = false;
    }
  }
  const hasMediaDevices = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const hasSW = 'serviceWorker' in navigator && isSecure;
  const hasStorage = checkLocalStorage();

  const [micPerm, camPerm] = await Promise.all([
    safePermissionState('microphone'),
    safePermissionState('camera'),
  ]);

  return [
    {
      id: 'secure-context',
      label: 'Trusted Secure Context',
      status: isSecure ? 'available' : 'requires-https',
      detail: isSecure
        ? `Origin ${window.location.origin} is trustworthy.`
        : 'Camera, mic, and Service Worker require localhost or CA-trusted HTTPS (do not bypass certificate warnings).',
    },
    {
      id: 'microphone-stt',
      label: 'Voice Input (Browser SpeechRecognition)',
      status: !isSecure ? 'requires-https' : hasSpeechRec ? 'consent-gated-cloud-possible' : 'unavailable',
      detail: !isSecure
        ? 'Requires trusted HTTPS/localhost. Fallback: typed input.'
        : hasSpeechRec
        ? `Web Speech API present (permission: ${micPerm}). OFF by default: browsers may send mic audio to a web service; offline recognition is NOT assumed or verified.`
        : 'Web SpeechRecognition not exposed in this browser. Fallback: typed input.',
    },
    {
      id: 'speaker-tts',
      label: 'Voice Output (Local-Only speechSynthesis)',
      status: !hasSpeechSynth ? 'unavailable' : hasLocalTtsVoice ? 'local-voice-reported' : 'text-fallback-only',
      detail: !hasSpeechSynth
        ? 'speechSynthesis unavailable; responses remain readable in chat.'
        : hasLocalTtsVoice
        ? 'Browser reports a localService=true voice (browser-reported metadata; not independently verified on devices).'
        : 'No browser-reported localService=true voice detected; falls back to text-only so personal text is not sent to a network voice.',
    },
    {
      id: 'camera-preview',
      label: 'Glasses Camera Stand-in',
      status: !isSecure ? 'requires-https' : hasMediaDevices ? 'available' : 'unavailable',
      detail: !isSecure
        ? 'Requires trusted HTTPS/localhost.'
        : hasMediaDevices
        ? `getUserMedia present (permission: ${camPerm}). Text in photos is read on this phone.`
        : 'getUserMedia unavailable in this browser.',
    },
    {
      id: 'offline-cache',
      label: 'Offline Shell Cache (PWA)',
      status: hasSW ? 'available-unverified-device' : 'unavailable',
      detail: hasSW
        ? 'Service Worker API available; real iPhone/Android Airplane Mode reload must be tested on device.'
        : 'Requires trusted HTTPS/localhost.',
    },
    {
      id: 'local-memory',
      label: 'On-Device Local Storage',
      status: hasStorage ? 'available' : 'unavailable',
      detail: hasStorage
        ? 'localStorage active. Typed entries stay on-device unless you enable a cloud option (mic/TTS audio follows browser speech policies).'
        : 'localStorage blocked (private mode?); session memory is volatile.',
    },
    {
      id: 'physio-sensors',
      label: 'Physiological Sensors (HR/SpO2/REM)',
      status: 'unavailable-hardware',
      detail: 'B by Lenskart glasses have camera, mics, and speakers only — never fabricated.',
    },
    {
      id: 'cloud-ocr-stubs',
      label: 'Photo Reading & Internet Answers',
      status: 'available',
      detail: 'Photos are read on this phone with Tesseract. Weather, air quality and Wikipedia are live when Internet answers is on. Cloud sync is not built.',
    },
  ];
}
