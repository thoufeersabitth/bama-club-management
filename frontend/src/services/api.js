import React from 'react';
import axios from 'axios';
import { SAMPLE_STUDENTS, INITIAL_BRANCHES, BELT_LEVELS, WHATSAPP_TEMPLATES, INITIAL_STAFF, getBranchKeyFromStr } from './initialData';
import {
  calculateAgeFromDOB,
  isAcademyFallbackPhone,
  normalizeDobToISO,
  normalizePhoneDigits,
  validateStudentPhone
} from '../utils/studentValidation';

const API_BASE = 'https://bama-club-backend.fly.dev/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
});

export const SUPABASE_CONFIG = {
  url: 'https://lhcnfcsrpwgauhvaqkty.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxoY25mY3NycHdnYXVodmFxa3R5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk2NzEyMDUsImV4cCI6MjEwNTI0NzIwNX0.U1AzXgeC09ANzzPJjvJI4x_3V7TuMd5RJ6lCRXjwX58',
  bucket: 'cadet-photos'
};

// Automatic one-time cache purge for clean roster deduplication & branch sync
export const BAMA_DATA_VERSION = 'v23_grading_pagination_all_branches_fix';
if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
  try {
    if (localStorage.getItem('bama_data_version') !== BAMA_DATA_VERSION) {
      // PRESERVE ANY UNSYNCED / OFFLINE CADETS BEFORE FLUSHING STALE CACHE
      let unsyncedCadets = [];
      try {
        const raw = localStorage.getItem('bama_cadets_roster') || localStorage.getItem('bama_students') || '[]';
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          unsyncedCadets = parsed.filter(s => s && (s._is_pending_sync || (s.id && String(s.id).startsWith('std-'))));
        }
      } catch (err) {}

      localStorage.removeItem('bama_cadets_roster');
      localStorage.removeItem('bama_students');
      localStorage.removeItem('bama_cadets');
      localStorage.removeItem('bama_students_list');
      localStorage.removeItem('bama_branches');
      localStorage.removeItem('bama_branches_list');
      localStorage.removeItem('bama_custom_branches');
      localStorage.removeItem('bama_active_branch');

      if (unsyncedCadets.length > 0) {
        localStorage.setItem('bama_cadets_roster', JSON.stringify(unsyncedCadets));
        localStorage.setItem('bama_pending_cadet_creations', JSON.stringify(unsyncedCadets));
      }

      localStorage.setItem('bama_data_version', BAMA_DATA_VERSION);
    }
  } catch (e) {}
}

// Extract authoritative branch name from explicit shift/batch timing text
export const getBranchNameFromShift = (shiftStr) => {
  if (!shiftStr || typeof shiftStr !== 'string') return null;
  const s = shiftStr.toLowerCase().trim();
  if (!s || s === 'all' || s === 'undefined' || s === 'null') return null;

  if (s.includes('kick')) return 'KICK BOXING PULIKKAL';
  if (s.includes('ganapath')) return 'GANAPATH V H S S FEROKE';
  if (s.includes('chanda') || s.includes('gmup')) return 'GMUP SCHOOL CHANDA';
  if (s.includes('ansar')) return 'ANSARAR SCHOOL';
  if (s.includes('kanjiraparaba') || s.includes('gmlp')) return 'GMLP SCHOOL KANJIRAPARABA KDY';
  if (s.includes('pengad') || s.includes('btamup') || s.includes('btmamup')) return 'BTAMUP SCHOOL PENGAD';
  if (s.includes('airport')) return 'AIRPORT KARATE';
  if (s.includes('koonol')) return 'AMLP SCHOOL KOONOLMADU';
  if (s.includes('neerad')) return 'AMLP SCHOOL NEERAD';
  if (s.includes('chungam')) return 'Chungam Branch';
  if (s.includes('feroke') && !s.includes('ganapath')) return 'Feroke Branch';
  if (s.includes('pulikkal') || s.includes('head office')) return 'Pulikkal Branch (Head Office)';
  return null;
};

/**
 * Authoritative Canonical Branch Resolver for all 11 BAMA Dojo Branches
 * Resolves UUID, code, name, shift string, or object with 100% accuracy.
 */
export const getStandardBranchName = (val, branchesList = []) => {
  if (!val) return 'Pulikkal Branch (Head Office)';
  if (typeof val === 'object') {
    val = val.name || val.branch_name || val.id || val.code || '';
  }
  const s = String(val).trim();
  if (!s) return 'Pulikkal Branch (Head Office)';

  // 1. Direct match with branchesList if provided
  if (Array.isArray(branchesList) && branchesList.length > 0) {
    const sLow = s.toLowerCase();
    const found = branchesList.find(b => 
      String(b.id || '').toLowerCase() === sLow ||
      String(b.name || '').toLowerCase() === sLow ||
      String(b.code || '').toLowerCase() === sLow
    );
    if (found && found.name) return found.name;
  }

  const sLow = s.toLowerCase();

  // Kick boxing must be tested BEFORE pulikkal
  if (sLow.includes('3bf0add8') || sLow.includes('bd5c0955') || sLow.includes('bama-kbp-01') || sLow.includes('bama-dojo-10') || sLow.includes('kick')) {
    return 'KICK BOXING PULIKKAL';
  }
  if (sLow.includes('c6602171') || sLow.includes('4d04730d') || sLow.includes('plk-01') || sLow.includes('pulikkal') || sLow.includes('head office')) {
    return 'Pulikkal Branch (Head Office)';
  }
  if (sLow.includes('f1e4df64') || sLow.includes('bama-gmup-01') || sLow.includes('chanda') || sLow.includes('gmup')) {
    return 'GMUP SCHOOL CHANDA';
  }
  if (sLow.includes('0bde2093') || sLow.includes('3cbb7511') || sLow.includes('bama-ans-01') || sLow.includes('bama-dojo-09') || sLow.includes('ansar')) {
    return 'ANSARAR SCHOOL';
  }
  if (sLow.includes('182c10b2') || sLow.includes('bama-gmlp-01') || sLow.includes('kanjiraparaba') || sLow.includes('gmlp')) {
    return 'GMLP SCHOOL KANJIRAPARABA KDY';
  }
  if (sLow.includes('f7003ca2') || sLow.includes('b226a5e3') || sLow.includes('bama-bta-01') || sLow.includes('bama-dojo-07') || sLow.includes('pengad') || sLow.includes('btamup') || sLow.includes('btmamup')) {
    return 'BTAMUP SCHOOL PENGAD';
  }
  if (sLow.includes('9aed244a') || sLow.includes('bama-gan-01') || sLow.includes('ganapath')) {
    return 'GANAPATH V H S S FEROKE';
  }
  if (sLow.includes('6eccd83a') || sLow.includes('4348ee03') || sLow.includes('bama-air-01') || sLow.includes('bama-dojo-010') || sLow.includes('airport')) {
    return 'AIRPORT KARATE';
  }
  if (sLow.includes('4d38ae92') || sLow.includes('koonolmadu') || sLow.includes('koonol') || sLow.includes('bama-dojo-12')) {
    return 'AMLP SCHOOL KOONOLMADU';
  }
  if (sLow.includes('af13fe03') || sLow.includes('b65c2bbc') || sLow.includes('bama-amlp-01') || sLow.includes('bama-dojo-05') || sLow.includes('neerad') || (sLow.includes('amlp') && !sLow.includes('koonol'))) {
    return 'AMLP SCHOOL NEERAD';
  }
  if (sLow.includes('e2dd8c32') || sLow.includes('17e47ded') || sLow.includes('cgm-02') || sLow.includes('chungam')) {
    return 'Chungam Branch';
  }
  if (sLow.includes('3ba86860') || sLow.includes('0d4a652e') || sLow.includes('frk-03') || sLow.includes('frk-04') || sLow.includes('feroke')) {
    return 'Feroke Branch';
  }

  // If not a UUID string, return the original trimmed name
  if (!s.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
    return s;
  }

  return 'Pulikkal Branch (Head Office)';
};

/**
 * Automatically compress any base64/dataURL photo into a lightweight 20KB WebP photo
 * and upload to Supabase Storage bucket. Returns public CDN URL.
 */
export const compressAndUploadCadetPhoto = async (photoSrc, cadetIdentifier = 'cadet') => {
  if (!photoSrc || typeof photoSrc !== 'string') return '';
  // If already an HTTP/HTTPS URL, don't re-upload
  if (photoSrc.startsWith('http://') || photoSrc.startsWith('https://')) {
    return photoSrc;
  }
  // Only compress/upload data URLs
  if (!photoSrc.startsWith('data:image')) {
    return photoSrc;
  }

  try {
    const compressedBlob = await new Promise((resolve, reject) => {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_DIM = 300;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_DIM) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          }
        } else {
          if (height > MAX_DIM) {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else {
            canvas.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.82);
          }
        }, 'image/webp', 0.82);
      };
      img.onerror = () => resolve(null);
      img.src = photoSrc;
    });

    if (!compressedBlob) return photoSrc;

    const cleanId = String(cadetIdentifier).replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `cadet_${cleanId}_${Date.now()}.webp`;
    const uploadUrl = `${SUPABASE_CONFIG.url}/storage/v1/object/${SUPABASE_CONFIG.bucket}/${filename}`;

    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_CONFIG.anonKey,
        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
        'Content-Type': 'image/webp',
        'x-upsert': 'true'
      },
      body: compressedBlob
    });

    if (res.ok) {
      const publicCdnUrl = `${SUPABASE_CONFIG.url}/storage/v1/object/public/${SUPABASE_CONFIG.bucket}/${filename}`;
      return publicCdnUrl;
    }
  } catch (err) {
    console.warn('[Storage] Photo compression/upload fallback:', err);
  }

  return photoSrc;
};

/**
 * Automatically compress any branch image into a lightweight ~20KB WebP photo (16:9 banner)
 * and upload directly to Supabase Storage bucket. Returns public CDN URL.
 */
export const compressAndUploadBranchPhoto = async (photoSrc, branchIdentifier = 'branch') => {
  if (!photoSrc) return '';
  if (typeof photoSrc === 'string' && (photoSrc.startsWith('http://') || photoSrc.startsWith('https://'))) {
    return photoSrc;
  }

  try {
    const compressedBlob = await new Promise((resolve) => {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        // Standard 16:9 widescreen banner dimensions, optimized for ~20KB WebP
        const targetWidth = 560;
        const targetHeight = 315;
        const targetAspect = targetWidth / targetHeight;
        const sourceAspect = img.width / img.height;

        let sx = 0;
        let sy = 0;
        let sWidth = img.width;
        let sHeight = img.height;

        if (sourceAspect > targetAspect) {
          sWidth = Math.round(img.height * targetAspect);
          sx = Math.round((img.width - sWidth) / 2);
        } else {
          sHeight = Math.round(img.width / targetAspect);
          sy = Math.round((img.height - sHeight) / 2);
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, targetWidth, targetHeight);

        // Compress to WebP targeting ~20KB
        canvas.toBlob((blob) => {
          if (blob) {
            if (blob.size > 25000) {
              // If slightly above 25KB, step down quality to strictly keep it ~20KB
              canvas.toBlob((smallerBlob) => {
                resolve(smallerBlob || blob);
              }, 'image/webp', 0.65);
            } else {
              resolve(blob);
            }
          } else {
            canvas.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.72);
          }
        }, 'image/webp', 0.76);
      };

      img.onerror = () => resolve(null);

      if (typeof photoSrc === 'string') {
        img.src = photoSrc;
      } else if (photoSrc instanceof Blob) {
        const reader = new FileReader();
        reader.onload = (e) => { img.src = e.target.result; };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(photoSrc);
      } else {
        resolve(null);
      }
    });

    if (!compressedBlob) return typeof photoSrc === 'string' ? photoSrc : '';

    const cleanId = String(branchIdentifier).replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const filename = `branch_${cleanId}_${Date.now()}.webp`;
    const uploadUrl = `${SUPABASE_CONFIG.url}/storage/v1/object/${SUPABASE_CONFIG.bucket}/${filename}`;

    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_CONFIG.anonKey,
        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
        'Content-Type': 'image/webp',
        'x-upsert': 'true'
      },
      body: compressedBlob
    });

    if (res.ok) {
      const publicCdnUrl = `${SUPABASE_CONFIG.url}/storage/v1/object/public/${SUPABASE_CONFIG.bucket}/${filename}`;
      return publicCdnUrl;
    }
  } catch (err) {
    console.warn('[Storage] Branch photo compression/upload fallback:', err);
  }

  return typeof photoSrc === 'string' ? photoSrc : '';
};

const DUMMY_EXACT_IDS = ['std-101', 'std-102', 'std-103', 'std-104', 'std-105'];
const DUMMY_ADMISSIONS = ['bama-2024-001', 'bama-2024-002', 'bama-2024-003', 'bama-2024-004', 'bama-2024-005'];

export const filterOutDummyCadets = (list) => {
  if (!Array.isArray(list)) return [];
  return list.filter(s => {
    if (!s) return false;
    const sName = s.name || s.student_name;
    if (!sName || String(sName).trim() === '') return false;
    const id = String(s.id || '').toLowerCase().trim();
    const adm = String(s.admissionNo || s.admission_no || '').toLowerCase().trim();
    if (DUMMY_EXACT_IDS.includes(id) || DUMMY_ADMISSIONS.includes(adm)) return false;
    return true;
  });
};

// Safely set localStorage with automatic quota management & garbage collection
export const safeLocalStorageSet = (key, value) => {
  const strVal = typeof value === 'string' ? value : JSON.stringify(value);
  try {
    localStorage.setItem(key, strVal);
  } catch (err) {
    console.warn(`[Storage] Quota exceeded on setting "${key}". Freeing redundant cache...`, err);
    try {
      // 1. Remove redundant duplicate keys (NEVER remove bama_staff or bama_all_users!)
      const redundantKeys = [
        'bama_cadets_roster',
        'bama_students',
        'bama_cadets',
        'bama_backup_data',
        'bama_temp_cache'
      ];
      redundantKeys.forEach(k => {
        if (k !== key) {
          try { localStorage.removeItem(k); } catch (e) {}
        }
      });

      // 2. Retry setting key
      localStorage.setItem(key, strVal);
    } catch (retryErr) {
      console.warn(`[Storage] Second quota retry failed for "${key}". Stripping heavy base64 images...`);
      try {
        // If the key is bama_custom_branches or bama_branches, DO NOT strip images!
        if (key === 'bama_custom_branches' || key === 'bama_branches') {
          try {
            const rawStudents = localStorage.getItem('bama_students_list');
            if (rawStudents) {
              let stParsed = JSON.parse(rawStudents);
              if (Array.isArray(stParsed)) {
                stParsed = stParsed.map(s => {
                  const cleaned = { ...s };
                  ['photo', 'avatar', 'image', 'img'].forEach(p => {
                    if (typeof cleaned[p] === 'string' && cleaned[p].startsWith('data:image')) {
                      cleaned[p] = '';
                    }
                  });
                  return cleaned;
                });
                localStorage.setItem('bama_students_list', JSON.stringify(stParsed));
              }
            }
          } catch (e) {}
          localStorage.setItem(key, strVal);
          return;
        }

        // 3. Strip heavy base64 images from payload so essential data is preserved
        let parsed = typeof value === 'string' ? JSON.parse(value) : value;
        if (Array.isArray(parsed)) {
          const stripped = parsed.map(item => {
            if (!item || typeof item !== 'object') return item;
            const copy = { ...item };
            ['image', 'img', 'photo', 'banner', 'avatar'].forEach(prop => {
              if (typeof copy[prop] === 'string' && copy[prop].startsWith('data:image')) {
                copy[prop] = ''; // drop heavy base64
              }
            });
            return copy;
          });
          localStorage.setItem(key, JSON.stringify(stripped));
        } else if (parsed && typeof parsed === 'object') {
          const copy = { ...parsed };
          ['image', 'img', 'photo', 'banner', 'avatar'].forEach(prop => {
            if (typeof copy[prop] === 'string' && copy[prop].startsWith('data:image')) {
              copy[prop] = '';
            }
          });
          localStorage.setItem(key, JSON.stringify(copy));
        }
      } catch (finalErr) {
        console.error(`[Storage] Failed to store "${key}" even after image stripping:`, finalErr);
      }
    }
  }
};

// Helper for global academy fee default settings
const MONTH_ORDER = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const isMonthOnOrAfterEffective = (monthStr, yearVal, effMonthStr, effYearVal) => {
  if (!effMonthStr || effMonthStr === 'Immediate All') return true;
  const mIdx = MONTH_ORDER.indexOf(monthStr);
  const effIdx = MONTH_ORDER.indexOf(effMonthStr);
  const y = parseInt(yearVal) || 2026;
  const effY = parseInt(effYearVal) || 2026;

  if (y > effY) return true;
  if (y < effY) return false;
  if (mIdx === -1 || effIdx === -1) return true;
  return mIdx >= effIdx;
};

// Calculate multi-month coverage based on billing frequency (Monthly = 1 month, Quarterly = 3 months)
export const getCoveredMonthsFromDate = (joiningDateStr, frequency = 'MONTHLY') => {
  let startYear = 2026;
  let startMonthIdx = new Date().getMonth();
  try {
    const d = new Date(joiningDateStr);
    if (!isNaN(d.getTime())) {
      startYear = d.getFullYear();
      startMonthIdx = d.getMonth();
    }
  } catch (e) {}

  let count = 1;
  const freqUpper = String(frequency || 'MONTHLY').toUpperCase();
  if (freqUpper === 'QUARTERLY' || freqUpper === '3_MONTHS' || freqUpper === 'SCHOOL_BATCH') count = 3;
  else if (freqUpper === 'HALF_YEARLY' || freqUpper === '6_MONTHS') count = 6;
  else if (freqUpper === 'YEARLY' || freqUpper === '12_MONTHS') count = 12;

  const result = [];
  for (let i = 0; i < count; i++) {
    const curMonthIdx = (startMonthIdx + i) % 12;
    const curYear = startYear + Math.floor((startMonthIdx + i) / 12);
    result.push(`${MONTH_ORDER[curMonthIdx]} ${curYear}`);
  }
  return result;
};

export const DEFAULT_FEE_DUE_DAY = 28;

export const getGlobalFeeSettings = () => {
  try {
    const stored = localStorage.getItem('bama_global_fee_settings');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && typeof parsed === 'object') {
        const adm = parseInt(parsed.defaultAdmissionFee);
        const monthly = parseInt(parsed.defaultMonthlyFee);
        const dueDay = parseInt(parsed.feeDueDay);
        if (adm === 1984 || isNaN(adm) || adm < 0) parsed.defaultAdmissionFee = 1000;
        if (isNaN(monthly) || monthly <= 0) parsed.defaultMonthlyFee = 500;
        if (!parsed.defaultFeeFrequency) parsed.defaultFeeFrequency = 'MONTHLY';
        parsed.feeDueDay = (!isNaN(dueDay) && dueDay >= 1 && dueDay <= 31) ? dueDay : DEFAULT_FEE_DUE_DAY;
        return parsed;
      }
    }
  } catch (e) {}
  return {
    defaultAdmissionFee: 1000,
    defaultMonthlyFee: 500,
    defaultFeeFrequency: 'MONTHLY',
    defaultFeeFrequencyMonths: 1,
    feeDueDay: DEFAULT_FEE_DUE_DAY,
    effectiveMonth: 'August',
    effectiveYear: 2026,
    updateExistingStudents: true,
    admissionFeePresets: [0, 500, 1000, 1500, 2000, 2500, 3000],
    monthlyFeePresets: [500, 600, 700, 800, 1000, 1200, 1500, 2000]
  };
};

export const saveGlobalFeeSettings = (settings) => {
  try {
    const current = getGlobalFeeSettings();
    const dueDay = parseInt(settings?.feeDueDay ?? current.feeDueDay);
    const normalized = {
      ...current,
      ...settings,
      feeDueDay: (!isNaN(dueDay) && dueDay >= 1 && dueDay <= 31) ? dueDay : DEFAULT_FEE_DUE_DAY
    };
    localStorage.setItem('bama_global_fee_settings', JSON.stringify(normalized));
    window.dispatchEvent(new Event('bama_fee_settings_updated'));
  } catch (e) {}
};

export const fetchFeeSettings = async () => {
  const localCurrent = getGlobalFeeSettings();
  try {
    const [feeRes, cmsRes] = await Promise.allSettled([
      api.get('/fees/settings/'),
      fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      })
    ]);

    let cloudDueDay = localCurrent.feeDueDay ?? DEFAULT_FEE_DUE_DAY;
    if (cmsRes.status === 'fulfilled' && cmsRes.value?.ok) {
      try {
        const cmsJson = await cmsRes.value.json();
        const cmsData = cmsJson?.data || cmsJson || {};
        const parsedDue = parseInt(cmsData.fee_due_day ?? cmsData.feeDueDay);
        if (!isNaN(parsedDue) && parsedDue >= 1 && parsedDue <= 31) {
          cloudDueDay = parsedDue;
        }
      } catch (e) {}
    }

    if (feeRes.status === 'fulfilled' && feeRes.value?.data?.configuration) {
      const config = feeRes.value.data.configuration;
      const settings = {
        ...localCurrent,
        defaultAdmissionFee: config.default_admission_fee !== undefined ? parseInt(config.default_admission_fee) : 1000,
        defaultMonthlyFee: parseInt(config.default_monthly_fee) || 500,
        feeDueDay: cloudDueDay,
        effectiveMonth: config.effective_month || 'August 2026',
        effectiveYear: 2026,
        updateExistingStudents: config.apply_to_existing_cadets,
        admissionFeePresets: [0, 500, 1000, 1500, 2000, 2500, 3000],
        monthlyFeePresets: [500, 600, 700, 800, 1000, 1200, 1500, 2000]
      };
      saveGlobalFeeSettings(settings);
      return { settings, rateHistory: feeRes.value.data.rate_history };
    }

    if (cloudDueDay !== localCurrent.feeDueDay) {
      const merged = { ...localCurrent, feeDueDay: cloudDueDay };
      saveGlobalFeeSettings(merged);
      return { settings: merged, rateHistory: [] };
    }
  } catch (err) {}
  return { settings: getGlobalFeeSettings(), rateHistory: [] };
};

export const saveFeeSettingsBackend = async (settings) => {
  saveGlobalFeeSettings(settings);
  const dueDay = parseInt(settings?.feeDueDay);
  const safeDueDay = (!isNaN(dueDay) && dueDay >= 1 && dueDay <= 31) ? dueDay : DEFAULT_FEE_DUE_DAY;

  try {
    // Persist fee_due_day in Fly.io GlobalCmsConfig (non-destructive client-side merge)
    mergeCmsConfigBackend({ fee_due_day: safeDueDay }).catch(() => {});
  } catch (e) {}

  try {
    const payload = {
      default_monthly_fee: settings.defaultMonthlyFee,
      default_admission_fee: settings.defaultAdmissionFee,
      effective_month: `${settings.effectiveMonth || 'September'} ${settings.effectiveYear || 2026}`,
      effective_from: settings.effectiveFrom || null
    };
    const res = await api.post('/fees/settings/', payload);
    return res.data;
  } catch (err) {}
};

export const updateBranchFeeSettings = async (branchId, feeData) => {
  try {
    const payload = {};
    if (feeData.monthly_fee !== undefined) payload.monthly_fee = feeData.monthly_fee;
    if (feeData.admission_fee !== undefined) payload.admission_fee = feeData.admission_fee;
    if (feeData.school_batch_fee !== undefined) payload.school_batch_fee = feeData.school_batch_fee;
    if (feeData.billing_mode !== undefined) payload.billing_mode = feeData.billing_mode;

    // Resolve target backend UUID and branch names
    let targetBackendId = (typeof branchId === 'string' && branchId.length > 20 && !branchId.startsWith('branch-')) ? branchId : null;
    let matchedName = null;
    let matchedCode = null;

    try {
      const stored = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
      if (stored) {
        const branches = JSON.parse(stored);
        if (Array.isArray(branches)) {
          const match = branches.find(b => b.id === branchId || b.name === branchId || b.code === branchId);
          if (match) {
            matchedName = match.name;
            matchedCode = match.code;
            if (!targetBackendId && typeof match.id === 'string' && match.id.length > 20 && !match.id.startsWith('branch-')) {
              targetBackendId = match.id;
            }
          }
        }
      }
    } catch (e) {}

    // 1. Update backend if target UUID exists or can be resolved
    if (targetBackendId) {
      try {
        await api.patch('/branches/' + targetBackendId + '/', payload);
      } catch (err) {}
    } else {
      try {
        const ac = new AbortController();
        const timeout = setTimeout(() => ac.abort(), 4000);
        const bRes = await fetch('https://bama-club-backend.fly.dev/api/branches/', { signal: ac.signal });
        clearTimeout(timeout);
        if (bRes.ok) {
          const bData = await bRes.json();
          const list = bData.results || (Array.isArray(bData) ? bData : []);
          const match = list.find(x => 
            (x.id && String(x.id) === String(branchId)) ||
            (x.code && String(x.code).toUpperCase() === String(branchId).toUpperCase()) ||
            (x.name && String(x.name).toLowerCase() === String(branchId).toLowerCase()) ||
            (matchedName && x.name && String(x.name).toLowerCase() === String(matchedName).toLowerCase())
          );
          if (match && match.id) {
            targetBackendId = match.id;
            await api.patch('/branches/' + targetBackendId + '/', payload).catch(() => {});
          }
        }
      } catch (e) {}
    }

    // 2. Update local custom branches
    try {
      const stored = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
      if (stored) {
        const branches = JSON.parse(stored);
        if (Array.isArray(branches)) {
          const updated = branches.map(b => {
            const isMatch = b.id === branchId || 
                            b.name === branchId || 
                            b.code === branchId || 
                            (targetBackendId && b.id === targetBackendId) || 
                            (matchedName && b.name === matchedName);
            if (isMatch) {
              return { 
                ...b, 
                ...payload, 
                monthlyFee: payload.monthly_fee ?? b.monthlyFee, 
                monthly_fee: payload.monthly_fee ?? b.monthly_fee,
                admissionFee: payload.admission_fee ?? b.admissionFee,
                admission_fee: payload.admission_fee ?? b.admission_fee
              };
            }
            return b;
          });
          safeLocalStorageSet('bama_custom_branches', updated);
          safeLocalStorageSet('bama_branches', updated);
        }
      }
    } catch (e) {}

    // 3. Save to dedicated branch fees map under ID, name, and UUID (local + Fly.io cms-config cloud)
    try {
      const storedMap = localStorage.getItem('bama_branch_fees_map');
      const map = storedMap ? JSON.parse(storedMap) : {};
      map[branchId] = { ...(map[branchId] || {}), ...feeData };
      if (targetBackendId) map[targetBackendId] = { ...(map[targetBackendId] || {}), ...feeData };
      if (matchedName) map[matchedName] = { ...(map[matchedName] || {}), ...feeData };
      if (matchedCode) map[matchedCode] = { ...(map[matchedCode] || {}), ...feeData };
      localStorage.setItem('bama_branch_fees_map', JSON.stringify(map));

      // Sync full branch_fees_map to Fly.io GlobalCmsConfig (merged non-destructively on backend)
      try {
        const cmsGet = await fetchWithTimeout(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
          headers: { 'Accept': 'application/json' },
          cache: 'no-store'
        }, 4500);
        const existingCms = (cmsGet && cmsGet.ok) ? await cmsGet.json() : {};
        const existingCloudMap = (existingCms?.branch_fees_map && typeof existingCms.branch_fees_map === 'object')
          ? existingCms.branch_fees_map
          : {};
        const mergedCloudMap = { ...existingCloudMap, ...map };
        await fetchWithTimeout('https://bama-club-backend.fly.dev/api/cms-config/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ branch_fees_map: mergedCloudMap })
        }, 6000);
      } catch (cloudErr) {}
    } catch (e) {}

    invalidateBranchesCache();
    window.dispatchEvent(new Event('bama_branches_updated'));
    window.dispatchEvent(new Event('bama_fee_settings_updated'));
    return true;
  } catch (e) {
    return false;
  }
};

export const getBranchFeeSettings = (branchIdOrName, branchesList = [], programName = '') => {
  const isKickProgram = String(programName || '').toLowerCase().includes('kick');
  const global = getGlobalFeeSettings();
  if (!branchIdOrName || branchIdOrName === 'ALL') {
    return {
      admissionFee: global.defaultAdmissionFee ?? 1000,
      monthlyFee: global.defaultMonthlyFee ?? 500,
      schoolBatchFee: global.defaultSchoolBatchFee ?? 500
    };
  }

  const lookupKey = String(branchIdOrName).toLowerCase().trim();

  let matched = Array.isArray(branchesList) 
    ? branchesList.find(b => 
        String(b.id || '').toLowerCase().trim() === lookupKey || 
        String(b.name || '').toLowerCase().trim() === lookupKey || 
        String(b.code || '').toLowerCase().trim() === lookupKey
      ) 
    : null;

  if (!matched) {
    try {
      const stored = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
      if (stored) {
        const branches = JSON.parse(stored);
        if (Array.isArray(branches)) {
          matched = branches.find(b => 
            String(b.id || '').toLowerCase().trim() === lookupKey || 
            String(b.name || '').toLowerCase().trim() === lookupKey || 
            String(b.code || '').toLowerCase().trim() === lookupKey
          );
        }
      }
    } catch (e) {}
  }

  let mappedFee = {};
  try {
    const storedMap = localStorage.getItem('bama_branch_fees_map');
    if (storedMap) {
      const map = JSON.parse(storedMap);
      for (const [k, v] of Object.entries(map)) {
        const kLow = String(k).toLowerCase().trim();
        if (
          k === branchIdOrName || 
          kLow === lookupKey || 
          (matched && (k === matched.id || kLow === String(matched.name || '').toLowerCase().trim() || kLow === String(matched.code || '').toLowerCase().trim()))
        ) {
          mappedFee = { ...mappedFee, ...v };
        }
      }
    }
  } catch (e) {}

  const rawAdm = mappedFee.admission_fee ?? mappedFee.admissionFee ?? matched?.admission_fee ?? matched?.admissionFee;
  const rawMonthly = mappedFee.monthly_fee ?? mappedFee.monthlyFee ?? matched?.monthly_fee ?? matched?.monthlyFee;
  const rawSchool = mappedFee.school_batch_fee ?? mappedFee.schoolBatchFee ?? matched?.school_batch_fee ?? matched?.schoolBatchFee ?? rawMonthly;

  const bNameStr = String(matched?.name || branchIdOrName || '').toLowerCase();
  const isKick = isKickProgram || bNameStr.includes('kick');
  const defaultAdm = isKick ? 1500 : (global.defaultAdmissionFee ?? 1000);
  const defaultMonthly = isKick ? 1000 : (global.defaultMonthlyFee ?? 500);
  const isDefaultSchool = bNameStr.includes('school') || bNameStr.includes('amlp') || bNameStr.includes('gmlp') || bNameStr.includes('ansar') || bNameStr.includes('btamup');
  const defaultMode = isDefaultSchool ? 'TERM_ONLY' : 'MONTHLY_ONLY';
  const foundMode = mappedFee.billing_mode || mappedFee.billingMode || matched?.billing_mode || matched?.billingMode;
  const rawMode = (foundMode === 'MONTHLY_ONLY' || foundMode === 'TERM_ONLY') ? foundMode : defaultMode;

  let finalAdm = (rawAdm !== undefined && rawAdm !== null && !isNaN(parseInt(rawAdm))) ? parseInt(rawAdm) : defaultAdm;
  let finalMonthly = (rawMonthly !== undefined && rawMonthly !== null && !isNaN(parseInt(rawMonthly))) ? parseInt(rawMonthly) : defaultMonthly;
  let finalSchool = (rawSchool !== undefined && rawSchool !== null && !isNaN(parseInt(rawSchool))) ? parseInt(rawSchool) : (global.defaultSchoolBatchFee ?? 500);

  // Strict Kick Boxing protection: discard old Karate fallback values (1000 adm or <= 600 monthly)
  if (isKick) {
    if (finalAdm === 1000 || !finalAdm) finalAdm = 1500;
    if (finalMonthly <= 600 || !finalMonthly) finalMonthly = 1000;
  }

  return {
    admissionFee: finalAdm,
    monthlyFee: finalMonthly,
    schoolBatchFee: finalSchool,
    billingMode: rawMode
  };
};

// Universal intelligent resolver for student course / discipline
export const resolveDiscipline = (st) => {
  if (!st) return 'Karate (Shotokan)';

  // Non-Karate belt/discipline identifiers ALWAYS outrank default 'Karate (Shotokan)'
  const rawBelt = String(st.currentBelt || st.current_belt || '').trim();
  const beltLow = rawBelt.toLowerCase();
  if (beltLow.includes('kick')) return 'Kick Boxing';
  if (beltLow.includes('box')) return 'Boxing';
  if (beltLow.includes('fit')) return 'Fitness Training';
  if (beltLow.includes('defense')) return 'Self Defense';
  if (beltLow.includes('ladies')) return 'Ladies Special Batch';
  if (beltLow.includes('personal')) return 'Personal Training (1-on-1)';

  const explicit = st.program || st.course || st.discipline;
  const expLow = explicit ? String(explicit).toLowerCase().trim() : '';
  if (explicit && expLow !== '' && expLow !== 'undefined' && expLow !== 'null' && !expLow.includes('karate')) {
    if (expLow.includes('kick')) return 'Kick Boxing';
    if (expLow.includes('box')) return 'Boxing';
    if (expLow.includes('fit')) return 'Fitness Training';
    if (expLow.includes('defense')) return 'Self Defense';
    if (expLow.includes('ladies')) return 'Ladies Special Batch';
    if (expLow.includes('personal')) return 'Personal Training (1-on-1)';
    return explicit;
  }

  const branchStr = String(st.branch_name || st.branchName || st.branch_detail?.name || (typeof st.branch === 'object' ? st.branch?.name : st.branch) || '').toLowerCase();
  if (branchStr.includes('kick')) return 'Kick Boxing';
  if (branchStr.includes('ledies') || branchStr.includes('ladies') || branchStr.includes('fittnaes')) return 'Fitness Training';

  const shiftStr = String(st.shift || '').toLowerCase();
  if (shiftStr.includes('personal')) return 'Personal Training (1-on-1)';
  if (shiftStr.includes('ladies') || shiftStr.includes('ledies')) return 'Ladies Special Batch';
  if (shiftStr.includes('kick')) return 'Kick Boxing';
  if (shiftStr.includes('box')) return 'Boxing';
  if (shiftStr.includes('fit')) return 'Fitness Training';
  if (shiftStr.includes('defense')) return 'Self Defense';

  const medNotes = String(st.medicalNotes || st.medical_notes || '');
  if (medNotes.includes('[PROGRAM:')) {
    const matched = medNotes.match(/\[PROGRAM:([^\]]+)\]/);
    if (matched && matched[1] && !matched[1].toLowerCase().includes('karate')) {
      return matched[1].trim();
    }
  }

  if (expLow.includes('karate') || shiftStr.includes('karate')) return 'Karate (Shotokan)';

  return 'Karate (Shotokan)';
};

// Helper for local persistent storage fallback (Unified across all storage keys & Normalized)
export const getStoredStudents = () => {
  try {
    const keys = ['bama_cadets_roster', 'bama_students', 'bama_cadets', 'bama_students_list'];
    for (const key of keys) {
      const stored = localStorage.getItem(key);
      if (stored !== null && stored !== '[]' && stored !== 'null') {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = filterOutDummyCadets(parsed).map(st => {
            const shiftBranch = getBranchNameFromShift(st.shift);
            const rawBranch = st.branch_name || st.branchName || st.dojo_branch || st.dojoBranch || st.branch_detail?.name || (typeof st.branch === 'object' ? st.branch?.name : st.branch) || st.branch_id || '';
            const normBranch = shiftBranch || getStandardBranchName(rawBranch);
            const branchId = st.branch_id || st.branchId || (typeof st.branch === 'object' ? st.branch?.id : st.branch) || normBranch;

            const adm = st.admissionNo || st.admission_no || st.registration_no || '';
            const admFee = parseFloat(st.admissionFee ?? st.admission_fee ?? 1000);
            const admFlagPaid = st.admissionFeePaid === true || st.admission_fee_paid === true;
            const rawAdmPaid = parseFloat(st.admissionFeePaidAmount ?? st.admission_fee_paid_amount ?? (admFlagPaid ? admFee : 0));
            const admPaid = admFlagPaid ? Math.max(admFee, isNaN(rawAdmPaid) ? 0 : rawAdmPaid) : (isNaN(rawAdmPaid) ? 0 : rawAdmPaid);
            let monthlyFee = parseFloat(st.feeAmount ?? st.fee_amount ?? 500);
            if (isNaN(monthlyFee) || monthlyFee < 100) {
              monthlyFee = 500;
            }
            const monthlyPaid = parseFloat(st.initialPaidAmount ?? st.initial_paid_amount ?? 0);
            const pendingDues = parseFloat(st.pendingAmount ?? st.pending_amount ?? Math.max(0, monthlyFee - monthlyPaid));
            const feeStat = st.feeStatus || st.fee_status || (pendingDues === 0 ? 'Paid' : monthlyPaid > 0 ? 'Partial' : 'Pending');

            const cadetFeeFreq = st.fee_frequency || st.feeFrequency || 'MONTHLY';
            const cadetPaidMonths = Array.isArray(st.paid_months) ? st.paid_months : (Array.isArray(st.paidMonths) ? st.paidMonths : []);
            const resolvedCourse = resolveDiscipline(st);

            return {
              ...st,
              name: st.name || st.student_name || 'Cadet',
              student_name: st.student_name || st.name || 'Cadet',
              admissionNo: adm,
              admission_no: adm,
              admissionFee: admFee,
              admission_fee: admFee,
              admissionFeePaidAmount: admPaid,
              admission_fee_paid_amount: admPaid,
              admissionFeePaid: st.admissionFeePaid ?? st.admission_fee_paid ?? (admPaid >= admFee),
              admission_fee_paid: st.admissionFeePaid ?? st.admission_fee_paid ?? (admPaid >= admFee),
              feeFrequency: cadetFeeFreq,
              fee_frequency: cadetFeeFreq,
              feeCycleMonths: st.feeCycleMonths || (cadetFeeFreq === 'QUARTERLY' || cadetFeeFreq === '3_MONTHS' ? 3 : 1),
              paid_months: cadetPaidMonths,
              paidMonths: cadetPaidMonths,
              feeAmount: monthlyFee,
              fee_amount: monthlyFee,
              initialPaidAmount: monthlyPaid,
              initial_paid_amount: monthlyPaid,
              pendingAmount: pendingDues,
              pending_amount: pendingDues,
              feeStatus: feeStat,
              fee_status: feeStat,
              branch: normBranch,
              branch_id: branchId,
              branch_name: normBranch,
              branchName: normBranch,
              dojo_branch: normBranch,
              bloodGroup: st.blood_group || st.bloodGroup || 'O+',
              blood_group: st.blood_group || st.bloodGroup || 'O+',
              gender: st.gender || 'Male',
              program: resolvedCourse,
              course: resolvedCourse,
              discipline: resolvedCourse
            };
          });
          return cleaned;
        }
      }
    }
  } catch (e) {}
  return SAMPLE_STUDENTS;
};

export const saveStoredStudents = (students) => {
  try {
    if (!Array.isArray(students)) return;
    const normalized = students.map(st => {
      const normBranch = st.branch_name || st.branchName || st.dojo_branch || st.branch_detail?.name || (typeof st.branch === 'object' ? st.branch?.name : st.branch) || 'Pulikkal Branch (Head Office)';
      const branchId = st.branch_id || st.branchId || (typeof st.branch === 'object' ? st.branch?.id : st.branch) || normBranch;

      const adm = st.admissionNo || st.admission_no || st.registration_no || '';
      const admFee = parseFloat(st.admissionFee ?? st.admission_fee ?? 1000);
      const admPaid = parseFloat(st.admissionFeePaidAmount ?? st.admission_fee_paid_amount ?? admFee);
      const monthlyFee = parseFloat(st.feeAmount ?? st.fee_amount ?? 500);
      const monthlyPaid = parseFloat(st.initialPaidAmount ?? st.initial_paid_amount ?? 0);
      const pendingDues = parseFloat(st.pendingAmount ?? st.pending_amount ?? Math.max(0, (admFee + monthlyFee) - (admPaid + monthlyPaid)));
      const feeStat = st.feeStatus || st.fee_status || (pendingDues === 0 ? 'Paid' : (admPaid + monthlyPaid) > 0 ? 'Partial' : 'Pending');

      const cadetFeeFreq = st.fee_frequency || st.feeFrequency || 'MONTHLY';
      const cadetPaidMonths = Array.isArray(st.paid_months) ? st.paid_months : (Array.isArray(st.paidMonths) ? st.paidMonths : []);

      return {
        ...st,
        name: st.name || st.student_name || 'Cadet',
        student_name: st.student_name || st.name || 'Cadet',
        admissionNo: adm,
        admission_no: adm,
        admissionFee: admFee,
        admission_fee: admFee,
        admissionFeePaidAmount: admPaid,
        admission_fee_paid_amount: admPaid,
        admissionFeePaid: st.admissionFeePaid ?? st.admission_fee_paid ?? (admPaid >= admFee),
        admission_fee_paid: st.admissionFeePaid ?? st.admission_fee_paid ?? (admPaid >= admFee),
        feeFrequency: cadetFeeFreq,
        fee_frequency: cadetFeeFreq,
        feeCycleMonths: st.feeCycleMonths || (cadetFeeFreq === 'QUARTERLY' || cadetFeeFreq === '3_MONTHS' ? 3 : 1),
        paid_months: cadetPaidMonths,
        paidMonths: cadetPaidMonths,
        feeAmount: monthlyFee,
        fee_amount: monthlyFee,
        initialPaidAmount: monthlyPaid,
        initial_paid_amount: monthlyPaid,
        pendingAmount: pendingDues,
        pending_amount: pendingDues,
        feeStatus: feeStat,
        fee_status: feeStat,
        branch: normBranch,
        branch_id: branchId,
        branch_name: normBranch,
        branchName: normBranch,
        dojo_branch: normBranch,
        program: resolveDiscipline(st),
        course: resolveDiscipline(st),
        discipline: resolveDiscipline(st)
      };
    });
    const cleaned = filterOutDummyCadets(normalized);
    const serialized = JSON.stringify(cleaned);
    safeLocalStorageSet('bama_students_list', serialized);
    _studentsCache = cleaned;
    _studentsCacheTime = Date.now();
    ['bama_cadets_roster', 'bama_students', 'bama_cadets'].forEach(k => {
      try { localStorage.removeItem(k); } catch(e) {}
    });
  } catch (e) {}
};

export const getApplicableFees = async (branchId = null, month = 'August', year = 2026) => {
  try {
    const params = { month, year };
    if (branchId) params.branch = branchId;
    const res = await api.get('/fees/applicable-rate/', { params });
    if (res.data) {
      const serverMonthly = parseFloat(res.data.applicable_monthly_fee) || 500;
      const serverAdmission = parseFloat(res.data.applicable_admission_fee) || 1000;

      return { monthlyFee: serverMonthly, admissionFee: serverAdmission };
    }
  } catch (err) {}

  const globalSettings = getGlobalFeeSettings();
  return {
    monthlyFee: parseFloat(globalSettings.defaultMonthlyFee) || 500,
    admissionFee: parseFloat(globalSettings.defaultAdmissionFee) || 1000
  };
};

// 100% Clean Database Reset Helper (Keeps Super Admin & 3 Dojo Branches)
export const resetDatabaseToCleanSlate = () => {
  try {
    const keysToClear = [
      'bama_cadets_roster',
      'bama_students_list',
      'bama_students',
      'bama_fee_records',
      'bama_fees',
      'bama_latest_attendance_summary',
      'bama_class_logs',
      'bama_admission_inquiries',
      'bama_admin_notifications',
      'bama_monthly_staff_history',
      'bama_belt_grading_applications',
      'bama_belt_exams'
    ];

    keysToClear.forEach(k => localStorage.removeItem(k));

    Object.keys(localStorage).forEach(k => {
      if (k.startsWith('bama_attendance_')) {
        localStorage.removeItem(k);
      }
    });

    localStorage.setItem('bama_cadets_roster', JSON.stringify([]));

    try {
      api.post('/students/clear-test-data/').catch(() => {});
    } catch(e) {}

    window.dispatchEvent(new Event('bama_data_updated'));
    window.dispatchEvent(new Event('bama_notification_updated'));
    return true;
  } catch (e) {
    return false;
  }
};

export const fetchDashboardStats = async () => {
  try {
    const res = await api.get('/dashboard/stats/');
    return res.data;
  } catch (err) {
    const cadets = getStoredStudents();
    const pendingDues = cadets.filter(c => c.feeStatus === 'Pending' || (c.pendingAmount && c.pendingAmount > 0));
    const totalPending = pendingDues.reduce((acc, c) => acc + (c.feeAmount || 1500), 0);

    return {
      totalStudents: cadets.length,
      activeStudents: cadets.length,
      branchCount: 3,
      todaysAttendanceRate: 100.0,
      todaysAbsentCount: 0,
      monthlyCollection: 0.00,
      pendingFeesAmount: totalPending || 0.00,
      upcomingBeltExams: 0
    };
  }
};

// High-Performance In-Memory Caches & TTL (Zero-Delay Instant UI Loading)
let _studentsCache = null;
let _studentsCacheTime = 0;
let _branchesCache = null;
let _branchesCacheTime = 0;
let _schedulesCache = null;
let _schedulesCacheTime = 0;
const CACHE_TTL_MS = 60000; // 60 seconds fast cache


// Authoritative BAMA Branches UUID Map for PostgreSQL Integrity (specific sub-branches BEFORE 'pulikkal')
export const AUTHORITATIVE_BRANCH_UUIDS = {
  'kick boxing': '3bf0add8-00bb-4de3-afa7-0ae857a81daa',
  'ledies': '18c3b2f2-cbb1-4b87-a780-183cc42324dd',
  'ladies': '18c3b2f2-cbb1-4b87-a780-183cc42324dd',
  'fittnaes': '18c3b2f2-cbb1-4b87-a780-183cc42324dd',
  'chungam': 'e2dd8c32-3073-44f7-9e8b-0143bfa76a86',
  'airport': '6eccd83a-471e-49cf-b6f6-40d0ea7d5e32',
  'koonol': '4d38ae92-3eff-4eeb-b244-9b19dd0de186',
  'neerad': 'af13fe03-4a60-4c2e-991f-d22d6489317b',
  'ansar': '0bde2093-e5a9-4194-9d51-b3df923f0f90',
  'pengad': 'f7003ca2-3144-466e-8b28-d20701f63db4',
  'btamup': 'f7003ca2-3144-466e-8b28-d20701f63db4',
  'ganapath': '9aed244a-4818-454a-9002-cee4a48e8c5b',
  'feroke': '3ba86860-141b-446f-99f4-83f7b8eaafe4',
  'kanjiraparaba': '182c10b2-dafd-4300-bc25-e1748675cbda',
  'gmlp': '182c10b2-dafd-4300-bc25-e1748675cbda',
  'chanda': 'f1e4df64-aee9-4fdd-9958-b0555e8b08fe',
  'gmup': 'f1e4df64-aee9-4fdd-9958-b0555e8b08fe',
  'pulikkal': 'c6602171-1875-4e80-ae06-ccdaf8dd3d2e',
  'head office': 'c6602171-1875-4e80-ae06-ccdaf8dd3d2e'
};

export const resolveAuthoritativeBranchId = (branchInput) => {
  if (!branchInput) return 'c6602171-1875-4e80-ae06-ccdaf8dd3d2e';
  const str = String(branchInput).trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str)) {
    return str;
  }
  const lower = str.toLowerCase();
  for (const [key, uuidVal] of Object.entries(AUTHORITATIVE_BRANCH_UUIDS)) {
    if (lower.includes(key)) return uuidVal;
  }
  try {
    const custom = JSON.parse(localStorage.getItem('bama_custom_branches') || '[]');
    const match = custom.find(b => b.name?.toLowerCase() === lower || b.code?.toLowerCase() === lower);
    if (match && match.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(match.id)) {
      return match.id;
    }
  } catch (e) {}
  return 'c6602171-1875-4e80-ae06-ccdaf8dd3d2e';
};

// Resilient Offline Queue & Auto-Sync Engine
export const getPendingCadetCreations = () => {
  try {
    const raw = localStorage.getItem('bama_pending_cadet_creations');
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
};

export const savePendingCadetCreations = (list) => {
  try {
    if (!Array.isArray(list)) return;
    localStorage.setItem('bama_pending_cadet_creations', JSON.stringify(list));
  } catch (e) {}
};

export const syncPendingCadetsToServer = async (cadetsList = null) => {
  const pending = cadetsList || getPendingCadetCreations();
  if (!Array.isArray(pending) || pending.length === 0) return;

  const remaining = [];
  for (const cadet of pending) {
    try {
      const adm = cadet.admission_no || cadet.admissionNo;
      if (adm) {
        const checkRes = await fetchWithTimeout(`https://bama-club-backend.fly.dev/api/students/?search=${encodeURIComponent(adm)}`, {
          headers: { 'Accept': 'application/json' }
        }, 8000);
        if (checkRes && checkRes.ok) {
          const checkData = await checkRes.json();
          const matches = checkData.results || (Array.isArray(checkData) ? checkData : []);
          const existingOnServer = matches.find(m => String(m.admission_no).trim().toLowerCase() === String(adm).trim().toLowerCase());
          if (existingOnServer) {
            const current = getStoredStudents();
            const updated = current.map(s => (s.admissionNo === adm || s.admission_no === adm ? { ...s, ...existingOnServer } : s));
            safeLocalStorageSet('bama_students_list', JSON.stringify(updated));
            continue;
          }
        }
      }

      const payload = { ...cadet };
      if (payload.id && (!payload.id.includes('-') || String(payload.id).startsWith('std-'))) {
        delete payload.id;
      }
      payload.branch = resolveAuthoritativeBranchId(payload.branch || payload.branch_id || payload.branch_name);

      const postRes = await fetchWithTimeout('https://bama-club-backend.fly.dev/api/students/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      }, 12000);

      if (postRes && (postRes.ok || postRes.status === 201)) {
        const serverData = await postRes.json();
        const current = getStoredStudents();
        const updated = current.map(s => ((s.admissionNo === adm || s.admission_no === adm || s.id === cadet.id) ? { ...s, ...serverData } : s));
        safeLocalStorageSet('bama_students_list', JSON.stringify(updated));
      } else {
        remaining.push(cadet);
      }
    } catch (e) {
      remaining.push(cadet);
    }
  }

  savePendingCadetCreations(remaining);
  if (remaining.length === 0) {
    invalidateStudentsCache();
  }
};

export const getPendingFeePayments = () => {
  try {
    const raw = localStorage.getItem('bama_pending_fee_payments');
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
};

export const syncPendingFeesToServer = async () => {
  try {
    const pending = getPendingFeePayments();
    if (!Array.isArray(pending) || pending.length === 0) return;

    const remaining = [];
    for (const fee of pending) {
      try {
        const res = await api.post('/fees/', fee, { timeout: 12000 });
        if (!res || !res.data) remaining.push(fee);
      } catch (e) {
        remaining.push(fee);
      }
    }
    localStorage.setItem('bama_pending_fee_payments', JSON.stringify(remaining));
  } catch (e) {}
};

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    syncPendingCadetsToServer().catch(() => {});
    syncPendingFeesToServer().catch(() => {});
  });
}

// High-Speed Resilient HTTP Fetch with Strict Timeout (Prevents UI freezing on cold start)
export const fetchWithTimeout = async (url, options = {}, timeoutMs = 12000) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return response;
  } catch (err) {
    clearTimeout(timeoutId);
    return null;
  }
};

export const invalidateStudentsCache = () => {
  _studentsCache = null;
  _studentsCacheTime = 0;
};

export const invalidateBranchesCache = () => {
  _branchesCache = null;
  _branchesCacheTime = 0;
};

export const invalidateSchedulesCache = () => {
  _schedulesCache = null;
  _schedulesCacheTime = 0;
};

export const fetchStudents = async (params = {}) => {
  const hasCustomParams = Object.keys(params).length > 0;
  if (!hasCustomParams && _studentsCache && (Date.now() - _studentsCacheTime < CACHE_TTL_MS)) {
    return _studentsCache;
  }

  // 1. Gather all globally deleted students from Fly.io PostgreSQL database + local storage
  const globalDeletedStudentIds = new Set();
  try {
    const localDeleted = JSON.parse(localStorage.getItem('bama_deleted_student_ids') || '[]');
    const cleanedLocalDeleted = localDeleted.filter(d => {
      const s = String(d || '').toLowerCase().trim();
      return s && !s.startsWith('bama-');
    });
    if (cleanedLocalDeleted.length !== localDeleted.length) {
      localStorage.setItem('bama_deleted_student_ids', JSON.stringify(cleanedLocalDeleted));
    }
    cleanedLocalDeleted.forEach(d => {
      if (d) globalDeletedStudentIds.add(String(d).toLowerCase().trim());
    });
  } catch (e) {}

  try {
    const url = new URL('https://bama-club-backend.fly.dev/api/students/');
    url.searchParams.set('page_size', '1000');
    url.searchParams.set('_t', Date.now().toString());

    // Run student fetch AND deleted announcements in PARALLEL with resilient timeout
    const [studentsRes, delRes] = await Promise.all([
      fetchWithTimeout(url.toString(), {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      }, 12000),
      fetchWithTimeout(`https://bama-club-backend.fly.dev/api/announcements/?category=DELETED_STUDENT&_t=${Date.now()}`, {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      }, 12000)
    ]);

    if (delRes && delRes.ok) {
      try {
        const delData = await delRes.json();
        const delAnnouncements = delData.results || (Array.isArray(delData) ? delData : []);
        delAnnouncements.forEach(a => {
          if (a.content) {
            try {
              const parsed = JSON.parse(a.content);
              if (parsed.deleted_id) globalDeletedStudentIds.add(String(parsed.deleted_id).toLowerCase().trim());
              if (parsed.deleted_adm) globalDeletedStudentIds.add(String(parsed.deleted_adm).toLowerCase().trim());
            } catch (e) {}
          }
          if (a.title && a.title.startsWith('DELETED_STUDENT:')) {
            globalDeletedStudentIds.add(a.title.replace('DELETED_STUDENT:', '').toLowerCase().trim());
          }
        });
      } catch (e) {}
    }

    let allServerData = [];
    if (studentsRes && studentsRes.ok) {
      const data = await studentsRes.json();
      allServerData = data.results || (Array.isArray(data) ? data : []);

      let nextUrl = data.next;
      while (nextUrl) {
        try {
          if (nextUrl.startsWith('http:')) {
            nextUrl = nextUrl.replace('http:', 'https:');
          }
          const nextRes = await fetchWithTimeout(nextUrl, {
            headers: { 'Accept': 'application/json' },
            cache: 'no-store'
          }, 4500);
          if (nextRes && nextRes.ok) {
            const nextData = await nextRes.json();
            const nextResults = nextData.results || (Array.isArray(nextData) ? nextData : []);
            allServerData = allServerData.concat(nextResults);
            nextUrl = nextData.next;
          } else {
            break;
          }
        } catch (pageErr) {
          console.warn('[Students] Error fetching next page:', pageErr);
          break;
        }
      }
    }

    if (allServerData && allServerData.length > 0) {
      const filteredServer = filterOutDummyCadets(allServerData).filter(s => {
        const sId = String(s.id || '').toLowerCase().trim();
        const sAdm = String(s.admission_no || s.admissionNo || '').toLowerCase().trim();
        if (globalDeletedStudentIds.has(sId) || globalDeletedStudentIds.has(sAdm)) return false;
        return true;
      });

      const normalizedServer = filteredServer.map(s => {
        const shiftBranch = getBranchNameFromShift(s.shift);
        const sRawBranch = s.branch_detail?.name || s.branch_name || (typeof s.branch === 'object' ? s.branch?.name : s.branch) || s.branch_id || '';
        const sBranchName = shiftBranch || getStandardBranchName(sRawBranch);
        const sBranchId = s.branch_id || s.branch_detail?.id || (typeof s.branch === 'object' ? s.branch?.id : s.branch);

        const adm = s.admissionNo || s.admission_no || '';
        const admFee = parseFloat(s.admissionFee ?? s.admission_fee ?? 1000);
        const admFlagPaid = s.admissionFeePaid === true || s.admission_fee_paid === true;
        const rawAdmPaid = parseFloat(s.admissionFeePaidAmount ?? s.admission_fee_paid_amount ?? (admFlagPaid ? admFee : 0));
        const admPaid = admFlagPaid ? Math.max(admFee, isNaN(rawAdmPaid) ? 0 : rawAdmPaid) : (isNaN(rawAdmPaid) ? 0 : rawAdmPaid);
        const monthlyFee = parseFloat(s.feeAmount ?? s.fee_amount ?? 500);
        const monthlyPaid = parseFloat(s.initialPaidAmount ?? s.initial_paid_amount ?? 0);
        const pendingDues = parseFloat(s.pendingAmount ?? s.pending_amount ?? Math.max(0, (admFee + monthlyFee) - (admPaid + monthlyPaid)));
        const feeStat = s.feeStatus || s.fee_status || (pendingDues === 0 ? 'Paid' : (admPaid + monthlyPaid) > 0 ? 'Partial' : 'Pending');

        const cadetFeeFreq = s.fee_frequency || s.feeFrequency || 'MONTHLY';
        const cadetPaidMonths = Array.isArray(s.paid_months) ? s.paid_months : (Array.isArray(s.paidMonths) ? s.paidMonths : []);

        return {
          ...s,
          name: s.name || s.student_name || 'Cadet',
          student_name: s.student_name || s.name || 'Cadet',
          admissionNo: adm,
          admission_no: adm,
          admissionFee: admFee,
          admission_fee: admFee,
          admissionFeePaidAmount: admPaid,
          admission_fee_paid_amount: admPaid,
          admissionFeePaid: s.admissionFeePaid ?? s.admission_fee_paid ?? (admPaid >= admFee),
          admission_fee_paid: s.admissionFeePaid ?? s.admission_fee_paid ?? (admPaid >= admFee),
          feeFrequency: cadetFeeFreq,
          fee_frequency: cadetFeeFreq,
          feeCycleMonths: s.feeCycleMonths || (cadetFeeFreq === 'QUARTERLY' || cadetFeeFreq === '3_MONTHS' ? 3 : 1),
          paid_months: cadetPaidMonths,
          paidMonths: cadetPaidMonths,
          feeAmount: monthlyFee,
          fee_amount: monthlyFee,
          initialPaidAmount: monthlyPaid,
          initial_paid_amount: monthlyPaid,
          pendingAmount: pendingDues,
          pending_amount: pendingDues,
          feeStatus: feeStat,
          fee_status: feeStat,
          branch: sBranchName,
          branch_id: sBranchId,
          branch_name: sBranchName,
          branchName: sBranchName,
          dojo_branch: sBranchName,
          bloodGroup: s.blood_group || s.bloodGroup || 'O+',
          blood_group: s.blood_group || s.bloodGroup || 'O+',
          gender: s.gender || 'Male',
          program: resolveDiscipline(s),
          course: resolveDiscipline(s),
          discipline: resolveDiscipline(s)
        };
      });

      // Server is the single source of truth - save clean roster directly to localStorage and cache
      const serialized = JSON.stringify(normalizedServer);
      safeLocalStorageSet('bama_students_list', serialized);
      _studentsCache = normalizedServer;
      _studentsCacheTime = Date.now();
      return normalizedServer;
    }
  } catch (err) {
    console.error('Failed to fetch students from live server:', err);
  }

  const fallback = getStoredStudents();
  _studentsCache = fallback;
  _studentsCacheTime = Date.now();
  return fallback;
};

export const createStudent = async (data) => {
  localStorage.removeItem('bama_db_cleared');
  const amount = parseFloat(data.feeAmount ?? data.fee_amount ?? 500);
  const initialPaid = parseFloat(data.initialPaidAmount ?? data.initial_paid_amount ?? 0);
  const admFee = parseFloat(data.admissionFee ?? data.admission_fee ?? 1000);
  const admPaid = parseFloat(data.admissionFeePaidAmount ?? data.admission_fee_paid_amount ?? admFee);
  const isAdmPaid = data.admissionFeePaid ?? (admPaid >= admFee);
  const totalCollected = parseFloat(data.totalCollectedNow ?? (admPaid + initialPaid));
  const pendingAmt = parseFloat(data.pendingAmount ?? data.pending_amount ?? Math.max(0, (admFee + amount) - totalCollected));
  const status = data.feeStatus ?? data.fee_status ?? (pendingAmt === 0 ? 'Paid' : totalCollected > 0 ? 'Partial' : 'Pending');

  const cadetFeeFreq = data.fee_frequency || data.feeFrequency || 'MONTHLY';
  const cadetPaidMonths = Array.isArray(data.paid_months) ? data.paid_months : (Array.isArray(data.paidMonths) ? data.paidMonths : []);

  const rawBranch = data.branch_id || data.branch || data.branch_name || 'Pulikkal Branch (Head Office)';
  const authoritativeBranchId = resolveAuthoritativeBranchId(rawBranch);
  const branchName = data.branch_name || data.branchName || (typeof data.branch === 'string' && data.branch.length < 50 ? data.branch : 'Pulikkal Branch (Head Office)');

  const explicitProg = resolveDiscipline(data);
  const isKarateProg = explicitProg.toLowerCase().includes('karate');
  const validBelt = isKarateProg ? (data.currentBelt || data.current_belt || 'White Belt') : explicitProg;
  const baseNotes = String(data.medicalNotes || data.medical_notes || '').replace(/\[PROGRAM:[^\]]+\]/g, '').trim();
  const taggedNotes = baseNotes ? `${baseNotes} [PROGRAM:${explicitProg}]` : `[PROGRAM:${explicitProg}]`;

  const payload = {
    admission_no: data.admissionNo || data.admission_no || `BAMA-2026-${Math.floor(1000 + Math.random() * 9000)}`,
    name: data.name || data.student_name || 'Cadet Student',
    guardian_name: (data.guardianName || data.guardian_name || '').trim(),
    relationship: data.relationship || 'Father',
    phone: (data.phone || '').trim(),
    whatsapp: (data.whatsapp || data.phone || '').trim(),
    age: parseInt(data.age) || 12,
    dob: data.dob || null,
    gender: data.gender || 'Male',
    blood_group: (data.bloodGroup || data.blood_group || 'O+').slice(0, 20),
    current_belt: validBelt,
    program: explicitProg,
    course: explicitProg,
    discipline: explicitProg,
    medical_notes: taggedNotes,
    branch: authoritativeBranchId,
    shift: data.shift || 'Evening Batch (5:00 PM - 7:00 PM)',
    admission_fee: admFee,
    admission_fee_paid_amount: admPaid,
    admission_fee_paid: isAdmPaid,
    fee_frequency: cadetFeeFreq,
    fee_amount: amount,
    initial_paid_amount: initialPaid,
    pending_amount: pendingAmt,
    fee_status: status,
    paid_months: cadetPaidMonths,
    joining_date: data.joiningDate || data.joining_date || new Date().toISOString().split('T')[0],
    address: (data.address || '').trim(),
    photo: data.photo || '',
    status: data.status || 'Active'
  };

  // Automatically compress and upload base64 photo to Supabase CDN bucket
  if (payload.photo && typeof payload.photo === 'string' && payload.photo.startsWith('data:image')) {
    const cleanId = payload.admission_no || data.admissionNo || data.name || 'new';
    payload.photo = await compressAndUploadCadetPhoto(payload.photo, cleanId);
  }

  // Robust Retry Loop with 15s timeout (never swallow HTTP 400 validation errors into fake local save!)
  let serverCadet = null;
  let validationErrorMsg = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchWithTimeout('https://bama-club-backend.fly.dev/api/students/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      }, 15000);

      if (res && (res.ok || res.status === 201)) {
        serverCadet = await res.json();
        break;
      } else if (res) {
        const errText = await res.text();
        console.warn(`[createStudent] Attempt ${attempt + 1} server returned ${res.status}:`, errText);
        if (res.status >= 400 && res.status < 500) {
          try {
            const parsed = JSON.parse(errText);
            const firstErr = Object.entries(parsed).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' | ');
            validationErrorMsg = firstErr || errText;
          } catch (e) {
            validationErrorMsg = errText;
          }
          break;
        }
      }
    } catch (err) {
      console.warn(`[createStudent] Network attempt ${attempt + 1} failed:`, err);
    }
    if (attempt < 2) {
      await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
    }
  }

  if (validationErrorMsg) {
    throw new Error(`Could not save cadet: ${validationErrorMsg}`);
  }

  if (serverCadet) {
    // Clear any stale deletion blacklist entry if this student/admission number was re-added
    try {
      const savedDel = JSON.parse(localStorage.getItem('bama_deleted_student_ids') || '[]');
      const admClean = String(serverCadet.admission_no || payload.admission_no || '').trim().toLowerCase();
      const idClean = String(serverCadet.id || '').trim().toLowerCase();
      const cleaned = savedDel.filter(x => {
        const xl = String(x || '').trim().toLowerCase();
        return xl !== admClean && xl !== idClean;
      });
      if (cleaned.length !== savedDel.length) {
        localStorage.setItem('bama_deleted_student_ids', JSON.stringify(cleaned));
      }
    } catch (e) {}
    const serverBranchName = serverCadet?.branch_name || serverCadet?.branch_detail?.name || branchName;
    const serverBranchId = serverCadet?.branch_id || serverCadet?.branch_detail?.id || serverCadet?.branch || authoritativeBranchId;
    const adm = serverCadet?.admission_no || payload.admission_no;

    const saved = {
      ...payload,
      ...serverCadet,
      program: explicitProg,
      course: explicitProg,
      discipline: explicitProg,
      id: serverCadet?.id || `std-${Date.now()}`,
      admissionNo: adm,
      admission_no: adm,
      feeFrequency: cadetFeeFreq,
      fee_frequency: cadetFeeFreq,
      feeCycleMonths: cadetFeeFreq === 'QUARTERLY' || cadetFeeFreq === '3_MONTHS' ? 3 : 1,
      paidMonths: cadetPaidMonths,
      paid_months: cadetPaidMonths,
      admissionFee: admFee,
      admission_fee: admFee,
      admissionFeePaidAmount: admPaid,
      admission_fee_paid_amount: admPaid,
      admissionFeePaid: isAdmPaid,
      admission_fee_paid: isAdmPaid,
      branch: serverBranchName,
      branch_id: serverBranchId,
      branch_name: serverBranchName,
      branchName: serverBranchName,
      dojo_branch: serverBranchName
    };

    const latestList = getStoredStudents();
    const updatedRoster = [saved, ...latestList.filter(s => String(s.id) !== String(saved.id) && String(s.admissionNo || s.admission_no) !== String(adm))];
    saveStoredStudents(updatedRoster);
    invalidateStudentsCache();
    window.dispatchEvent(new Event('bama_data_updated'));
    return saved;
  }

  // Offline fallback: save locally AND queue in pending sync queue
  console.warn('[createStudent] Fly.io backend unreachable after 3 attempts. Saving locally & queuing for sync.');
  const newStudent = { id: `std-${Date.now()}`, ...payload, _is_pending_sync: true };
  const latestList = getStoredStudents();
  saveStoredStudents([newStudent, ...latestList]);
  
  const pending = getPendingCadetCreations();
  savePendingCadetCreations([...pending, newStudent]);

  window.dispatchEvent(new Event('bama_data_updated'));
  return newStudent;
};

export const updateStudent = async (id, data) => {
  const currentList = getStoredStudents();
  const targetIdStr = String(id).trim();

  const isMatch = (s) => {
    return String(s.id).trim() === targetIdStr ||
      (s.admissionNo && String(s.admissionNo).trim() === targetIdStr) ||
      (s.admission_no && String(s.admission_no).trim() === targetIdStr) ||
      (data.admissionNo && (String(s.admissionNo).trim() === String(data.admissionNo).trim() || String(s.admission_no).trim() === String(data.admissionNo).trim()));
  };

  const existing = currentList.find(s => isMatch(s)) || {};

  // Safe branch resolution: Never let branch become undefined or fall back to a random default!
  const shiftBranch = getBranchNameFromShift(data.shift || existing.shift);
  const rawBranchInput = data.branch_name || data.branchName || data.dojo_branch || (typeof data.branch === 'object' ? data.branch?.name : (typeof data.branch === 'string' && !data.branch.includes('-') ? data.branch : null));
  const existingBranch = existing.branch_name || existing.branchName || existing.dojo_branch || (typeof existing.branch === 'object' ? existing.branch?.name : (typeof existing.branch === 'string' && !existing.branch.includes('-') ? existing.branch : null));
  const resolvedBranchName = rawBranchInput ? getStandardBranchName(rawBranchInput) : (existingBranch ? getStandardBranchName(existingBranch) : shiftBranch);

  const rawBranchId = data.branch_id || data.branchId || (typeof data.branch === 'object' ? data.branch?.id : (typeof data.branch === 'string' && data.branch.includes('-') ? data.branch : null));
  const existingBranchId = existing.branch_id || existing.branchId || (typeof existing.branch === 'object' ? existing.branch?.id : (typeof existing.branch === 'string' && existing.branch.includes('-') ? existing.branch : null));
  const resolvedBranchId = resolveAuthoritativeBranchId(rawBranchId || resolvedBranchName || existingBranchId);

  const updatedFeeAmount = data.fee_amount !== undefined ? Math.max(0, parseInt(data.fee_amount) || 0) : (data.feeAmount !== undefined ? Math.max(0, parseInt(data.feeAmount) || 0) : (existing.feeAmount || 500));
  const updatedAdmissionFee = data.admission_fee !== undefined ? Math.max(0, parseInt(data.admission_fee) || 0) : (data.admissionFee !== undefined ? Math.max(0, parseInt(data.admissionFee) || 0) : (existing.admissionFee || 1000));

  const explicitProg = resolveDiscipline(data) || resolveDiscipline(existing);
  const isKarateProg = explicitProg.toLowerCase().includes('karate');
  const validBelt = isKarateProg ? (data.currentBelt || data.current_belt || existing.currentBelt || existing.current_belt || 'White Belt') : explicitProg;
  const baseNotes = String(data.medicalNotes || data.medical_notes || existing.medicalNotes || existing.medical_notes || '').replace(/\[PROGRAM:[^\]]+\]/g, '').trim();
  const taggedNotes = baseNotes ? `${baseNotes} [PROGRAM:${explicitProg}]` : `[PROGRAM:${explicitProg}]`;

  const payload = {
    ...data,
    branch: resolvedBranchId,
    branch_id: resolvedBranchId,
    branch_name: resolvedBranchName,
    branchName: resolvedBranchName,
    dojo_branch: resolvedBranchName,
    current_belt: validBelt,
    currentBelt: validBelt,
    program: explicitProg,
    course: explicitProg,
    discipline: explicitProg,
    medical_notes: taggedNotes,
    medicalNotes: taggedNotes,
    fee_amount: updatedFeeAmount,
    feeAmount: updatedFeeAmount,
    admission_fee: updatedAdmissionFee,
    admissionFee: updatedAdmissionFee,
    blood_group: data.bloodGroup || data.blood_group || existing.bloodGroup || existing.blood_group || 'O+',
    bloodGroup: data.bloodGroup || data.blood_group || existing.bloodGroup || existing.blood_group || 'O+',
    gender: data.gender || existing.gender || 'Male'
  };

  const preservedAdm = data.admission_no || data.admissionNo || existing.admission_no || existing.admissionNo;
  if (preservedAdm) {
    payload.admission_no = preservedAdm;
  }

  if ('dob' in payload) {
    if (!payload.dob || String(payload.dob).trim() === '') {
      payload.dob = null;
    } else {
      const normalizedDob = normalizeDobToISO(payload.dob);
      if (normalizedDob) {
        payload.dob = normalizedDob;
        const computedAge = calculateAgeFromDOB(normalizedDob);
        if (computedAge !== null) {
          payload.age = computedAge;
        }
      }
    }
  }

  // Automatically compress & upload photo to Supabase CDN if base64
  if (payload.photo && typeof payload.photo === 'string' && payload.photo.startsWith('data:image')) {
    payload.photo = await compressAndUploadCadetPhoto(payload.photo, payload.admission_no || targetIdStr);
  }

  // Optimistically construct final updated object & persist immediately to local storage
  const finalUpdated = {
    ...existing,
    ...payload,
    branch: resolvedBranchName,
    branch_name: resolvedBranchName,
    branch_id: resolvedBranchId,
    dojo_branch: resolvedBranchName,
    branchName: resolvedBranchName
  };

  const updatedRoster = currentList.map(s => (isMatch(s) ? { ...s, ...finalUpdated } : s));
  saveStoredStudents(updatedRoster);
  invalidateStudentsCache();
  window.dispatchEvent(new Event('bama_data_updated'));

  // Sync with backend using resilient timeout so UI is never blocked
  const identifiers = [targetIdStr, data.admissionNo, data.admission_no, existing.id, existing.admissionNo, existing.admission_no].filter(Boolean);
  let serverData = null;
  for (const ident of identifiers) {
    try {
      const res = await fetchWithTimeout(`https://bama-club-backend.fly.dev/api/students/${encodeURIComponent(ident)}/`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      }, 6000);
      if (res.ok) {
        try {
          serverData = await res.json();
          if (serverData && serverData.id) {
            const normServerBranch = getStandardBranchName(serverData.branch_detail?.name || serverData.branch_name || (typeof serverData.branch === 'object' ? serverData.branch?.name : serverData.branch) || resolvedBranchName);
            const safeServerData = {
              ...serverData,
              branch: normServerBranch,
              branch_name: normServerBranch,
              dojo_branch: normServerBranch,
              branchName: normServerBranch,
              branch_id: serverData.branch_id || serverData.branch_detail?.id || resolvedBranchId
            };
            const syncedRoster = getStoredStudents().map(s => (isMatch(s) ? { ...s, ...safeServerData } : s));
            saveStoredStudents(syncedRoster);
          }
        } catch (e) {}
        break;
      }
    } catch (err) {
      console.warn('API update background sync note:', ident, err);
    }
  }

  return finalUpdated;
};

export const promoteStudent = async (studentId, { target_belt, exam_date, examiner, certificate_no, remarks }) => {
  const currentList = getStoredStudents();
  const targetIdStr = String(studentId).trim();
  const updatedRoster = currentList.map(s => {
    if (String(s.id).trim() === targetIdStr || (s.admissionNo && String(s.admissionNo).trim() === targetIdStr) || (s.admission_no && String(s.admission_no).trim() === targetIdStr)) {
      return {
        ...s,
        current_belt: target_belt,
        currentBelt: target_belt
      };
    }
    return s;
  });
  saveStoredStudents(updatedRoster);
  window.dispatchEvent(new Event('bama_data_updated'));

  try {
    const res = await fetch(`https://bama-club-backend.fly.dev/api/students/${encodeURIComponent(targetIdStr)}/promote/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        target_belt,
        exam_date,
        examiner,
        certificate_no,
        remarks
      })
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    try {
      await fetch(`https://bama-club-backend.fly.dev/api/students/${encodeURIComponent(targetIdStr)}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_belt: target_belt })
      });
    } catch (e) {}
  }
  return { success: true, target_belt };
};

export const deleteStudent = async (id, admissionNo) => {
  const stdIdStr = String(id || '').trim();
  const admNoStr = String(admissionNo || '').trim();

  // 1. Permanently delete ONLY the specific student record from live PostgreSQL database on Fly.io
  // Never delete by admissionNo when stdIdStr is known, so duplicate cleanup never wipes the kept copy!
  const targetIdentifier = stdIdStr || admNoStr;
  if (targetIdentifier) {
    try {
      await fetch(`https://bama-club-backend.fly.dev/api/students/${encodeURIComponent(targetIdentifier)}/`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });
    } catch (err) {
      console.warn(`Failed to delete student ${targetIdentifier} on server:`, err);
    }
  }

  // 2. Track ONLY the specific deleted UUID/ID in local blacklist (never blacklist admissionNo when stdIdStr exists!)
  try {
    const deletedIds = JSON.parse(localStorage.getItem('bama_deleted_student_ids') || '[]');
    if (stdIdStr) {
      if (!deletedIds.includes(stdIdStr)) deletedIds.push(stdIdStr);
    } else if (admNoStr && !deletedIds.includes(admNoStr)) {
      deletedIds.push(admNoStr);
    }
    localStorage.setItem('bama_deleted_student_ids', JSON.stringify(deletedIds));
  } catch (e) {}

  // 3. Post global tombstone ONLY for the specific UUID (not admissionNo) when a real DB record was deleted
  if (stdIdStr && !stdIdStr.startsWith('std-') && !stdIdStr.startsWith('temp-')) {
    try {
      const tombstonePayload = {
        title: `DELETED_STUDENT:${stdIdStr}`,
        content: JSON.stringify({ deleted_id: stdIdStr, deleted_at: new Date().toISOString() }),
        category: 'DELETED_STUDENT',
        is_important: false
      };
      await fetch('https://bama-club-backend.fly.dev/api/announcements/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(tombstonePayload)
      });
    } catch (err) {}
  }

  // 4. Remove ONLY this specific student entry from all localStorage caches
  const currentList = getStoredStudents();
  const filtered = currentList.filter(s => {
    const sId = String(s.id || '').trim();
    if (stdIdStr) return sId !== stdIdStr;
    const sAdm = String(s.admissionNo || s.admission_no || '').trim();
    return !admNoStr || sAdm !== admNoStr;
  });

  saveStoredStudents(filtered);
  window.dispatchEvent(new Event('bama_data_updated'));
  return { success: true, id: stdIdStr };
};

export const sanitizeBranches = (list) => {
  if (!Array.isArray(list)) return [];
  const permanentlyDeletedIds = [
    '4905b133-5da0-471c-902d-3332ae47da4f',
    'bab104eb-b16e-476d-8239-334ed2d7c554',
    '22fbe518-2bd4-424b-85c8-63f0c2deeb57',
    'c7dbc185-183c-4c2f-99d7-74181f5e85b3',
    '4eb4f5ac-e712-4b1e-a7ca-16ee9d8ceb0d'
  ];

  return list.filter(b => {
    if (!b || !b.name) return false;
    const bId = String(b.id || '').trim();
    if (permanentlyDeletedIds.includes(bId)) return false;

    // Filter out only specific deleted dummy test names
    const name = String(b.name).toLowerCase().trim();
    if (['ccccccccccc', 'zxdfcghv', 'ghjgkhlj'].includes(name)) return false;

    return true;
  });
};

// Instantly retrieve stored branches from local storage (0ms sync UI display)
export const getStoredBranches = () => {
  try {
    const saved = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const merged = parsed.map(b => {
          const isK = b.name && b.name.toLowerCase().includes('kick');
          if (isK && (!b.admission_fee || b.admission_fee === 1000 || !b.monthly_fee || b.monthly_fee <= 600)) {
            return {
              ...b,
              admission_fee: 1500,
              admissionFee: 1500,
              monthly_fee: 1000,
              monthlyFee: 1000
            };
          }
          return b;
        });
        const cleaned = sanitizeBranches(merged);
        if (cleaned.length > 0) return cleaned;
      }
    }
  } catch (e) {}
  return INITIAL_BRANCHES;
};

// Upload an image (base64 dataUrl or File blob) directly to Supabase Storage CDN (~20KB WebP)
export const uploadImageToCdn = async (imageDataUrlOrFile, filename = 'bama_branch.webp') => {
  try {
    const cleanName = String(filename || 'branch').replace(/\.[^/.]+$/, "");
    const cdnUrl = await compressAndUploadBranchPhoto(imageDataUrlOrFile, cleanName);
    if (cdnUrl && cdnUrl.startsWith('http')) {
      return cdnUrl;
    }
  } catch (e) {
    console.warn('[Storage] Fast CDN upload fell back to local image data:', e?.message);
  }
  return typeof imageDataUrlOrFile === 'string' ? imageDataUrlOrFile : null;
};

export const syncAllBranchImagesBackend = async (imagesMap) => {
  if (!imagesMap || typeof imagesMap !== 'object' || Object.keys(imagesMap).length === 0) return;
  try {
    const existingRes = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    const existingData = existingRes.ok ? await existingRes.json() : {};
    const existingImages = (existingData && typeof existingData.branch_images === 'object' && existingData.branch_images !== null) ? existingData.branch_images : {};
    
    // Strict sanitization: NEVER allow corrupted dummy pixels into cloud CMS
    const cleanImages = {};
    Object.entries(existingImages).forEach(([k, v]) => {
      if (k && isValidBranchImage(v)) cleanImages[k] = v;
    });
    Object.entries(imagesMap).forEach(([newKey, newImg]) => {
      if (newKey && isValidBranchImage(newImg)) {
        cleanImages[newKey] = newImg;
        // Also update any existing key in cleanImages with matching name/code/id (case-insensitive)
        Object.keys(cleanImages).forEach(k => {
          if (k.toLowerCase().trim() === newKey.toLowerCase().trim()) {
            cleanImages[k] = newImg;
          }
        });
      }
    });
    
    await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        ...existingData,
        branch_images: cleanImages
      })
    });
  } catch (err) {
    console.warn('Failed to bulk sync branch images to backend cms-config:', err);
  }
};

// Validate that a branch photo string is a real, uncorrupted image (reject dummy/corrupted 1x1 pixels)
export const isValidBranchImage = (img) => {
  if (!img || typeof img !== 'string') return false;
  if (img.startsWith('/assets/')) return false;
  if (img.startsWith('http://') || img.startsWith('https://')) return img.length > 10;
  if (img.startsWith('data:image/')) return img.length > 500;
  return false;
};

// Intelligent branch photo resolver across all storage formats and caches
export const getBranchPhotoUrl = (b) => {
  if (!b) return '/assets/prog_kids.jpg';
  const customImg = b.image || b.img || b.photo;
  if (isValidBranchImage(customImg)) return customImg;

  try {
    const local = JSON.parse(localStorage.getItem('bama_branch_images') || '{}');
    const idKey = String(b.id || '').toLowerCase().trim();
    const codeKey = String(b.code || '').toUpperCase().trim();
    const nameKey = String(b.name || '').toLowerCase().trim();

    if (b.id && isValidBranchImage(local[b.id])) return local[b.id];
    if (idKey && isValidBranchImage(local[idKey])) return local[idKey];
    if (b.code && isValidBranchImage(local[b.code])) return local[b.code];
    if (codeKey && isValidBranchImage(local[codeKey])) return local[codeKey];
    if (b.name && isValidBranchImage(local[b.name])) return local[b.name];
    if (nameKey && isValidBranchImage(local[nameKey])) return local[nameKey];

    const matchKey = Object.keys(local).find(k => {
      const kLow = k.toLowerCase().trim();
      return kLow.length > 3 && (nameKey.includes(kLow) || kLow.includes(nameKey) || codeKey === k.toUpperCase().trim());
    });
    if (matchKey && isValidBranchImage(local[matchKey])) return local[matchKey];
  } catch (e) {}

  return (b.is_head_office ?? b.isHeadOffice) ? '/assets/prog_adults.jpg' : '/assets/prog_kids.jpg';
};

export const saveBranchImageBackend = async (branchId, imageUrl, branchCode = '', branchName = '') => {
  if (!isValidBranchImage(imageUrl)) return;
  try {
    let finalImageUrl = imageUrl;
    // Auto-compress base64 to ~20KB WebP and upload directly to Supabase Storage bucket
    if (typeof finalImageUrl === 'string' && finalImageUrl.startsWith('data:image')) {
      const cdnUrl = await compressAndUploadBranchPhoto(finalImageUrl, branchCode || branchId || branchName || 'branch');
      if (cdnUrl && cdnUrl.startsWith('http')) {
        finalImageUrl = cdnUrl;
      }
    }

    const idKey = branchId ? String(branchId).toLowerCase().trim() : '';
    const codeKey = branchCode ? String(branchCode).toUpperCase().trim() : '';
    const nameKey = branchName ? String(branchName).toLowerCase().trim() : '';

    // 1. Instantly update local cache with multiple key aliases
    let localImages = {};
    try {
      localImages = JSON.parse(localStorage.getItem('bama_branch_images') || '{}');
    } catch (e) {}
    
    if (branchId) localImages[String(branchId)] = finalImageUrl;
    if (idKey) localImages[idKey] = finalImageUrl;
    if (branchCode) localImages[String(branchCode)] = finalImageUrl;
    if (codeKey) localImages[codeKey] = finalImageUrl;
    if (branchName) localImages[String(branchName)] = finalImageUrl;
    if (nameKey) localImages[nameKey] = finalImageUrl;
    try {
      localStorage.setItem('bama_branch_images', JSON.stringify(localImages));
    } catch (e) {}

    // 2. Also immediately update bama_custom_branches in localStorage so all components see it instantly
    try {
      const storedBranches = JSON.parse(localStorage.getItem('bama_custom_branches') || '[]');
      if (Array.isArray(storedBranches) && storedBranches.length > 0) {
        const updated = storedBranches.map(b => {
          const isMatch = (branchId && String(b.id) === String(branchId)) ||
                          (codeKey && String(b.code || '').toUpperCase().trim() === codeKey) ||
                          (nameKey && String(b.name || '').toLowerCase().trim() === nameKey);
          if (isMatch) {
            return { ...b, image: finalImageUrl, img: finalImageUrl, photo: finalImageUrl };
          }
          return b;
        });
        localStorage.setItem('bama_custom_branches', JSON.stringify(updated));
        localStorage.setItem('bama_branches', JSON.stringify(updated));
      }
    } catch (e) {}

    // 3. Dual Cloud Persistence:
    // A) Fast dedicated micro-records in Fly.io PostgreSQL FAQs (Code & ID for instant lookup)
    const targetQuestions = [];
    if (codeKey) targetQuestions.push(`BRANCH_PHOTO:${codeKey}`);
    if (idKey && (!codeKey || idKey !== codeKey.toLowerCase())) targetQuestions.push(`BRANCH_PHOTO:${idKey}`);
    if (targetQuestions.length === 0 && nameKey) targetQuestions.push(`BRANCH_PHOTO:${nameKey}`);

    try {
      const acGet = new AbortController();
      const getTimeout = setTimeout(() => acGet.abort(), 12000);
      const getRes = await fetch(`https://bama-club-backend.fly.dev/api/faqs/?page_size=100&_t=${Date.now()}`, {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store',
        signal: acGet.signal
      });
      clearTimeout(getTimeout);
      const getData = getRes.ok ? await getRes.json() : {};
      const results = getData.results || (Array.isArray(getData) ? getData : []);

      for (const tQ of targetQuestions) {
        const existing = results.find(f => f.question && f.question.toLowerCase().trim() === tQ.toLowerCase().trim());
        const acPost = new AbortController();
        const postTimeout = setTimeout(() => acPost.abort(), 12000);
        if (existing && existing.id) {
          await fetch(`https://bama-club-backend.fly.dev/api/faqs/${existing.id}/`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ answer: finalImageUrl, category: 'BRANCH_PHOTO' }),
            signal: acPost.signal
          }).catch(() => {});
        } else {
          await fetch('https://bama-club-backend.fly.dev/api/faqs/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
              question: tQ,
              answer: finalImageUrl,
              category: 'BRANCH_PHOTO',
              order: 999
            }),
            signal: acPost.signal
          }).catch(() => {});
        }
        clearTimeout(postTimeout);
      }
    } catch (dbErr) {
      console.warn('Failed to save branch image to PostgreSQL FAQ storage:', dbErr);
    }

    // B) Central cms-config branch_images registry in PostgreSQL
    const imagesToMerge = {};
    if (branchId) imagesToMerge[String(branchId)] = finalImageUrl;
    if (idKey) imagesToMerge[idKey] = finalImageUrl;
    if (branchCode) imagesToMerge[String(branchCode)] = finalImageUrl;
    if (codeKey) imagesToMerge[codeKey] = finalImageUrl;
    if (branchName) imagesToMerge[String(branchName)] = finalImageUrl;
    if (nameKey) imagesToMerge[nameKey] = finalImageUrl;
    await syncAllBranchImagesBackend(imagesToMerge).catch(() => {});

    invalidateBranchesCache();
    window.dispatchEvent(new Event('bama_branches_updated'));
    window.dispatchEvent(new Event('bama_data_updated'));
  } catch (err) {
    console.warn('Failed to save branch image:', err);
  }
};

export const fetchBranches = async (forceRefresh = false) => {
  if (!forceRefresh && _branchesCache && (Date.now() - _branchesCacheTime < CACHE_TTL_MS)) {
    return _branchesCache;
  }

  // Pre-seed cache instantly from local storage if memory cache is empty
  if (!_branchesCache) {
    _branchesCache = getStoredBranches();
    _branchesCacheTime = Date.now();
  }

  const branchMap = new Map();

  const deletedBranchIds = (() => {
    try {
      return JSON.parse(localStorage.getItem('bama_deleted_branch_ids') || '[]');
    } catch (e) {
      return [];
    }
  })();

  let cloudBranchImages = {};
  try {
    const localImgCache = JSON.parse(localStorage.getItem('bama_branch_images') || '{}');
    if (localImgCache && typeof localImgCache === 'object') {
      cloudBranchImages = { ...localImgCache };
    }
  } catch (e) {}

  const isBranchExcluded = (b) => {
    if (!b) return true;
    const bId = String(b.id || '').toLowerCase().trim();
    const bName = String(b.name || '').toLowerCase().trim();
    const bCode = String(b.code || '').toUpperCase().trim();

    // Permanent dummy test branches to always exclude:
    if (bName === 'cfgvhbjk' || bName === 'zxcvbnm' || (bCode === 'BAMA-DOJO-11' && bName.includes('cfgvhbjk'))) return true;

    // Head office dojo cannot be deleted
    if ((b.is_head_office ?? b.isHeadOffice) || bCode === 'PLK-01' || bName === 'pulikkal branch (head office)') {
      return false;
    }

    // If group admin explicitly deleted this branch from phone or laptop, exclude it everywhere:
    return deletedBranchIds.some(d => {
      const dLow = String(d || '').toLowerCase().trim();
      return dLow && (dLow === bId || dLow === bName || dLow === bCode.toLowerCase());
    });
  };

  // 1. Fetch directly from Fly.io live PostgreSQL server: branches, faqs, and cms-config concurrently with 4s timeout
  let fetchedFromServer = false;
  try {
    const [res, faqsRes, cmsRes] = await Promise.all([
      fetchWithTimeout(`https://bama-club-backend.fly.dev/api/branches/?_t=${Date.now()}`, {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      }, 4000),
      fetchWithTimeout(`https://bama-club-backend.fly.dev/api/faqs/?page_size=100&_t=${Date.now()}`, {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      }, 4000),
      fetchWithTimeout(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      }, 4000)
    ]);

    // A) Extract images, branch fees map, and deleted branch IDs from CMS config
    if (cmsRes && cmsRes.ok) {
      try {
        const cmsData = await cmsRes.json();
        if (cmsData?.branch_fees_map && typeof cmsData.branch_fees_map === 'object') {
          try {
            const localMap = JSON.parse(localStorage.getItem('bama_branch_fees_map') || '{}');
            const mergedMap = { ...localMap, ...cmsData.branch_fees_map };
            localStorage.setItem('bama_branch_fees_map', JSON.stringify(mergedMap));
          } catch (e) {}
        }
        if (Array.isArray(cmsData?.deleted_branch_ids)) {
          cmsData.deleted_branch_ids.forEach(did => {
            if (did) {
              const dStr = String(did).toLowerCase().trim();
              if (!deletedBranchIds.includes(String(did))) deletedBranchIds.push(String(did));
              if (!deletedBranchIds.includes(dStr)) deletedBranchIds.push(dStr);
            }
          });
          try {
            localStorage.setItem('bama_deleted_branch_ids', JSON.stringify(Array.from(new Set(deletedBranchIds))));
          } catch (e) {}
        }
        if (cmsData?.branch_images && typeof cmsData.branch_images === 'object') {
          Object.entries(cmsData.branch_images).forEach(([k, v]) => {
            if (k && isValidBranchImage(v)) {
              const kTrim = String(k).trim();
              cloudBranchImages[kTrim] = v;
              cloudBranchImages[kTrim.toLowerCase()] = v;
              cloudBranchImages[kTrim.toUpperCase()] = v;
            }
          });
        }
        if (Array.isArray(cmsData?.branches)) {
          cmsData.branches.forEach(cb => {
            const cbImg = cb.image || cb.img || cb.photo;
            if (isValidBranchImage(cbImg)) {
              if (cb.id) {
                cloudBranchImages[String(cb.id)] = cbImg;
                cloudBranchImages[String(cb.id).toLowerCase()] = cbImg;
              }
              if (cb.code) {
                cloudBranchImages[String(cb.code)] = cbImg;
                cloudBranchImages[String(cb.code).toUpperCase()] = cbImg;
              }
              if (cb.name) {
                cloudBranchImages[String(cb.name)] = cbImg;
                cloudBranchImages[String(cb.name).toLowerCase()] = cbImg;
              }
            }
          });
        }
      } catch (e) {}
    }

    // B) Extract images from FAQs micro-records SECOND (authoritative individual branch photos take precedence!)
    if (faqsRes && faqsRes.ok) {
      try {
        const faqsData = await faqsRes.json();
        const list = faqsData.results || (Array.isArray(faqsData) ? faqsData : []);
        list.forEach(f => {
          if (f.question && f.question.startsWith('BRANCH_PHOTO:') && isValidBranchImage(f.answer)) {
            const rawKey = f.question.replace('BRANCH_PHOTO:', '').trim();
            cloudBranchImages[rawKey] = f.answer;
            cloudBranchImages[rawKey.toUpperCase()] = f.answer;
            cloudBranchImages[rawKey.toLowerCase()] = f.answer;
          }
        });
      } catch (e) {}
    }

    try {
      localStorage.setItem('bama_branch_images', JSON.stringify(cloudBranchImages));
    } catch (e) {}

    if (res && res.ok) {
      const data = await res.json();
      const serverBranches = data.results || (Array.isArray(data) ? data : []);
      if (Array.isArray(serverBranches) && serverBranches.length > 0) {
        fetchedFromServer = true;
        serverBranches.forEach(b => {
          const key = String(b.name || b.code || b.id || '').toLowerCase().trim();
          if (key && !isBranchExcluded(b)) {
            const idKey = String(b.id || '').toLowerCase().trim();
            const codeKey = String(b.code || '').toUpperCase().trim();
            const nameKey = String(b.name || '').toLowerCase().trim();
            
            let resolvedImg = cloudBranchImages[b.id] ||
                              cloudBranchImages[idKey] ||
                              cloudBranchImages[b.code] ||
                              cloudBranchImages[codeKey] ||
                              cloudBranchImages[b.name] ||
                              cloudBranchImages[nameKey];

            if (!resolvedImg) {
              const foundKey = Object.keys(cloudBranchImages).find(k => {
                const kLow = k.toLowerCase().trim();
                return kLow.length > 3 && (nameKey.includes(kLow) || kLow.includes(nameKey) || codeKey === k.toUpperCase().trim());
              });
              if (foundKey && isValidBranchImage(cloudBranchImages[foundKey])) {
                resolvedImg = cloudBranchImages[foundKey];
              }
            }

            if (!resolvedImg || !isValidBranchImage(resolvedImg)) {
              resolvedImg = (isValidBranchImage(b.image) ? b.image : null) ||
                            (isValidBranchImage(b.photo) ? b.photo : null) ||
                            ((b.is_head_office ?? b.isHeadOffice) ? '/assets/prog_adults.jpg' : '/assets/prog_kids.jpg');
            }

            const feeInfo = getBranchFeeSettings(b.id || b.name, [b]);
            const mFee = (b.monthly_fee !== undefined && b.monthly_fee !== null && !isNaN(parseInt(b.monthly_fee))) ? parseInt(b.monthly_fee) : feeInfo.monthlyFee;
            const aFee = (b.admission_fee !== undefined && b.admission_fee !== null && !isNaN(parseInt(b.admission_fee))) ? parseInt(b.admission_fee) : feeInfo.admissionFee;

            branchMap.set(key, {
              ...b,
              monthly_fee: mFee,
              monthlyFee: mFee,
              admission_fee: aFee,
              admissionFee: aFee,
              school_batch_fee: feeInfo.schoolBatchFee ?? mFee,
              schoolBatchFee: feeInfo.schoolBatchFee ?? mFee,
              billing_mode: feeInfo.billingMode || b.billing_mode,
              billingMode: feeInfo.billingMode || b.billingMode,
              isHeadOffice: b.is_head_office ?? b.isHeadOffice,
              head: b.branch_head || b.head,
              image: resolvedImg,
              img: resolvedImg,
              photo: resolvedImg
            });
          }
        });
      }
    }
  } catch (err) {
    console.error('Failed to fetch branches from Fly.io live server:', err);
  }

  // 2. Extract any custom images from local storage, or merge offline branches ONLY if server was completely unreachable
  try {
    const saved = localStorage.getItem('bama_custom_branches');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        parsed.forEach(b => {
          if (!b) return;
          const key = String(b.name || b.code || b.id || '').toLowerCase().trim();
          const customImg = b.image || b.img || b.photo;

          if (fetchedFromServer) {
            // Live Server is authoritative across all devices!
            if (key && branchMap.has(key)) {
              const existing = branchMap.get(key);
              if (!isValidBranchImage(existing.image) && isValidBranchImage(customImg)) {
                branchMap.set(key, {
                  ...existing,
                  image: customImg,
                  img: customImg,
                  photo: customImg
                });
              }
            }
          } else {
            // Server was completely offline: populate from local cache
            if (key && !isBranchExcluded(b)) {
              const finalImg = isValidBranchImage(customImg) ? customImg : (b.image && isValidBranchImage(b.image) ? b.image : ((b.isHeadOffice || b.is_head_office) ? '/assets/prog_adults.jpg' : '/assets/prog_kids.jpg'));
              branchMap.set(key, {
                ...b,
                image: finalImg,
                img: finalImg,
                photo: finalImg
              });
            }
          }
        });
      }
    }
  } catch (e) {}

  // 3. Fallback to INITIAL_BRANCHES only if absolutely nothing was found anywhere
  if (branchMap.size === 0) {
    INITIAL_BRANCHES.forEach(b => {
      const key = String(b.name || b.code || b.id || '').toLowerCase().trim();
      if (key && !isBranchExcluded(b)) {
        branchMap.set(key, b);
      }
    });
  }

  const cleaned = sanitizeBranches(Array.from(branchMap.values()).filter(b => !isBranchExcluded(b)));
  const result = cleaned.length > 0 ? cleaned : INITIAL_BRANCHES;
  _branchesCache = result;
  _branchesCacheTime = Date.now();
  try {
    safeLocalStorageSet('bama_custom_branches', result);
    safeLocalStorageSet('bama_branches', result);
  } catch (e) {}
  return result;
};

// Generate a guaranteed unique branch code (e.g. BAMA-DOJO-11) that never collides with existing dojos
export const generateUniqueBranchCode = (existingBranches = []) => {
  const existingCodes = new Set(
    (existingBranches || []).map(b => String(b.code || '').toUpperCase().trim()).filter(Boolean)
  );
  
  let maxNum = 0;
  for (const code of existingCodes) {
    const match = code.match(/BAMA-DOJO-?(\d+)/i) || code.match(/DOJO-?(\d+)/i) || code.match(/-(\d+)$/);
    if (match && match[1]) {
      const n = parseInt(match[1], 10);
      if (!isNaN(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }

  let nextNum = Math.max(maxNum + 1, (existingBranches?.length || 0) + 1);
  let candidate = nextNum < 10 ? `BAMA-DOJO-0${nextNum}` : `BAMA-DOJO-${nextNum}`;
  while (existingCodes.has(candidate)) {
    nextNum++;
    candidate = nextNum < 10 ? `BAMA-DOJO-0${nextNum}` : `BAMA-DOJO-${nextNum}`;
  }
  return candidate;
};

export const createBranchBackend = async (branchData, retryCount = 2) => {
  const payload = {
    name: branchData.name || 'New Dojo Branch',
    code: branchData.code || generateUniqueBranchCode([]),
    address: branchData.address || 'Kerala, India',
    phone: (branchData.phone || '+91 9544085442').slice(0, 20),
    whatsapp: (branchData.whatsapp || branchData.phone || '+91 9544085442').slice(0, 20),
    email: branchData.email?.trim() || '',
    branch_head: branchData.branch_head || branchData.head || 'Sensei Abdul Rahman (5th Dan)',
    is_head_office: !!branchData.isHeadOffice,
    timings: branchData.timings || 'Mon, Wed, Fri: 5:00 PM - 7:00 PM',
    status: branchData.status || 'Active'
  };
  if (branchData.monthly_fee !== undefined || branchData.monthlyFee !== undefined) {
    payload.monthly_fee = branchData.monthly_fee ?? branchData.monthlyFee;
  }
  if (branchData.admission_fee !== undefined || branchData.admissionFee !== undefined) {
    payload.admission_fee = branchData.admission_fee ?? branchData.admissionFee;
  }

  try {
    const deletedIds = JSON.parse(localStorage.getItem('bama_deleted_branch_ids') || '[]');
    const toRemove = [branchData.name, branchData.code, branchData.id].filter(Boolean).map(x => String(x).toLowerCase().trim());
    const filtered = deletedIds.filter(x => !toRemove.includes(String(x).toLowerCase().trim()));
    localStorage.setItem('bama_deleted_branch_ids', JSON.stringify(filtered));
  } catch (e) {}

  for (let attempt = 0; attempt <= retryCount; attempt++) {
    try {
      const res = await fetch('https://bama-club-backend.fly.dev/api/branches/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const serverData = await res.json();
        const finalImg = branchData.image || branchData.photo || branchData.img;
        if (finalImg && !finalImg.startsWith('/assets/')) {
          try {
            await saveBranchImageBackend(serverData.id, finalImg, serverData.code, serverData.name);
          } catch (e) {}
        }
        invalidateBranchesCache();
        return { 
          success: true, 
          ...branchData, 
          ...serverData,
          image: finalImg || (branchData.isHeadOffice ? '/assets/prog_adults.jpg' : '/assets/prog_kids.jpg'),
          img: finalImg || (branchData.isHeadOffice ? '/assets/prog_adults.jpg' : '/assets/prog_kids.jpg'),
          photo: finalImg || (branchData.isHeadOffice ? '/assets/prog_adults.jpg' : '/assets/prog_kids.jpg')
        };
      }

      // If server returned 500/502/503/504 or SSL dropped and we can retry:
      if ((res.status >= 500 || res.status === 408) && attempt < retryCount) {
        await new Promise(r => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }

      const errText = await res.text();
      let errMsg = errText;
      try {
        const errJson = JSON.parse(errText);
        errMsg = Object.entries(errJson)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
          .join(' | ');
      } catch (e) {
        if (errText.includes('OperationalError') || errText.includes('SSL connection') || errText.includes('<!DOCTYPE')) {
          errMsg = 'Server connection was momentarily waking up. Please tap "Save Branch Dojo" again.';
        }
      }
      console.error('Failed to create branch on backend:', res.status, errMsg);
      return { error: true, message: errMsg, ...branchData };
    } catch (err) {
      if (attempt < retryCount) {
        await new Promise(r => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }
      console.error('Failed to create branch on backend:', err);
      return { error: true, message: err.message || 'Connection error. Please try again.', ...branchData };
    }
  }
};

export const updateBranchBackend = async (id, branchData) => {
  try {
    const payload = {
      name: branchData.name || 'Dojo Branch',
      code: branchData.code || `BAMA-DOJO-${Math.floor(10 + Math.random() * 90)}`,
      address: branchData.address || 'Kerala, India',
      phone: branchData.phone || '+91 9544085442',
      whatsapp: branchData.whatsapp || branchData.phone || '+91 9544085442',
      email: branchData.email || '',
      branch_head: branchData.branch_head || branchData.head || 'Sensei Abdul Rahman (5th Dan)',
      is_head_office: !!branchData.isHeadOffice,
      timings: branchData.timings || 'Mon, Wed, Fri: 5:00 PM - 7:00 PM',
      status: branchData.status || 'Active'
    };
    if (branchData.monthly_fee !== undefined || branchData.monthlyFee !== undefined) {
      payload.monthly_fee = branchData.monthly_fee ?? branchData.monthlyFee;
    }
    if (branchData.admission_fee !== undefined || branchData.admissionFee !== undefined) {
      payload.admission_fee = branchData.admission_fee ?? branchData.admissionFee;
    }
    
    let targetBackendId = (typeof id === 'string' && id.length > 20) ? id : null;
    if (!targetBackendId) {
      try {
        const ac = new AbortController();
        const timeout = setTimeout(() => ac.abort(), 4000);
        const bRes = await fetch('https://bama-club-backend.fly.dev/api/branches/', { signal: ac.signal });
        clearTimeout(timeout);
        if (bRes.ok) {
          const bData = await bRes.json();
          const list = bData.results || (Array.isArray(bData) ? bData : []);
          const match = list.find(x => 
            (x.code && String(x.code).toUpperCase() === String(branchData.code).toUpperCase()) ||
            (x.name && String(x.name).toLowerCase() === String(branchData.name).toLowerCase())
          );
          if (match && match.id) targetBackendId = match.id;
        }
      } catch (e) {}
    }

    if (targetBackendId) {
      const ac = new AbortController();
      const timeout = setTimeout(() => ac.abort(), 5000);
      await fetch(`https://bama-club-backend.fly.dev/api/branches/${targetBackendId}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
        signal: ac.signal
      });
      clearTimeout(timeout);
    }
    invalidateBranchesCache();
  } catch (err) {
    console.error('Failed to update branch on backend:', err);
  }
};

export const deleteBranchBackend = async (id, branchName = '') => {
  invalidateBranchesCache();
  try {
    const deletedIds = JSON.parse(localStorage.getItem('bama_deleted_branch_ids') || '[]');
    if (id) deletedIds.push(String(id));
    if (branchName) deletedIds.push(String(branchName).toLowerCase().trim());
    localStorage.setItem('bama_deleted_branch_ids', JSON.stringify(Array.from(new Set(deletedIds))));
  } catch (e) {}

  try {
    const saved = localStorage.getItem('bama_custom_branches');
    if (saved) {
      const parsed = JSON.parse(saved);
      const filtered = parsed.filter(b => b.id !== id && b.name !== branchName);
      safeLocalStorageSet('bama_custom_branches', filtered);
      safeLocalStorageSet('bama_branches', filtered);
    }
  } catch (e) {}

  // Synchronize deleted IDs and clean up schedules in global cms-config so all devices immediately purge it
  try {
    const cmsRes = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`);
    if (cmsRes.ok) {
      const cms = await cmsRes.json();
      const curDeleted = Array.isArray(cms.deleted_branch_ids) ? cms.deleted_branch_ids : [];
      const toAdd = [String(id || ''), String(branchName || '').toLowerCase().trim()].filter(Boolean);
      const updatedDeleted = Array.from(new Set([...curDeleted, ...toAdd]));

      // Also clean up schedules for this deleted branch
      let updatedSchedules = cms.training_schedules;
      if (Array.isArray(updatedSchedules) && branchName) {
        const normTarget = String(branchName).toLowerCase().trim();
        updatedSchedules = updatedSchedules.filter(s => {
          const sB = String(s.branch || s.branch_name || '').toLowerCase().trim();
          return sB !== normTarget && !sB.includes(normTarget);
        });
      }

      await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...cms,
          deleted_branch_ids: updatedDeleted,
          training_schedules: updatedSchedules
        })
      });
    }
  } catch (e) {}

  try {
    if (typeof id === 'string' && id.length > 20) {
      const res = await fetch(`https://bama-club-backend.fly.dev/api/branches/${id}/`, {
        method: 'DELETE'
      });
      if (res.ok || res.status === 204) {
        return { success: true };
      }
    }

    const res = await fetch('https://bama-club-backend.fly.dev/api/branches/', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      const serverBranches = data.results || (Array.isArray(data) ? data : []);
      const match = serverBranches.find(b => 
        String(b.id) === String(id) || 
        (branchName && String(b.name || '').toLowerCase().trim() === String(branchName).toLowerCase().trim())
      );
      if (match && match.id) {
        await fetch(`https://bama-club-backend.fly.dev/api/branches/${match.id}/`, {
          method: 'DELETE'
        });
      }
    }
  } catch (err) {
    console.error('Failed to delete branch on backend:', err);
  }
  return { success: true };
};

export const deleteTrainingScheduleBackend = async (id, shiftName = '') => {
  const normShiftName = String(shiftName || '').toLowerCase().trim();
  const normId = String(id || '').trim();

  // 1. Update local deleted list
  try {
    const deletedShifts = JSON.parse(localStorage.getItem('bama_deleted_shift_ids') || '[]');
    if (normId) deletedShifts.push(normId);
    if (normShiftName) deletedShifts.push(normShiftName);
    localStorage.setItem('bama_deleted_shift_ids', JSON.stringify(Array.from(new Set(deletedShifts))));
  } catch (e) {}

  // 2. Remove from local storage immediately
  try {
    const stored = localStorage.getItem('bama_training_schedules');
    if (stored) {
      const parsed = JSON.parse(stored);
      const filtered = parsed.filter(s => {
        const sId = String(s.id || '').trim();
        const sName = String(s.name || '').toLowerCase().trim();
        if (normId && sId === normId) return false;
        if (normShiftName && sName === normShiftName) return false;
        return true;
      });
      localStorage.setItem('bama_training_schedules', JSON.stringify(filtered));
      saveTrainingSchedulesBackend(filtered).catch(() => {});
    }
  } catch (e) {}

  // 3. Delete matching shift announcements on Fly.io PostgreSQL database
  try {
    const res = await fetch('https://bama-club-backend.fly.dev/api/announcements/?category=TRAINING_SHIFT', {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    if (res.ok) {
      const data = await res.json();
      const announcements = data.results || (Array.isArray(data) ? data : []);
      for (const a of announcements) {
        let isMatch = (normId && String(a.id).trim() === normId);
        if (!isMatch && normShiftName && String(a.title || '').toLowerCase().trim() === normShiftName) {
          isMatch = true;
        }
        if (!isMatch && a.content) {
          try {
            const parsed = JSON.parse(a.content);
            if (normId && String(parsed.id || '').trim() === normId) isMatch = true;
            if (normShiftName && String(parsed.name || '').toLowerCase().trim() === normShiftName) isMatch = true;
          } catch (e) {}
        }

        if (isMatch) {
          await fetch(`https://bama-club-backend.fly.dev/api/announcements/${a.id}/`, {
            method: 'DELETE'
          });
        }
      }
    }
  } catch (err) {
    console.error('Failed to delete shift on Fly.io backend:', err);
  }

  // 4. Persist global tombstone on PostgreSQL backend so EVERY OTHER DEVICE (Phone / Laptop) immediately stays in sync!
  try {
    const tombstonePayload = {
      title: `DELETED_SHIFT:${normShiftName || normId}`,
      content: JSON.stringify({ deleted_id: normId, deleted_name: normShiftName, deleted_at: new Date().toISOString() }),
      category: 'DELETED_SHIFT',
      is_important: false
    };
    await fetch('https://bama-club-backend.fly.dev/api/announcements/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(tombstonePayload)
    });
  } catch (err) {}
};

// Helper to parse timing slot string (handles girls batches, day:time, etc.)
export const parseBranchSlot = (slot, branchName) => {
  let days = 'Mon, Wed, Fri';
  let time = slot;
  let name = '';
  let target = 'All Belts & Cadets';

  const parenMatch = String(slot).match(/^(.*?)\((.*?)\)$/);
  if (parenMatch && !String(slot).match(/^[A-Za-z,\s&]+:/)) {
    name = String(slot).trim();
    days = 'Girls Special Batch';
    time = parenMatch[2].trim();
    target = 'Girls Batch';
  } else {
    const colonIdx = String(slot).indexOf(':');
    if (colonIdx > 0) {
      days = String(slot).substring(0, colonIdx).trim();
      time = String(slot).substring(colonIdx + 1).trim();
    }
    name = `${branchName} (${slot})`;
  }
  return { days, time, name, target };
};

// Strict deduplication helper for training schedules / shifts
export const deduplicateSchedules = (schedules) => {
  if (!Array.isArray(schedules)) return [];
  const map = new Map();
  schedules.forEach(s => {
    if (!s) return;
    const sName = String(s.name || '').toLowerCase().trim();
    let normBranch = String(s.branch || s.branch_name || '').trim();
    if (normBranch.includes('2026')) {
      normBranch = normBranch.replace(/\s*2026\s*/g, ' ').trim();
    }
    const bLow = normBranch.toLowerCase();
    if (sName.startsWith('general training batch') || bLow === 'zxcvbnm' || bLow === 'cfgvhbjk' || sName.includes('cfgvhbjk')) return;
    
    // Normalized composite key: branch + days + time
    const bKey = getBranchKeyFromStr(normBranch || sName);
    const dKey = String(s.days || '').toLowerCase().trim();
    const tKey = String(s.time || '').toLowerCase().trim();
    const compositeKey = `${bKey}__${dKey}__${tKey}`;

    const normalizedSchedule = {
      ...s,
      branch: normBranch
    };

    if (map.has(compositeKey)) {
      const existing = map.get(compositeKey);
      map.set(compositeKey, { ...existing, ...normalizedSchedule });
    } else {
      map.set(compositeKey, normalizedSchedule);
    }
  });
  return Array.from(map.values());
};

export const saveTrainingSchedulesBackend = async (schedules) => {
  if (!Array.isArray(schedules)) return false;
  invalidateSchedulesCache();
  const cleanSchedules = deduplicateSchedules(schedules);
  try {
    const existingRes = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    const existingData = existingRes.ok ? await existingRes.json() : {};
    const updatedData = { ...existingData, training_schedules: cleanSchedules };
    const res = await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(updatedData)
    });
    return res.ok;
  } catch (e) {
    console.error('Failed to sync training schedules to backend cms-config:', e);
    return false;
  }
};

export const createTrainingScheduleBackend = async (shiftData) => {
  invalidateSchedulesCache();
  try {
    const stored = localStorage.getItem('bama_training_schedules');
    const existing = stored ? JSON.parse(stored) : [];

    const bKey = String(shiftData.branch || '').toLowerCase().trim();
    const dKey = String(shiftData.days || '').toLowerCase().trim();
    const tKey = String(shiftData.time || '').toLowerCase().trim();

    let updated = [];
    const matchIndex = existing.findIndex(s => {
      if (!s) return false;
      if (s.id && shiftData.id && s.id === shiftData.id) return true;
      const sb = String(s.branch || '').toLowerCase().trim();
      const sd = String(s.days || '').toLowerCase().trim();
      const st = String(s.time || '').toLowerCase().trim();
      return sb === bKey && sd === dKey && st === tKey;
    });

    if (matchIndex >= 0) {
      // Overwrite / update existing matching schedule instead of creating a duplicate!
      const targetId = existing[matchIndex].id || shiftData.id;
      updated = existing.map((s, idx) => idx === matchIndex ? { ...s, ...shiftData, id: targetId } : s);
    } else {
      updated = [...existing, shiftData];
    }

    const clean = deduplicateSchedules(updated);
    localStorage.setItem('bama_training_schedules', JSON.stringify(clean));
    await saveTrainingSchedulesBackend(clean);
  } catch (err) {
    console.error('Failed to create shift on backend:', err);
  }
  return shiftData;
};

export const updateTrainingScheduleBackend = async (id, shiftData) => {
  invalidateSchedulesCache();
  try {
    const stored = localStorage.getItem('bama_training_schedules');
    const existing = stored ? JSON.parse(stored) : [];
    const updated = existing.map(s => s.id === id ? { ...s, ...shiftData } : s);
    const clean = deduplicateSchedules(updated);
    localStorage.setItem('bama_training_schedules', JSON.stringify(clean));
    await saveTrainingSchedulesBackend(clean);
  } catch (err) {
    console.error('Failed to update shift on backend:', err);
  }
};


export const filterOutDummyShifts = (list) => {
  if (!Array.isArray(list)) return [];
  return deduplicateSchedules(list.filter(s => {
    if (!s) return false;
    const sName = String(s.name || '').toLowerCase().trim();
    const sBranch = String(s.branch || s.branch_name || '').toLowerCase().trim();
    const sTime = String(s.time || '').toLowerCase().trim();
    if (sName.startsWith('general training batch') || sBranch === 'zxcvbnm' || sBranch === 'cfgvhbjk' || sName.includes('cfgvhbjk')) return false;
    // Drop ghost / redundant regular timings for Airport Karate
    if (sBranch.includes('airport') && (sTime === 'regular dojo timings' || sName.includes('regular dojo timings'))) return false;
    return true;
  }));
};

export const fetchTrainingSchedules = async (forceRefresh = false) => {
  if (!forceRefresh && _schedulesCache && (Date.now() - _schedulesCacheTime < CACHE_TTL_MS)) {
    return _schedulesCache;
  }

  const scheduleMap = new Map();
  let serverSchedules = [];

  // 1. Fetch persistent schedules directly from Fly.io PostgreSQL cms-config
  try {
    const res = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.training_schedules) && data.training_schedules.length > 0) {
        serverSchedules = deduplicateSchedules(data.training_schedules);
        serverSchedules.forEach(s => {
          if (s && s.id) {
            const bKey = String(s.branch || s.branch_name || '').toLowerCase().trim();
            const dKey = String(s.days || '').toLowerCase().trim();
            const tKey = String(s.time || '').toLowerCase().trim();
            const key = `${bKey}__${dKey}__${tKey}`;
            scheduleMap.set(key, s);
          }
        });
      }
    }
  } catch (err) {
    console.error('Failed to fetch training schedules from Fly.io cms-config:', err);
  }

  // 2. Load from localStorage if any
  try {
    const stored = localStorage.getItem('bama_training_schedules');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        const cleanLocal = deduplicateSchedules(parsed);
        cleanLocal.forEach(s => {
          if (s && s.id) {
            const bKey = String(s.branch || s.branch_name || '').toLowerCase().trim();
            const dKey = String(s.days || '').toLowerCase().trim();
            const tKey = String(s.time || '').toLowerCase().trim();
            const key = `${bKey}__${dKey}__${tKey}`;
            if (!scheduleMap.has(key)) {
              scheduleMap.set(key, s);
            }
          }
        });
      }
    }
  } catch (e) {}

  // 3. Guarantee that EVERY active branch in the academy has all of its official timing slots populated!
  try {
    let branches = [];
    try {
      const storedBranches = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
      if (storedBranches) branches = JSON.parse(storedBranches);
    } catch (e) {}
    if (!Array.isArray(branches) || branches.length === 0) {
      branches = INITIAL_BRANCHES;
    }

    branches.forEach(b => {
      if (!b || !b.name || !b.timings) return;
      const rawTimings = String(b.timings).trim();
      const slots = rawTimings.includes('|') ? rawTimings.split('|').map(x => x.trim()) : [rawTimings];
      const bBranchKey = getBranchKeyFromStr(b.name);
      const prog = b.name.toLowerCase().includes('kick') ? 'Kickboxing' : (b.name.toLowerCase().includes('fitness') ? 'Fitness Training' : 'Karate (Shotokan)');

      slots.forEach((slot, sIdx) => {
        if (!slot) return;
        const { days, time, name, target } = parseBranchSlot(slot, b.name);
        const dKey = String(days).toLowerCase().trim();
        const tKey = String(time).toLowerCase().trim();
        const key = `${bBranchKey}__${dKey}__${tKey}`;

        // Check if an existing schedule matches this branch and slot/time
        const alreadyExists = Array.from(scheduleMap.values()).some(s => {
          const sB = getBranchKeyFromStr(s.branch || s.branch_name || s.name);
          if (sB !== bBranchKey) return false;
          const sD = String(s.days || '').toLowerCase().trim();
          const sT = String(s.time || '').toLowerCase().trim();
          const sN = String(s.name || '').toLowerCase().trim();
          const slotLow = String(slot).toLowerCase().trim();
          const nameLow = String(name).toLowerCase().trim();

          if (sN === slotLow || sN === nameLow) return true;
          if (sD === dKey && sT === tKey) return true;
          if (sT === slotLow) return true;
          return false;
        });

        if (!alreadyExists && !scheduleMap.has(key)) {
          const bId = b.id || b.code || b.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
          scheduleMap.set(key, {
            id: `shift-${bId}-${sIdx}`,
            name: name,
            branch: b.name,
            branch_name: b.name,
            days: days,
            time: time,
            program: prog,
            instructor: b.branch_head || 'Sensei Abdul Rahman (5th Dan)',
            targetGroup: target,
            status: 'Active'
          });
        }
      });
    });
  } catch (err) {
    console.error('Error auto-populating branch schedules from timings:', err);
  }

  const finalSchedules = filterOutDummyShifts(Array.from(scheduleMap.values()));
  
  if (finalSchedules.length > 0) {
    try {
      localStorage.setItem('bama_training_schedules', JSON.stringify(finalSchedules));
      if (serverSchedules.length < finalSchedules.length) {
        saveTrainingSchedulesBackend(finalSchedules).catch(() => {});
      }
    } catch (e) {}
  }

  _schedulesCache = finalSchedules;
  _schedulesCacheTime = Date.now();
  return finalSchedules;
};

export const fetchFees = async () => {
  let serverFees = [];
  try {
    const res = await api.get('/fees/');
    serverFees = res.data.results || res.data || [];
    let nextUrl = res.data.next;
    while (nextUrl) {
      try {
        const nextPath = nextUrl.replace(/^https?:\/\/[^/]+\/api/, '');
        const nextRes = await api.get(nextPath);
        const nextResults = nextRes.data.results || (Array.isArray(nextRes.data) ? nextRes.data : []);
        serverFees = serverFees.concat(nextResults);
        nextUrl = nextRes.data.next;
      } catch (pageErr) {
        console.warn('[Fees] Error fetching next page:', pageErr);
        break;
      }
    }
    if (!Array.isArray(serverFees)) serverFees = [];
  } catch (err) {
    serverFees = [];
  }

  // Get ALL cadets from local persistent roster
  const cadets = getStoredStudents();

  // Create a lookup map by student admission number or ID
  const serverFeeMap = new Map();
  serverFees.forEach(f => {
    const std = f.student_detail || {};
    const admKey = String(std.admissionNo || std.admission_no || f.student || f.id || '').toLowerCase().trim();
    if (admKey) serverFeeMap.set(admKey, f);
  });

  // Build 100% accurate fee items ONLY for EVERY registered cadet in the actual roster!
  const cadetFees = cadets.map(s => {
    const admKey = String(s.admissionNo || s.admission_no || s.id || '').toLowerCase().trim();
    const matchedServerFee = serverFeeMap.get(admKey);
    
    // Calculate accurate amounts from cadet record
    const amount = parseInt(s.feeAmount ?? s.fee_amount) || 500;
    const paid = matchedServerFee && matchedServerFee.paid_amount !== undefined 
      ? parseFloat(matchedServerFee.paid_amount) 
      : parseInt(s.initialPaidAmount ?? s.initial_paid_amount) || 0;
    const pending = Math.max(0, amount - paid);
    const status = pending === 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Pending';

    return {
      id: matchedServerFee ? matchedServerFee.id : `fee-${s.id || s.admissionNo}`,
      student: s.id,
      student_detail: s,
      month: matchedServerFee ? (matchedServerFee.month || 'August') : 'August',
      year: matchedServerFee ? (matchedServerFee.year || 2026) : 2026,
      amount: amount,
      paid_amount: paid,
      pending_amount: pending,
      status: status,
      receipt_no: matchedServerFee ? matchedServerFee.receipt_no : `REC-${s.admissionNo || s.admission_no || s.id}`
    };
  });

  return cadetFees;
};

export const fetchBeltGradings = async () => {
  try {
    const res = await api.get('/belt-gradings/');
    return res.data.results || res.data;
  } catch (err) {
    const cadets = getStoredStudents();
    return cadets.map(s => ({
      id: `grading-${s.id || s.admissionNo}`,
      student_detail: s,
      previous_belt: 'White Belt',
      target_belt: s.currentBelt || s.current_belt || 'Yellow Belt',
      exam_date: '2026-06-15',
      result: 'Pass',
      examiner: 'Sensei Abdul Rahman (5th Dan)',
      certificate_no: `CERT-${s.admissionNo}`
    }));
  }
};

export const fetchExamSchedules = async () => {
  try {
    const res = await api.get('/exam-schedules/');
    return res.data.results || res.data;
  } catch (err) {
    return [
      {
        id: 'exam-sep-2026',
        exam_name: 'September Color Belt Examination',
        exam_code: 'EXAM-2026-SEP',
        exam_date: '2026-09-20',
        registration_start: '2026-08-01',
        registration_end: '2026-09-15',
        venue: 'Main Dojo, Pulikkal',
        exam_fee: 1000.00,
        currency: 'INR',
        eligible_belt: 'All Belts',
        max_candidates: 100,
        status: 'Active'
      }
    ];
  }
};

export const createExamScheduleBackend = async (data) => {
  try {
    const res = await api.post('/exam-schedules/', data);
    return res.data;
  } catch (err) {
    return data;
  }
};

export const updateExamScheduleBackend = async (id, data) => {
  try {
    const res = await api.patch(`/exam-schedules/${id}/`, data);
    return res.data;
  } catch (err) {
    return data;
  }
};

export const fetchCompetitionsBackend = async () => {
  try {
    const res = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.competitions)) {
        return data.competitions.filter(c => c.id !== 'comp-101' && c.id !== 'comp-102');
      }
    }
  } catch (err) {}
  return [];
};

export const saveCompetitionsBackend = async (competitions) => {
  try {
    const existingRes = await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
      headers: { 'Accept': 'application/json' }
    });
    const existingData = existingRes.ok ? await existingRes.json() : {};
    const updated = { ...existingData, competitions };
    await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(updated)
    });
  } catch (err) {}
};

export const fetchStaffBackend = async () => {
  try {
    const res = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.staff_list) && data.staff_list.length > 0) return data.staff_list;
    }
  } catch (err) {}
  return null;
};

export const saveStaffBackend = async (staffList) => {
  try {
    const existingRes = await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
      headers: { 'Accept': 'application/json' }
    });
    const existingData = existingRes.ok ? await existingRes.json() : {};
    const updated = { ...existingData, staff_list: staffList };
    await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(updated)
    });
  } catch (err) {}
};

export const fetchFormCategoryListsBackend = async (examId = null) => {
  try {
    const url = examId ? `/grading-registrations/form-category-lists/?exam=${examId}` : '/grading-registrations/form-category-lists/';
    const res = await api.get(url);
    return res.data;
  } catch (err) {
    return null;
  }
};

export const fetchExamDashboardStatsBackend = async (examId = null) => {
  try {
    const url = examId ? `/grading-registrations/dashboard-stats/?exam=${examId}` : '/grading-registrations/dashboard-stats/';
    const res = await api.get(url);
    return res.data;
  } catch (err) {
    return null;
  }
};

export const fetchAllGradingRegistrations = async () => {
  let all = [];
  let nextUrl = '/grading-registrations/?page_size=1000';
  try {
    while (nextUrl) {
      const res = await api.get(nextUrl);
      const data = res.data;
      if (Array.isArray(data)) {
        all = data;
        break;
      } else if (data && data.results) {
        all = all.concat(data.results);
        if (data.next) {
          const match = data.next.match(/(\/api\/grading-registrations\/.*|\?.*)/);
          nextUrl = match ? (match[1].startsWith('?') ? `/grading-registrations/${match[1]}` : match[1].replace('/api', '')) : null;
        } else {
          nextUrl = null;
        }
      } else {
        break;
      }
    }
  } catch (err) {
    console.warn('Failed to fetch all grading registrations:', err);
  }
  return all;
};

export const fetchAllBeltGradings = async () => {
  let all = [];
  let nextUrl = '/belt-gradings/?page_size=1000';
  try {
    while (nextUrl) {
      const res = await api.get(nextUrl);
      const data = res.data;
      if (Array.isArray(data)) {
        all = data;
        break;
      } else if (data && data.results) {
        all = all.concat(data.results);
        if (data.next) {
          const match = data.next.match(/(\/api\/belt-gradings\/.*|\?.*)/);
          nextUrl = match ? (match[1].startsWith('?') ? `/belt-gradings/${match[1]}` : match[1].replace('/api', '')) : null;
        } else {
          nextUrl = null;
        }
      } else {
        break;
      }
    }
  } catch (err) {
    console.warn('Failed to fetch all belt gradings:', err);
  }
  return all;
};

export const publicSubmitExamRegistrationBackend = async (data) => {
  try {
    const res = await api.post('/grading-registrations/public-register/', data);
    return res.data;
  } catch (err) {
    // Fallback to standard creation
    const res = await api.post('/grading-registrations/', data);
    return res.data;
  }
};

export const fetchAttendanceFromBackend = async (dateStr, branch = null) => {
  try {
    let url = `/attendance/?date=${encodeURIComponent(dateStr)}`;
    if (branch && branch !== 'All' && branch !== 'ALL') {
      url += `&branch=${encodeURIComponent(branch)}`;
    }
    const res = await api.get(url);
    const results = res.data.results || (Array.isArray(res.data) ? res.data : []);
    const map = {};
    results.forEach(a => {
      const sId = a.student_detail?.id || a.student;
      const sAdm = a.student_detail?.admissionNo || a.student_detail?.admission_no;
      const stat = String(a.status || 'Present').toUpperCase();
      if (sId) map[sId] = stat;
      if (sAdm) map[sAdm] = stat;
    });
    return map;
  } catch (err) {
    console.warn('Failed to fetch attendance from backend:', err);
    return null;
  }
};

export const saveAttendanceToBackend = async (dateStr, records, studentsList, branch = null, dayStatus = 'CLASS', holidayReason = '', applyAllBranches = false) => {
  try {
    // 1. Try atomic bulk save endpoint on Fly.io
    const payload = {
      date: dateStr,
      records: records,
      branch: (branch && branch !== 'All' && branch !== 'ALL') ? branch : null,
      day_status: dayStatus,
      holiday_reason: holidayReason,
      apply_all_branches: applyAllBranches,
      marked_by: 'Sensei Master'
    };

    try {
      const res = await api.post('/attendance/bulk-save/', payload);
      if (res && (res.status === 200 || res.status === 201)) {
        return true;
      }
    } catch (bulkErr) {
      console.warn('Bulk save endpoint fallback:', bulkErr);
    }

    // 2. Resilient fallback for individual record upserts
    if (dayStatus !== 'HOLIDAY' && records) {
      const entries = Object.entries(records);
      for (const [studentKey, status] of entries) {
        const formattedStatus = (status || 'PRESENT').toLowerCase() === 'absent' ? 'Absent' 
          : (status || 'PRESENT').toLowerCase() === 'late' ? 'Late' 
          : 'Present';

        const cadet = (studentsList || []).find(s => 
          String(s.id).trim() === String(studentKey).trim() || 
          String(s.admissionNo || s.admission_no).trim() === String(studentKey).trim()
        );

        const singlePayload = {
          student: cadet ? (cadet.id || cadet.admissionNo || cadet.admission_no) : studentKey,
          branch: cadet ? (cadet.branch_id || cadet.branch) : null,
          date: dateStr,
          status: formattedStatus,
          marked_by: 'Sensei Master'
        };

        try {
          await api.post('/attendance/', singlePayload);
        } catch (e) {}
      }
    }

    return true;
  } catch (err) {
    console.error('saveAttendanceToBackend error:', err);
    return false;
  }
};

export const fetchDayStatusFromBackend = async (dateStr, branch = null) => {
  try {
    let url = `/attendance/day-status/?date=${encodeURIComponent(dateStr)}`;
    if (branch && branch !== 'All' && branch !== 'ALL') {
      url += `&branch=${encodeURIComponent(branch)}`;
    }
    const res = await api.get(url);
    return res.data;
  } catch (err) {
    return null;
  }
};

export const saveDayStatusToBackend = async (dateStr, status, reason = '', branch = null, applyAllBranches = false) => {
  try {
    const payload = {
      date: dateStr,
      status: status,
      reason: reason,
      branch: (branch && branch !== 'All' && branch !== 'ALL') ? branch : null,
      apply_all_branches: applyAllBranches
    };
    const res = await api.post('/attendance/day-status/', payload);
    return res.data;
  } catch (err) {
    return null;
  }
};

export const fetchMonthlyDayStatusesFromBackend = async (monthPrefix, branch = null) => {
  try {
    let url = `/attendance/monthly-statuses/?month=${encodeURIComponent(monthPrefix)}`;
    if (branch && branch !== 'All' && branch !== 'ALL') {
      url += `&branch=${encodeURIComponent(branch)}`;
    }
    const res = await api.get(url);
    return res.data;
  } catch (err) {
    return null;
  }
};

export const saveFeePaymentBackend = async (feeData) => {
  try {
    const payload = {
      student: feeData.student || feeData.student_id || feeData.admissionNo || feeData.id,
      month: feeData.month || 'August',
      year: parseInt(feeData.year) || 2026,
      amount: parseInt(feeData.amount) || 500,
      paid_amount: parseInt(feeData.paid_amount ?? feeData.paidAmount) || 0,
      pending_amount: parseInt(feeData.pending_amount ?? feeData.pendingAmount) || 0,
      status: feeData.status || 'Unpaid',
      receipt_no: feeData.receipt_no || `REC-${Date.now()}`
    };
    const res = await api.post('/fees/', payload);
    return res.data;
  } catch (err) {
    return feeData;
  }
};

export const saveBeltGradingBackend = async (gradingData) => {
  try {
    const payload = {
      student: gradingData.student || gradingData.student_id || gradingData.admissionNo || gradingData.id,
      previous_belt: gradingData.previous_belt || gradingData.previousBelt || 'White Belt',
      target_belt: gradingData.target_belt || gradingData.targetBelt || 'Yellow Belt',
      exam_date: gradingData.exam_date || gradingData.examDate || new Date().toISOString().split('T')[0],
      result: gradingData.result || 'Pass',
      examiner: gradingData.examiner || 'Sensei Abdul Rahman (5th Dan)',
      certificate_no: gradingData.certificate_no || `CERT-${Date.now()}`
    };
    const res = await api.post('/belt-gradings/', payload);
    return res.data;
  } catch (err) {
    return gradingData;
  }
};

// Staff & User Management API Endpoints & Local Persistent Helpers
export const getStoredStaff = () => {
  const staffMap = new Map();
  INITIAL_STAFF.forEach(s => {
    staffMap.set(String(s.username).toLowerCase().trim(), s);
  });

  try {
    const keys = ['bama_staff_list', 'bama_staff', 'bama_all_users'];
    for (const k of keys) {
      const stored = localStorage.getItem(k);
      if (stored && stored !== 'null' && stored !== 'undefined') {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsed.forEach(s => {
            const key = String(s.username || s.id || s.name || '').toLowerCase().trim();
            const isDummy = ['admin', 'instructor', 'branchadmin', 'sensei', 'stf-002', 'stf-003', 'stf-004', 'stf-005'].includes(key);
            if (key && !isDummy) {
              const existing = staffMap.get(key) || {};
              staffMap.set(key, { ...existing, ...s });
            }
          });
        }
      }
    }
  } catch (e) {}
  return Array.from(staffMap.values());
};

export const saveStoredStaff = (staffList) => {
  try {
    if (!Array.isArray(staffList)) return;
    const serialized = JSON.stringify(staffList);
    localStorage.setItem('bama_staff_list', serialized);
    localStorage.setItem('bama_staff', serialized);
    localStorage.setItem('bama_all_users', serialized);
    window.dispatchEvent(new Event('bama_staff_updated'));
    window.dispatchEvent(new Event('bama_data_updated'));
  } catch (e) {}
};

export const fetchBackendUsers = async () => {
  try {
    const res = await api.get('/users/');
    const serverUsers = res.data.results || res.data || [];
    if (Array.isArray(serverUsers) && serverUsers.length > 0) {
      const localStaff = getStoredStaff();
      const map = new Map();
      localStaff.forEach(s => map.set(String(s.username).toLowerCase().trim(), s));
      serverUsers.forEach(u => {
        const k = String(u.username).toLowerCase().trim();
        const existing = map.get(k) || {};
        map.set(k, {
          ...existing,
          id: u.id || existing.id,
          username: u.username,
          name: `${u.first_name || ''} ${u.last_name || ''}`.trim() || existing.name || u.username,
          role: u.role || existing.role || 'INSTRUCTOR',
          branch: u.branch_name || existing.branch || 'Chungam Branch Dojo',
          email: u.email || existing.email,
          phone: u.phone || existing.phone,
          permissions: existing.permissions || { students: true, attendance: true, fees: true, whatsapp: true, beltGrading: true, reports: false }
        });
      });
      const merged = Array.from(map.values());
      saveStoredStaff(merged);
      return merged;
    }
  } catch (err) {}
  return getStoredStaff();
};

export const createBackendUser = async (userData) => {
  try {
    const res = await api.post('/users/', userData);
    return res.data;
  } catch (err) {
    return null;
  }
};

export const updateBackendUser = async (userId, userData) => {
  try {
    const res = await api.patch(`/users/${userId}/`, userData);
    return res.data;
  } catch (err) {
    return null;
  }
};

export const deleteBackendUser = async (userId) => {
  try {
    const res = await api.delete(`/users/${userId}/`);
    return res.data;
  } catch (err) {
    return null;
  }
};

export const loginBackendUser = async (username, password) => {
  try {
    const res = await api.post('/auth/token/', { username, password });
    return res.data;
  } catch (err) {
    return null;
  }
};

// ==========================================
// B.A.M.A. Official WhatsApp Routing Engine
// Supports WhatsApp Business (com.whatsapp.w4b), Regular WhatsApp, and WhatsApp Web
// ==========================================

export const getPreferredWhatsAppChannel = () => {
  return localStorage.getItem('bama_preferred_whatsapp_channel') || 'BUSINESS';
};

export const setPreferredWhatsAppChannel = (channel) => {
  localStorage.setItem('bama_preferred_whatsapp_channel', channel);
  window.dispatchEvent(new Event('bama_whatsapp_pref_changed'));
};

export const formatWhatsAppNumber = (rawPhone) => {
  if (!rawPhone) return '';
  const clean = String(rawPhone).replace(/[^0-9]/g, '');
  if (clean.length === 10) return '91' + clean;
  if (clean.length === 11 && clean.startsWith('0')) return '91' + clean.slice(1);
  if (clean.length >= 10) return clean;
  return '';
};

export const resolveStudentWhatsAppRecipient = (student) => {
  if (!student) {
    return { ok: false, phone: '', isAcademyPhone: false, message: 'No cadet record found.' };
  }
  const candidates = [student.whatsapp, student.phone].filter(Boolean);
  let sawAcademy = false;
  for (const candidate of candidates) {
    if (isAcademyFallbackPhone(candidate)) {
      sawAcademy = true;
      continue;
    }
    if (validateStudentPhone(candidate, { required: true }) === '') {
      const wa = formatWhatsAppNumber(candidate);
      if (wa) {
        return { ok: true, phone: wa, isAcademyPhone: false, message: '' };
      }
    }
  }
  const name = student.name || student.student_name || 'Cadet';
  return {
    ok: false,
    phone: '',
    isAcademyPhone: sawAcademy,
    message: sawAcademy
      ? `⚠️ ${name} has Academy phone (+91 9544085442) saved instead of parent mobile! Please update parent's real phone in Student Management first.`
      : `⚠️ Valid 10-digit parent Phone / WhatsApp number is missing for ${name}. Please update it in Student Management first.`,
  };
};

export const isMobileDevice = () => {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
};

export const isAndroidDevice = () => {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
};

export const openWhatsApp = ({ phone, message, channel }) => {
  const cleanPhone = phone ? formatWhatsAppNumber(phone) : '';
  const rawMsg = message || '';
  const encodedText = encodeURIComponent(rawMsg);
  const activeChannel = channel || getPreferredWhatsAppChannel();
  const onMobile = isMobileDevice();
  const onAndroid = isAndroidDevice();

  // 1. WhatsApp Business App (com.whatsapp.w4b)
  if (activeChannel === 'BUSINESS') {
    if (onAndroid) {
      const androidIntentUri = cleanPhone 
        ? `intent://send?phone=${cleanPhone}&text=${encodedText}#Intent;package=com.whatsapp.w4b;scheme=whatsapp;end`
        : `intent://send?text=${encodedText}#Intent;package=com.whatsapp.w4b;scheme=whatsapp;end`;
      window.location.href = androidIntentUri;
      setTimeout(() => {
        const fallbackUrl = cleanPhone 
          ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`
          : `https://api.whatsapp.com/send?text=${encodedText}`;
        window.open(fallbackUrl, '_blank');
      }, 800);
      return;
    } else if (onMobile) {
      const iosUri = cleanPhone 
        ? `whatsapp-business://send?phone=${cleanPhone}&text=${encodedText}`
        : `whatsapp-business://send?text=${encodedText}`;
      window.location.href = iosUri;
      setTimeout(() => {
        const fallbackUrl = cleanPhone 
          ? `https://wa.me/${cleanPhone}?text=${encodedText}`
          : `https://wa.me/?text=${encodedText}`;
        window.open(fallbackUrl, '_blank');
      }, 800);
      return;
    } else {
      const webUrl = cleanPhone 
        ? `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`
        : `https://web.whatsapp.com/send?text=${encodedText}`;
      window.open(webUrl, '_blank');
      return;
    }
  }

  // 2. Regular Personal WhatsApp
  if (activeChannel === 'REGULAR') {
    if (onAndroid) {
      const androidIntentUri = cleanPhone 
        ? `intent://send?phone=${cleanPhone}&text=${encodedText}#Intent;package=com.whatsapp;scheme=whatsapp;end`
        : `intent://send?text=${encodedText}#Intent;package=com.whatsapp;scheme=whatsapp;end`;
      window.location.href = androidIntentUri;
      setTimeout(() => {
        const fallbackUrl = cleanPhone 
          ? `https://wa.me/${cleanPhone}?text=${encodedText}`
          : `https://wa.me/?text=${encodedText}`;
        window.open(fallbackUrl, '_blank');
      }, 800);
      return;
    } else {
      const regularUrl = cleanPhone 
        ? `https://wa.me/${cleanPhone}?text=${encodedText}`
        : `https://wa.me/?text=${encodedText}`;
      window.open(regularUrl, '_blank');
      return;
    }
  }

  // 3. WhatsApp Web (Direct Browser Tab)
  if (activeChannel === 'WEB') {
    const webUrl = cleanPhone 
      ? `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`
      : `https://web.whatsapp.com/send?text=${encodedText}`;
    window.open(webUrl, '_blank');
    return;
  }

  // 4. Universal Fallback
  const fallbackUrl = cleanPhone 
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
  window.open(fallbackUrl, '_blank');
};

/**
 * 1-Click Universal Backup Export
 * Packages all cadets, branches, training schedules, and fee settings into a clean JSON file
 */
export const exportCadetsBackupJSON = () => {
  const cadets = getStoredStudents();
  let branches = [];
  try {
    const rawBranches = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
    if (rawBranches) branches = JSON.parse(rawBranches);
  } catch (e) {}

  let schedules = [];
  try {
    const rawSchedules = localStorage.getItem('bama_training_schedules');
    if (rawSchedules) schedules = JSON.parse(rawSchedules);
  } catch (e) {}

  const feeSettings = getGlobalFeeSettings();

  const backupData = {
    app: 'BAMA Club Management',
    exportVersion: '2.5.0-PRO-MAX',
    timestamp: new Date().toISOString(),
    totalCadets: cadets.length,
    cadets: cadets,
    branches: branches,
    schedules: schedules,
    feeSettings: feeSettings
  };

  const jsonStr = JSON.stringify(backupData, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const downloadAnchor = document.createElement('a');
  downloadAnchor.href = url;
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadAnchor.download = `BAMA_Cadets_Backup_${cadets.length}_Students_${dateStr}.json`;
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return cadets.length;
};

/**
 * 1-Click Universal Backup Restore / Import
 * Restores cadets, branches, schedules, and fee settings from a JSON file into localStorage and cache
 */
export const importCadetsBackupJSON = (jsonString) => {
  try {
    const data = JSON.parse(jsonString);
    let rawCadets = [];
    if (Array.isArray(data)) {
      rawCadets = data;
    } else if (data && typeof data === 'object') {
      if (Array.isArray(data.cadets)) rawCadets = data.cadets;
      else if (Array.isArray(data.students)) rawCadets = data.students;
      else if (Array.isArray(data.roster)) rawCadets = data.roster;
      else if (Array.isArray(data.results)) rawCadets = data.results;

      // Restore branches if included
      if (Array.isArray(data.branches) && data.branches.length > 0) {
        localStorage.setItem('bama_custom_branches', JSON.stringify(data.branches));
        localStorage.setItem('bama_branches', JSON.stringify(data.branches));
        invalidateBranchesCache();
      }

      // Restore training schedules if included
      if (Array.isArray(data.schedules) && data.schedules.length > 0) {
        localStorage.setItem('bama_training_schedules', JSON.stringify(data.schedules));
        invalidateSchedulesCache();
      }

      // Restore fee settings if included
      if (data.feeSettings && typeof data.feeSettings === 'object') {
        saveGlobalFeeSettings(data.feeSettings);
      }
    }

    if (!Array.isArray(rawCadets) || rawCadets.length === 0) {
      return { success: false, error: 'No student records found in backup file.' };
    }

    // Save and re-normalize
    saveStoredStudents(rawCadets);
    invalidateStudentsCache();

    window.dispatchEvent(new Event('bama_data_updated'));
    window.dispatchEvent(new Event('bama_branches_updated'));
    window.dispatchEvent(new Event('bama_schedules_updated'));
    window.dispatchEvent(new Event('bama_fee_settings_updated'));

    return { success: true, count: rawCadets.length };
  } catch (err) {
    console.error('Failed to import backup JSON:', err);
    return { success: false, error: err.message };
  }
};

/**
 * One-Click Bulk Cloud Sync:
 * Takes all cadets stored in local storage, automatically compresses any local base64 photos to 20KB WebP on Supabase Storage,
 * creates/updates them in the Supabase PostgreSQL backend, and normalizes local cache.
 */
export const syncAllCadetsToCloud = async (onProgress) => {
  const cadets = getStoredStudents();
  if (!Array.isArray(cadets) || cadets.length === 0) {
    return { success: false, message: 'No cadets found in local storage to sync.' };
  }

  // 0. Pre-sync all branches so students are guaranteed to link to their exact branch
  const branchMap = new Map();
  try {
    const res = await fetch('https://bama-club-backend.fly.dev/api/branches/', { cache: 'no-store' });
    let serverBranches = [];
    if (res.ok) {
      const data = await res.json();
      serverBranches = data.results || (Array.isArray(data) ? data : []);
    }
    serverBranches.forEach(b => {
      if (b.name) branchMap.set(b.name.toLowerCase().trim(), b.id);
      if (b.code) branchMap.set(b.code.toLowerCase().trim(), b.id);
    });

    // Check local branches and create any missing ones
    const localBranches = getStoredBranches();
    for (const lb of localBranches) {
      const nameKey = String(lb.name || '').toLowerCase().trim();
      if (nameKey && !branchMap.has(nameKey) && nameKey !== 'cfgvhbjk' && nameKey !== 'zxcvbnm') {
        try {
          const created = await createBranchBackend(lb);
          if (created && created.id) {
            branchMap.set(nameKey, created.id);
          }
        } catch (e) {}
      }
    }

    // Check any custom branch names found directly on cadets
    for (const c of cadets) {
      const cBranch = String(c.branch || c.branch_name || '').trim();
      const cKey = cBranch.toLowerCase();
      if (cBranch && !branchMap.has(cKey) && !cBranch.includes('-') && cKey !== 'cfgvhbjk' && cKey !== 'zxcvbnm') {
        try {
          const created = await createBranchBackend({ name: cBranch, code: `BAMA-${cBranch.slice(0, 3).toUpperCase()}-01` });
          if (created && created.id) {
            branchMap.set(cKey, created.id);
          }
        } catch (e) {}
      }
    }
  } catch (err) {
    console.warn('[Sync] Branch pre-sync notice:', err);
  }

  let syncedCount = 0;
  let errorCount = 0;
  const updatedCadets = [];

  for (let i = 0; i < cadets.length; i++) {
    const c = cadets[i];
    if (onProgress) {
      onProgress({
        current: i + 1,
        total: cadets.length,
        studentName: c.name || c.student_name || 'Cadet',
        percent: Math.round(((i + 1) / cadets.length) * 100)
      });
    }

    try {
      // 1. Optimize photo to 20KB WebP on Supabase Storage if base64
      let photoUrl = c.photo || '';
      if (photoUrl && typeof photoUrl === 'string' && photoUrl.startsWith('data:image')) {
        photoUrl = await compressAndUploadCadetPhoto(photoUrl, c.admissionNo || c.admission_no || c.id || `cadet_${i}`);
      }

      // 2. Resolve exact branch ID
      const cadetBranchName = String(c.branch_name || c.branch || '').toLowerCase().trim();
      const matchedBranchId = branchMap.get(cadetBranchName) || c.branch;

      // 3. Post to live Supabase API
      const payload = {
        ...c,
        branch: matchedBranchId,
        photo: photoUrl
      };

      const serverCadet = await createStudent(payload);
      syncedCount++;
      updatedCadets.push({
        ...c,
        ...(serverCadet || {}),
        photo: photoUrl
      });
    } catch (err) {
      console.warn(`[Sync] Failed to sync cadet ${c.name}:`, err);
      errorCount++;
      updatedCadets.push(c);
    }
  }

  // Update local storage with clean, CDN-backed cadets
  saveStoredStudents(updatedCadets);
  invalidateStudentsCache();
  window.dispatchEvent(new Event('bama_data_updated'));

  return {
    success: true,
    total: cadets.length,
    synced: syncedCount,
    failed: errorCount
  };
};

export default api;



// Student & Parent Portal Authentication & Password Management
export const getStudentPortalAuth = async (phone, selectedStudentId = null) => {
  const cleanPhone = normalizePhoneDigits(phone);
  if (!cleanPhone || cleanPhone.length < 10) return { success: false, message: 'Invalid phone number' };

  const matchesDigits = (candidate) => {
    const d = normalizePhoneDigits(candidate);
    if (!d || d.length < 10) return false;
    return d === cleanPhone || d.endsWith(cleanPhone) || cleanPhone.endsWith(d);
  };

  try {
    const students = await fetchStudents();
    const matches = (students || []).filter(s =>
      matchesDigits(s.phone || s.mobile) || matchesDigits(s.whatsapp)
    );

    if (!matches || matches.length === 0) {
      return { success: false, notFound: true, message: 'No student found registered with this mobile number.' };
    }

    if (matches.length > 1 && !selectedStudentId) {
      return { success: true, multiple: true, students: matches };
    }

    const targetStudent = selectedStudentId 
      ? matches.find(s => s.id === selectedStudentId) || matches[0] 
      : matches[0];

    // Read stored credentials map from backend CMS config or localStorage
    let credsMap = {};
    try {
      const stored = localStorage.getItem('bama_student_credentials');
      if (stored) credsMap = JSON.parse(stored);
    } catch (e) {}

    const cadetCred = credsMap[targetStudent.id] || targetStudent.portal_password || null;
    const hasPassword = !!(cadetCred && cadetCred.password);

    return {
      success: true,
      multiple: false,
      student: targetStudent,
      hasPassword: hasPassword,
      dob: targetStudent.dob || targetStudent.dateOfBirth || null
    };
  } catch (err) {
    return { success: false, message: 'Server error while checking student account.' };
  }
};

export const verifyDOBAndSetPassword = async (studentId, dobInput, newPassword) => {
  try {
    const students = await fetchStudents();
    const st = (students || []).find(s => s.id === studentId);
    if (!st) return { success: false, message: 'Cadet not found.' };

    const cleanInputDOB = String(dobInput || '').trim();
    const stDOB = String(st.dob || st.dateOfBirth || '').trim();

    // Verify DOB matches
    if (stDOB && cleanInputDOB) {
      const d1 = new Date(stDOB).toISOString().split('T')[0];
      const d2 = new Date(cleanInputDOB).toISOString().split('T')[0];
      if (d1 !== d2) {
        return { success: false, message: 'Date of Birth does not match our records.' };
      }
    }

    // Save Password
    let credsMap = {};
    try {
      const stored = localStorage.getItem('bama_student_credentials');
      if (stored) credsMap = JSON.parse(stored);
    } catch (e) {}

    credsMap[studentId] = {
      password: newPassword,
      updated_at: new Date().toISOString()
    };
    localStorage.setItem('bama_student_credentials', JSON.stringify(credsMap));

    // Sync to backend cms-config safely without overwriting other settings
    try {
      await mergeCmsConfigBackend({ student_credentials: credsMap });
    } catch (e) {}

    return { success: true, student: st };
  } catch (err) {
    return { success: false, message: 'Error updating password.' };
  }
};

export const verifyStudentPasswordLogin = async (studentId, passwordInput) => {
  try {
    let credsMap = {};
    try {
      const stored = localStorage.getItem('bama_student_credentials');
      if (stored) credsMap = JSON.parse(stored);
    } catch (e) {}

    const cred = credsMap[studentId];
    if (!cred || !cred.password) {
      return { success: false, needsSetup: true, message: 'Password not set yet. Please enter Date of Birth to set password.' };
    }

    if (String(cred.password).trim() !== String(passwordInput).trim()) {
      return { success: false, message: 'Incorrect Password. Please try again or use Date of Birth.' };
    }

    const students = await fetchStudents();
    const st = (students || []).find(s => s.id === studentId);
    return { success: true, student: st };
  } catch (err) {
    return { success: false, message: 'Login error.' };
  }
};


export const verifyStudentDOBLogin = async (studentId, dobInput) => {
  try {
    const students = await fetchStudents();
    const st = (students || []).find(s =>
      String(s.id) === String(studentId) ||
      String(s.admission_no || s.admissionNo) === String(studentId)
    );
    if (!st) return { success: false, message: 'Cadet record not found.' };

    const cleanInput = String(dobInput || '').trim();
    if (!cleanInput) {
      return { success: false, message: 'Please select or enter Date of Birth.' };
    }

    const d2 = normalizeDobToISO(cleanInput);
    if (!d2) {
      return {
        success: false,
        message: 'Invalid Date of Birth. Please enter a real birth date (year 1940 or later, not in the future).'
      };
    }

    const stDOB = String(st.dob || st.dateOfBirth || st.birth_date || '').trim();
    const d1 = normalizeDobToISO(stDOB);

    if (d1 && d1 !== d2) {
      return {
        success: false,
        message: 'Date of Birth does not match official cadet record. Please check your entry or contact your Dojo Sensei to update it.'
      };
    }

    let finalStudent = st;
    if (!d1) {
      const computedAge = calculateAgeFromDOB(d2);
      try {
        const updated = await updateStudent(st.id, {
          admission_no: st.admission_no || st.admissionNo,
          branch: st.branch || st.branch_id || st.branch_name,
          branch_id: st.branch_id || (typeof st.branch === 'object' ? st.branch?.id : st.branch),
          branch_name: st.branch_name || st.branchName,
          shift: st.shift,
          dob: d2,
          ...(computedAge !== null ? { age: computedAge } : {})
        });
        finalStudent = {
          ...st,
          ...(updated && typeof updated === 'object' ? updated : {}),
          dob: d2,
          ...(computedAge !== null ? { age: computedAge } : {})
        };
      } catch (e) {
        finalStudent = {
          ...st,
          dob: d2,
          ...(computedAge !== null ? { age: computedAge } : {})
        };
      }
    }

    return { success: true, student: finalStudent };
  } catch (err) {
    return { success: false, message: 'Verification error. Please try again.' };
  }
};

export const fetchStudentPortalDetails = async (student) => {
  if (!student) return null;
  const targetId = String(student.id || '').trim();
  const targetAdm = String(student.admission_no || student.admissionNo || '').trim().toLowerCase();
  const norm = (v) => String(v || '').trim().toLowerCase();

  const matchesCadet = (item, nestedKey = 'student_detail') => {
    if (!item) return false;
    const itemId = String(item[nestedKey]?.id || item.student || '').trim();
    const itemAdm = norm(item[nestedKey]?.admission_no || item[nestedKey]?.admissionNo || item.admission_no || item.admissionNo);
    const itemName = norm(item[nestedKey]?.name || item.student_name || item.name);
    const targetName = norm(student.name || student.student_name);

    if (targetId && itemId && itemId === targetId) return true;
    if (targetAdm && itemAdm && itemAdm === targetAdm) return true;
    if (targetName && itemName && targetName === itemName) return true;
    return false;
  };

  const [studentsRes, feeSettingsRes, regRes, gradingsRes, attRes] = await Promise.allSettled([
    fetchStudents(),
    fetchFeeSettings(),
    fetchAllGradingRegistrations(),
    fetchAllBeltGradings(),
    (targetId || targetAdm) ? api.get(`/attendance/?student=${encodeURIComponent(targetId || targetAdm)}&page_size=1000`) : Promise.resolve({ data: [] }),
  ]);

  let latestStudent = student;
  if (studentsRes.status === 'fulfilled' && Array.isArray(studentsRes.value)) {
    const found = studentsRes.value.find((s) =>
      (targetId && String(s.id) === targetId) ||
      (targetAdm && norm(s.admission_no || s.admissionNo) === targetAdm)
    );
    if (found) latestStudent = found;
  }

  const feeSettings = feeSettingsRes.status === 'fulfilled' && feeSettingsRes.value?.settings
    ? feeSettingsRes.value.settings
    : getGlobalFeeSettings();

  const rawRegs = regRes.status === 'fulfilled'
    ? (Array.isArray(regRes.value) ? regRes.value : (regRes.value?.data?.results || regRes.value?.data || []))
    : [];
  const gradingRegistrations = Array.isArray(rawRegs) ? rawRegs.filter((r) => matchesCadet(r)) : [];

  const rawGradings = gradingsRes.status === 'fulfilled'
    ? (Array.isArray(gradingsRes.value) ? gradingsRes.value : (gradingsRes.value?.data?.results || gradingsRes.value?.data || []))
    : [];
  const beltGradings = Array.isArray(rawGradings) ? rawGradings.filter((g) => matchesCadet(g)) : [];

  const rawAtt = attRes.status === 'fulfilled'
    ? (attRes.value?.data?.results || attRes.value?.data || [])
    : [];
  let attendanceRecords = Array.isArray(rawAtt) ? rawAtt.filter((a) => matchesCadet(a)) : [];

  // Resilient fallback: If server attendance is empty, check localStorage cached attendance records
  if (attendanceRecords.length === 0 && typeof window !== 'undefined' && window.localStorage) {
    try {
      const localRecords = [];
      const keys = Object.keys(localStorage);
      for (const k of keys) {
        if (k.startsWith('bama_attendance_') && !k.includes('summary')) {
          const raw = localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              const dateMatch = k.match(/\d{4}-\d{2}-\d{2}/);
              const dateVal = dateMatch ? dateMatch[0] : '';
              for (const [stKey, stat] of Object.entries(parsed)) {
                if (
                  (targetId && String(stKey).toLowerCase() === targetId.toLowerCase()) ||
                  (targetAdm && norm(stKey) === targetAdm) ||
                  (norm(student.name || student.student_name) && norm(stKey) === norm(student.name || student.student_name))
                ) {
                  localRecords.push({
                    id: `local-${k}-${stKey}`,
                    date: dateVal,
                    status: stat,
                    remarks: 'Recorded at Dojo'
                  });
                }
              }
            }
          }
        }
      }
      if (localRecords.length > 0) {
        localRecords.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        attendanceRecords = localRecords;
      }
    } catch (e) {}
  }

  return {
    student: latestStudent,
    feeSettings,
    gradingRegistrations,
    beltGradings,
    attendanceRecords,
  };
};

// Web Admission Inquiries Backend Sync via Fly.io cms-config
export const saveAdmissionInquiryBackend = async (inquiry) => {
  try {
    let cleanInquiry = { ...inquiry };
    // If photo is a large data URL, compress and upload to Supabase storage first
    if (cleanInquiry.photo && cleanInquiry.photo.startsWith('data:image')) {
      try {
        const cdnUrl = await compressAndUploadCadetPhoto(cleanInquiry.photo, cleanInquiry.id || 'inquiry');
        if (cdnUrl) cleanInquiry.photo = cdnUrl;
      } catch (e) {}
    }

    let currentInquiries = [];
    let existingConfig = {};
    try {
      const res = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      });
      if (res.ok) {
        const json = await res.json();
        existingConfig = (json && typeof json === 'object' && json.data) ? json.data : (json || {});
        if (Array.isArray(existingConfig.admission_inquiries)) {
          currentInquiries = existingConfig.admission_inquiries;
        }
      }
    } catch (e) {}

    // SIBLING-SAFE DEDUPLICATION:
    // Siblings share the same guardian phone number! NEVER delete by phone alone.
    // Only replace if same inquiry ID, or exact same student name + phone.
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const inqNameNorm = norm(cleanInquiry.name);
    const inqPhoneNorm = norm(cleanInquiry.phone);

    const filtered = currentInquiries.filter(i => {
      if (i.id && i.id === cleanInquiry.id) return false;
      const existNameNorm = norm(i.name);
      const existPhoneNorm = norm(i.phone);
      if (existNameNorm && existPhoneNorm && existNameNorm === inqNameNorm && existPhoneNorm === inqPhoneNorm) {
        return false;
      }
      return true;
    });

    const updated = [cleanInquiry, ...filtered];

    await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        ...existingConfig,
        admission_inquiries: updated
      })
    });

    return updated;
  } catch (err) {
    console.warn('Backend admission inquiry sync deferred:', err);
    return null;
  }
};

export const saveAdmissionInquiriesListBackend = async (inquiriesList) => {
  if (!Array.isArray(inquiriesList)) return false;
  return mergeCmsConfigBackend({ admission_inquiries: inquiriesList });
};

export const fetchAdmissionInquiriesBackend = async () => {
  try {
    const res = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    if (res.ok) {
      const json = await res.json();
      const configData = json?.data || json || {};
      if (Array.isArray(configData.admission_inquiries)) {
        return configData.admission_inquiries;
      }
    }
  } catch (e) {}
  return [];
};

// Belt Exam Fee Master Synchronization via Fly.io PostgreSQL cms-config
export const fetchBeltExamFeesBackend = async () => {
  try {
    const res = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    if (res.ok) {
      const json = await res.json();
      const configData = json?.data || json || {};
      if (configData.belt_exam_fees && typeof configData.belt_exam_fees === 'object') {
        return configData.belt_exam_fees;
      }
    }
  } catch (e) {
    console.warn('Failed to fetch belt exam fees from backend:', e);
  }
  return null;
};

export const mergeCmsConfigBackend = async (patchObj) => {
  if (!patchObj || typeof patchObj !== 'object') return false;
  try {
    const getRes = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    const raw = getRes.ok ? await getRes.json() : {};
    const existing = (raw && raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data))
      ? raw.data
      : (raw && typeof raw === 'object' ? raw : {});
    const { status: _ignoredStatus, ...cleanExisting } = existing;
    const merged = { ...cleanExisting, ...patchObj };

    const postRes = await fetch('https://bama-club-backend.fly.dev/api/cms-config/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(merged)
    });
    return postRes.ok;
  } catch (e) {
    console.error('Failed to merge cms-config on backend:', e);
    return false;
  }
};

export const saveBeltExamFeesBackend = async (feesMap) => {
  if (!feesMap || typeof feesMap !== 'object') return false;
  return mergeCmsConfigBackend({ belt_exam_fees: feesMap });
};

export const fetchExamScheduleSettingsBackend = async () => {
  try {
    const res = await fetch(`https://bama-club-backend.fly.dev/api/cms-config/?_t=${Date.now()}`, {
      headers: { 'Accept': 'application/json' },
      cache: 'no-store'
    });
    if (res.ok) {
      const json = await res.json();
      const configData = json?.data || json || {};
      if (configData.exam_schedule_settings && typeof configData.exam_schedule_settings === 'object') {
        return configData.exam_schedule_settings;
      }
    }
  } catch (e) {
    console.warn('Failed to fetch exam schedule settings from backend:', e);
  }
  return null;
};

export const saveExamScheduleSettingsBackend = async (scheduleSettings) => {
  if (!scheduleSettings || typeof scheduleSettings !== 'object') return false;
  return mergeCmsConfigBackend({ exam_schedule_settings: scheduleSettings });
};

