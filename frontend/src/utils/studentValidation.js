export const MIN_VALID_DOB_YEAR = 1940;

const PLACEHOLDER_EXACT_VALUES = new Set([
  'na', 'n/a', 'none', 'null', 'nil', 'unknown', 'tbd', 'todo', 'pending',
  'test', 'testing', 'dummy', 'sample', 'asdf', 'sdfg', 'dfgh', 'fghj',
  'ghjk', 'qwerty', 'qwert', 'zxcv', 'zxcvb', 'xxx', 'xxxx'
]);

const ACADEMY_FALLBACK_PHONES = new Set(['9544085442']);
const DUMMY_PHONE_DIGITS = new Set(['1234567890', '0123456789', '9876543210']);
const GENERIC_LOCATION_ONLY = new Set();

const KEYBOARD_SEQUENCES = [
  'qwertyuiop', 'poiuytrewq',
  'asdfghjkl', 'lkjhgfdsa',
  'zxcvbnm', 'mnbvcxz',
  'qazwsxedc', 'wsxedcrfv',
  '1234567890', '0987654321',
];

const VOWELS_WITH_Y = new Set('aeiouy'.split(''));
const TRUE_CONSONANTS = new Set('bcdfghjklmnpqrstvwxz'.split(''));

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function containsKeyboardRun(token, minLen = 4) {
  if (token.length < minLen) return false;
  for (const seq of KEYBOARD_SEQUENCES) {
    for (let i = 0; i <= seq.length - minLen; i++) {
      if (token.includes(seq.slice(i, i + minLen))) return true;
    }
  }
  return false;
}

function hasExcessiveConsonants(token) {
  let run = 0;
  for (const ch of token) {
    if (TRUE_CONSONANTS.has(ch)) {
      run += 1;
      if (run >= 5) return true;
    } else {
      run = 0;
    }
  }
  return false;
}

function isGibberishToken(rawToken) {
  const token = rawToken.toLowerCase();
  if (token.length < 4) return false;
  if (containsKeyboardRun(token)) return true;
  if (hasExcessiveConsonants(token)) return true;
  if (new Set(token).size === 1) return true;

  if (token.length >= 6 && [...token.slice(0, 4)].every((ch) => TRUE_CONSONANTS.has(ch))) {
    if (!['sthr', 'schl', 'schm', 'schn', 'schw'].some((p) => token.startsWith(p))) {
      return true;
    }
  }

  if (![...token].some((ch) => VOWELS_WITH_Y.has(ch))) return true;

  const yCount = [...token].filter((ch) => ch === 'y').length;
  if (yCount >= 3 && (yCount / token.length >= 0.25 || token.includes('yy'))) {
    return true;
  }

  if (token.length >= 7) {
    const vowelCount = [...token].filter((ch) => VOWELS_WITH_Y.has(ch)).length;
    if (vowelCount / token.length < 0.15) return true;
  }

  return false;
}

/**
 * Returns true if a non-empty text field looks like dummy text or keyboard mash.
 * Empty / null values return false so callers check missingness explicitly.
 */
export function isPlaceholderText(value) {
  if (value === null || value === undefined) return false;
  const text = String(value).trim();
  if (!text) return false;

  const lower = text.toLowerCase();
  if (PLACEHOLDER_EXACT_VALUES.has(lower)) return true;

  const alnum = lower.replace(/[^a-z0-9]/g, '');
  if (!alnum) return true;

  if (alnum.length >= 2 && new Set(alnum).size === 1) return true;

  const alphaTokens = lower.match(/[a-z]+/g) || [];
  if (alphaTokens.length === 0) return false;

  const longTokens = alphaTokens.filter((tok) => tok.length >= 4);
  if (longTokens.length === 0) return false;

  if (longTokens.some((tok) => containsKeyboardRun(tok))) return true;

  return longTokens.every((tok) => isGibberishToken(tok));
}

/**
 * Normalizes a DOB input ('YYYY-MM-DD', 'DD-MM-YYYY', 'DD/MM/YYYY', 'YYYY/MM/DD')
 * into 'YYYY-MM-DD' if it represents a real calendar date between 1940-01-01 and today.
 * Returns null if blank, invalid, out-of-range, or future.
 */
export function normalizeDobToISO(dobValue) {
  if (!dobValue) return null;
  const raw = String(dobValue).trim();
  if (!raw) return null;

  let year;
  let month;
  let day;

  let m = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    year = parseInt(m[1], 10);
    month = parseInt(m[2], 10);
    day = parseInt(m[3], 10);
  } else {
    m = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (!m) return null;
    day = parseInt(m[1], 10);
    month = parseInt(m[2], 10);
    year = parseInt(m[3], 10);
  }

  if (year < MIN_VALID_DOB_YEAR || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  // Use Date(year, monthIndex, day) to avoid UTC timezone shift and verify calendar day exists
  const checkDate = new Date(year, month - 1, day);
  if (
    checkDate.getFullYear() !== year ||
    checkDate.getMonth() !== month - 1 ||
    checkDate.getDate() !== day
  ) {
    return null;
  }

  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (iso > getTodayISO()) return null;

  return iso;
}

export function isValidStudentDOB(dobValue) {
  return normalizeDobToISO(dobValue) !== null;
}

/**
 * Calculates completed years of age from a valid DOB, or returns null when missing/invalid.
 */
export function calculateAgeFromDOB(dobString) {
  const iso = normalizeDobToISO(dobString);
  if (!iso) return null;

  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  if (age < 0 || age > 120) return null;
  return age;
}

export function normalizePhoneDigits(value) {
  if (!value) return '';
  const digits = String(value).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function isAcademyFallbackPhone(value) {
  if (!value) return false;
  const rawDigits = String(value).replace(/\D/g, '');
  const norm = normalizePhoneDigits(value);
  return ACADEMY_FALLBACK_PHONES.has(norm) || ACADEMY_FALLBACK_PHONES.has(rawDigits);
}

/**
 * Validates a student phone / WhatsApp number.
 * Returns empty string if valid, or a human-readable error message.
 */
export function validateStudentPhone(value, { required = false } = {}) {
  const raw = String(value || '').trim();
  if (!raw) {
    return required ? 'Valid 10-digit parent mobile number is required.' : '';
  }

  const allDigits = raw.replace(/\D/g, '');
  if (!allDigits) return 'Please enter a valid mobile number.';

  const norm = normalizePhoneDigits(raw);

  if (DUMMY_PHONE_DIGITS.has(norm) || (new Set(norm).size === 1 && norm.length >= 10)) {
    return 'Dummy or repeated phone numbers are not allowed.';
  }

  const isIntlNonIndia = raw.startsWith('+') && !allDigits.startsWith('91');
  if (isIntlNonIndia) {
    if (allDigits.length < 10 || allDigits.length > 15) {
      return 'Please enter a valid international number (10 to 15 digits).';
    }
    return '';
  }

  if (norm.length !== 10) {
    return 'Please enter a valid 10-digit mobile number.';
  }
  return '';
}

export function isPlaceholderAddress(value) {
  if (!value) return false;
  return isPlaceholderText(value);
}

export function needsProfileUpdate(student) {
  if (!student) {
    return {
      missingDob: false,
      missingAddress: false,
      missingGuardian: false,
      missingPhone: false,
      isAcademyPhone: false,
      needsAttention: false,
    };
  }
  const missingDob = !isValidStudentDOB(student.dob);
  const addr = String(student.address || '').trim();
  const missingAddress = !addr || isPlaceholderAddress(addr);
  const guard = String(student.guardianName || student.guardian_name || '').trim();
  const missingGuardian = !guard || isPlaceholderText(guard);
  const phoneRaw = String(student.phone || '').trim();
  const waRaw = String(student.whatsapp || '').trim();
  const isAcademyPhone = isAcademyFallbackPhone(phoneRaw) || isAcademyFallbackPhone(waRaw);
  const missingPhone = !phoneRaw || Boolean(validateStudentPhone(phoneRaw, { required: true }));
  return {
    missingDob,
    missingAddress,
    missingGuardian,
    missingPhone,
    isAcademyPhone,
    needsAttention: missingDob || missingAddress || missingGuardian || missingPhone,
  };
}

/**
 * Bulletproof, initial-tolerant, fuzzy student search helper.
 * Resolves Kerala name nuances (e.g. "Fathima naja. P" vs "Fathima naja. M", dots, initials).
 * Matches by Name, Admission/Register No, Phone/WhatsApp, and Parent/Guardian name.
 */
// Light consonant/phonetic skeleton for Kerala English spelling variants (e.g., "Isba mariyam" vs "ISBAH MARYAM", "Fiza" vs "Fizza")
function phoneticKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/ph/g, 'f')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/(?<=[a-z])h/g, '')
    .replace(/[aeiouy]+/g, (m, offset) => (offset === 0 ? m[0] : ''));
}

export function matchStudentSearch(student, rawQuery) {
  if (!rawQuery || typeof rawQuery !== 'string' || !rawQuery.trim()) return true;
  if (!student || typeof student !== 'object') return false;

  const q = rawQuery.toLowerCase().trim();
  const cleanQ = q.replace(/[^a-z0-9]/g, '');
  if (!cleanQ) return true;

  // 1. Admission Number / Register Number Match (Exact or partial)
  const admNo = String(student.admissionNo || student.admission_no || student.registration_no || student.registrationNo || '').toLowerCase();
  if (admNo && (admNo.includes(q) || admNo.replace(/[^a-z0-9]/g, '').includes(cleanQ))) return true;

  // 2. Phone / WhatsApp Match (handles 10-digit suffix, formatted numbers)
  const phone = String(student.phone || student.whatsapp || student.emergency_contact || '').replace(/\D/g, '');
  const qPhone = q.replace(/\D/g, '');
  if (qPhone.length >= 4 && phone.includes(qPhone)) return true;

  // 3. Name Substring Match (Case-insensitive & punctuation-stripped)
  const name = String(student.name || student.student_name || '').toLowerCase();
  const cleanName = name.replace(/[^a-z0-9]/g, '');
  if (name.includes(q) || (cleanQ.length >= 3 && cleanName.includes(cleanQ))) return true;

  // 4. Multi-word / Initial-tolerant + Phonetic Name Match:
  // Split query into words. e.g. "Fathima naja. p" -> major words: ["fathima", "naja"], "Isba mariyam" -> matches "ISBAH MARYAM"
  const queryTokens = q.replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(Boolean);
  const majorTokens = queryTokens.filter(w => w.length >= 2);
  const nameWords = name.replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(Boolean);
  const namePhonetic = phoneticKey(cleanName);

  if (majorTokens.length > 0) {
    const allMajorTokensMatch = majorTokens.every(t => {
      if (name.includes(t) || cleanName.includes(t)) return true;
      const tPh = phoneticKey(t);
      return tPh.length >= 3 && (namePhonetic.includes(tPh) || nameWords.some(nw => phoneticKey(nw).startsWith(tPh) || tPh.startsWith(phoneticKey(nw))));
    });
    if (allMajorTokensMatch) return true;
  }

  // Combined full-name phonetic check (e.g., "isbamariyam" vs "isbahmaryam")
  if (cleanQ.length >= 5) {
    const qPh = phoneticKey(cleanQ);
    if (qPh.length >= 4 && namePhonetic.includes(qPh)) return true;
  }

  // 5. Guardian / Parent Name Match
  const guardian = String(student.guardianName || student.guardian_name || student.parentName || student.fatherName || '').toLowerCase();
  const cleanGuardian = guardian.replace(/[^a-z0-9]/g, '');
  if (guardian && (guardian.includes(q) || (cleanQ.length >= 3 && cleanGuardian.includes(cleanQ)))) return true;
  if (guardian && majorTokens.length > 0 && majorTokens.every(t => guardian.includes(t))) return true;

  return false;
}
