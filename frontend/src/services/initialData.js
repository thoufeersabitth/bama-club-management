export const ACADEMY_INFO = {
  name: "Brave Academy of Martial Arts (B.A.M.A.)",
  tagline: "Discipline • Respect • Strength • Excellence",
  regNo: "MPM/CA/15/2023",
  policePermitNo: "2/2021/PT/SDOK/21",
  logoUrl: "/logo bama_240616_200739.jpg.jpeg",
  headOffice: {
    address: "Andiyoorkunnu Road, Pulikkal, Malappuram, Kerala - 673637, India",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "braveacademypkl@gmail.com",
    instagram: "https://www.instagram.com/invites/contact/?i=pued5vosli46&utm_content=1u8fwts",
    facebook: "https://www.facebook.com/abdul.nafih.1656",
    mapUrl: "https://maps.google.com/?q=Pulikkal+Malappuram+Kerala"
  },
  affiliations: [
    { name: "Japan Karate Association (JKA India)", code: "JKA-IND" },
    { name: "Kick Boxing Association of Kerala", code: "KBAK" },
    { name: "Kerala Karate Association (KKA)", code: "KKA" }
  ]
};

export const ACADEMY_PROGRAMS = [
  { id: 'prog-karate', name: 'Karate (Shotokan)', icon: '🥋', hasBelts: true, defaultBelt: 'White Belt' },
  { id: 'prog-boxing', name: 'Boxing', icon: '🥊', hasBelts: false, defaultBelt: 'No Belt' },
  { id: 'prog-kickboxing', name: 'Kick Boxing', icon: '💥', hasBelts: false, defaultBelt: 'No Belt' },
  { id: 'prog-fitness', name: 'Fitness Training', icon: '🏋️‍♂️', hasBelts: false, defaultBelt: 'No Belt' },
  { id: 'prog-self-defence', name: 'Self Defense', icon: '🛡️', hasBelts: false, defaultBelt: 'No Belt' },
  { id: 'prog-ladies', name: 'Ladies Special Batch', icon: '🧕', hasBelts: false, defaultBelt: 'No Belt' },
  { id: 'prog-personal-training', name: 'Personal Training (1-on-1)', icon: '👑', hasBelts: false, defaultBelt: 'No Belt' }
];

export const PROGRAM_OPTIONS = [
  'Karate (Shotokan)',
  'Boxing',
  'Kick Boxing',
  'Fitness Training',
  'Self Defense',
  'Ladies Special Batch',
  'Personal Training (1-on-1)'
];

export const SHIFT_OPTIONS = [
  "Evening Batch (5:00 PM - 7:00 PM)",
  "Morning Batch (6:00 AM - 7:30 AM)",
  "Night / Late Evening Batch (7:00 PM - 8:30 PM)",
  "Weekend Special Batch (Sat & Sun: 7:00 AM - 9:00 AM)",
  "Ladies Special Batch (4:00 PM - 5:30 PM)",
  "Kids Special Batch (4:00 PM - 5:00 PM)",
  "Boxing Morning Batch (6:00 AM - 7:30 AM)",
  "Kick Boxing Sparring Batch (7:00 PM - 8:30 PM)",
  "Personal Training (Flexible 1-on-1 Slots)",
  "Custom Shift / Flexible"
];

// Helper to resolve standard canonical branch key from any string or branch object
export const getBranchKeyFromStr = (str) => {
  if (!str) return '';
  const s = String(str).toLowerCase().trim();
  if (s === 'all') return 'all';
  if (s.includes('kick')) return 'kickboxing';
  if (s.includes('ledies') || s.includes('ladies') || s.includes('fittnaes') || s.includes('dojo-13') || s.includes('18c3b2f2')) return 'ladiesfitness';
  if (s.includes('chanda') || s.includes('gmup')) return 'chanda';
  if (s.includes('ansar')) return 'ansar';
  if (s.includes('kanjiraparaba') || s.includes('gmlp')) return 'kanjiraparaba';
  if (s.includes('pengad') || s.includes('btmamup') || s.includes('btamup')) return 'pengad';
  if (s.includes('ganapath')) return 'ganapath';
  if (s.includes('feroke') && !s.includes('ganapath')) return 'feroke';
  if (s.includes('airport')) return 'airport';
  if (s.includes('koonolmadu') || s.includes('koonol') || s.includes('dojo-12') || s.includes('4d38ae92')) return 'koonolmadu';
  if (s.includes('neerad') || (s.includes('amlp') && !s.includes('koonol'))) return 'neerad';
  if (s.includes('chungam') || s.includes('cgm')) return 'chungam';
  if (s.includes('morayur')) return 'morayur';
  if (s.includes('mongam')) return 'mongam';
  if (s.includes('pulikkal') || s.includes('head office') || s.includes('plk')) return 'pulikkal';
  return s.replace(/[^a-z0-9]/g, '');
};

// Check if a shift/batch strictly belongs to or is compatible with a branch
export const isShiftCompatibleWithBranch = (shiftStr, branchFilter) => {
  if (!shiftStr || shiftStr === 'All' || shiftStr === 'ALL') return false;
  if (!branchFilter || branchFilter === 'All' || branchFilter === 'ALL') return true;

  const targetBranchKey = getBranchKeyFromStr(branchFilter);
  if (!targetBranchKey || targetBranchKey === 'all') return true;

  const shiftBranchKey = getBranchKeyFromStr(shiftStr);
  // If the shift string explicitly mentions another known branch:
  if (shiftBranchKey) {
    return shiftBranchKey === targetBranchKey;
  }
  // Generic timing (e.g. "Morning Batch (6:00 AM - 7:30 AM)") is allowed
  return true;
};

// Robust Branch Matcher (Matches student by direct ID, code, name or canonical key)
export const isStudentInBranch = (student, branchFilter, branchesList = []) => {
  if (!branchFilter || branchFilter === 'All' || branchFilter === 'ALL') return true;
  if (!student) return false;

  const bFilterLow = String(branchFilter).toLowerCase().trim();

  // Find target branch object from branchesList
  const targetBranchObj = (branchesList || []).find(b => 
    String(b.id || '').toLowerCase().trim() === bFilterLow ||
    String(b.code || '').toLowerCase().trim() === bFilterLow ||
    String(b.name || '').toLowerCase().trim() === bFilterLow
  );

  const targetId = targetBranchObj ? String(targetBranchObj.id || '').toLowerCase().trim() : '';
  const targetCode = targetBranchObj ? String(targetBranchObj.code || '').toLowerCase().trim() : '';
  const targetName = targetBranchObj ? String(targetBranchObj.name || '').toLowerCase().trim() : bFilterLow;

  const sId = String(student.branch_id || (typeof student.branch === 'object' ? student.branch?.id : '') || student.branch_detail?.id || '').toLowerCase().trim();
  const sCode = String(student.branch_code || student.branch_detail?.code || '').toLowerCase().trim();
  const sName = String(student.branch_name || student.branchName || (typeof student.branch === 'object' ? student.branch?.name : student.branch) || student.branch_detail?.name || '').toLowerCase().trim();

  // 1. Direct ID match
  if (targetId && sId && targetId === sId) return true;

  // 2. Direct Code match
  if (targetCode && sCode && targetCode === sCode) return true;

  // 3. Exact Name match
  if (targetName && sName && (targetName === sName || targetName.includes(sName) || sName.includes(targetName))) {
    if (targetName.includes('koonol') && !sName.includes('koonol')) return false;
    if (targetName.includes('neerad') && !sName.includes('neerad')) return false;
    if (targetName.includes('pulikkal') && !sName.includes('pulikkal')) return false;
    if (targetName.includes('chungam') && !sName.includes('chungam')) return false;
    if (targetName.includes('feroke') && !sName.includes('feroke')) return false;
    return true;
  }

  // 4. Canonical key match
  const tKey = getBranchKeyFromStr(targetName || branchFilter);
  const sKey = getBranchKeyFromStr(sName || sId || sCode);
  if (tKey && sKey && tKey === sKey) return true;

  return false;
};

// Precise Shift / Batch Matcher (Strictly matches exact batch schedule and days, preventing generic mixing)
export const matchesShift = (studentShift, targetShift) => {
  if (!targetShift || targetShift === 'All' || targetShift === 'ALL') return true;

  const s = String(typeof studentShift === 'object' ? (studentShift?.shift || '') : studentShift || '').trim().toLowerCase();
  const t = String(typeof targetShift === 'object' ? (targetShift?.shift || '') : targetShift || '').trim().toLowerCase();

  if (!s) return false;

  // 1. Direct exact match
  if (s === t) return true;

  // 2. Girls Batch Strict Isolation: Girls batch only matches girls batch, never general batches!
  const sIsGirls = s.includes('girl');
  const tIsGirls = t.includes('girl');
  if (sIsGirls !== tIsGirls) return false;

  // 3. Extract Days (supporting 'set' as 'sat')
  const extractDays = (str) => {
    const low = str.toLowerCase();
    const days = [];
    if (low.includes('mon')) days.push('mon');
    if (low.includes('tue')) days.push('tue');
    if (low.includes('wed')) days.push('wed');
    if (low.includes('thu')) days.push('thu');
    if (low.includes('fri')) days.push('fri');
    if (low.includes('sat') || low.includes('set')) days.push('sat');
    if (low.includes('sun')) days.push('sun');
    return days;
  };

  const tDays = extractDays(t);
  const sDays = extractDays(s);

  // 4. Extract Time range (e.g. 6:00 PM - 7:00 PM)
  const extractTime = (str) => {
    const match = str.match(/\d{1,2}:\d{2}\s*(?:AM|PM)\s*[-–—]\s*\d{1,2}:\d{2}\s*(?:AM|PM)/i);
    return match ? match[0].replace(/\s+/g, ' ').toLowerCase() : '';
  };

  const tTime = extractTime(t);
  const sTime = extractTime(s);

  // If both have time ranges and they don't match -> false
  if (tTime && sTime && tTime !== sTime) return false;

  // If both have days specified, they MUST share at least one day
  if (tDays.length > 0 && sDays.length > 0) {
    const shareDay = tDays.some(d => sDays.includes(d));
    if (!shareDay) return false;
    // If times are also present, they must match (checked above)
    if (tTime && sTime) return tTime === sTime;
    return true;
  }

  // Regular Dojo Timings tolerance for branch training batches:
  if (s.includes('regular') || t.includes('regular')) {
    const sClean = s.replace(/\([^)]*\)/g, '').replace(/regular.*$/i, '').trim();
    const tClean = t.replace(/\([^)]*\)/g, '').replace(/regular.*$/i, '').trim();
    if (!sClean || !tClean || sClean === tClean || sClean.includes(tClean) || tClean.includes(sClean)) {
      return true;
    }
  }

  // If one has days specified and the other doesn't, they are NOT the same batch
  if (tDays.length > 0 && sDays.length === 0) return false;
  if (sDays.length > 0 && tDays.length === 0) return false;

  // If neither has days, but both have times
  if (tTime && sTime && tTime === sTime) {
    const sName = s.replace(sTime, '').replace(/[^a-z]/g, '');
    const tName = t.replace(tTime, '').replace(/[^a-z]/g, '');
    if (sName === tName || sName.includes(tName) || tName.includes(sName)) return true;
    return false;
  }

  return s.includes(t) || t.includes(s);
};

// Helper to resolve active training shift schedules dynamically from Branch timings & custom schedules
export const getDynamicShiftOptions = (branchFilter = null, programFilter = null, branchesOverride = null) => {
  let customShifts = [];
  try {
    const stored = localStorage.getItem('bama_training_schedules');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) {
        customShifts = parsed;
      }
    }
  } catch (e) {}

  const findBranchObj = (bVal) => {
    if (!bVal) return null;
    if (Array.isArray(branchesOverride) && branchesOverride.length > 0) {
      const found = branchesOverride.find(b => b.id === bVal || b.name === bVal || b.code === bVal);
      if (found) return found;
    }
    try {
      const stored = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
      const branches = stored ? JSON.parse(stored) : INITIAL_BRANCHES;
      if (Array.isArray(branches)) {
        const found = branches.find(b => b.id === bVal || b.name === bVal || b.code === bVal);
        if (found) return found;
      }
    } catch (e) {}
    return null;
  };

  const resolveBranchName = (bVal) => {
    const found = findBranchObj(bVal);
    if (found && found.name) return found.name;
    return String(bVal || '');
  };

  if (branchFilter && branchFilter !== 'All' && branchFilter !== 'ALL') {
    const targetBranch = findBranchObj(branchFilter);
    const targetName = resolveBranchName(branchFilter).toLowerCase().trim();
    const targetId = targetBranch?.id || '';
    const targetKey = getBranchKeyFromStr(branchFilter);

    const shiftResults = [];

    // 1. Primary Source: The branch's own configured timings from when it was created!
    if (targetBranch?.timings && String(targetBranch.timings).trim() !== '') {
      const rawTimings = String(targetBranch.timings).trim();
      const slots = rawTimings.includes('|') ? rawTimings.split('|').map(x => x.trim()) : [rawTimings];
      slots.forEach(slot => {
        if (slot) {
          const cleanSlot = slot.replace(/^[-–—\s]+/, '').trim();
          shiftResults.push(`${targetBranch.name} (${cleanSlot})`);
        }
      });
    }

    // 2. Custom schedules explicitly created for this branch in Training Schedules tab
    const branchShifts = customShifts.filter(s => {
      const sBranchVal = s.branch || s.branchName || s.branch_name || s.branch_id;
      const sName = resolveBranchName(sBranchVal).toLowerCase().trim();
      const sId = String(s.branch_id || s.branch || '');
      const sKey = getBranchKeyFromStr(sBranchVal || sName);

      if (targetId && sId === targetId) return true;
      if (targetKey && sKey && targetKey === sKey) return true;
      if (targetName && sName && (targetName === sName || targetName.includes(sName))) return true;
      return false;
    });

    if (branchShifts.length > 0) {
      let filtered = branchShifts;
      if (programFilter && programFilter !== 'All' && programFilter !== 'ALL') {
        const pLow = programFilter.toLowerCase().trim();
        const pMatched = branchShifts.filter(s => {
          const sP = String(s.program || s.course || s.discipline || '').toLowerCase().trim();
          const sN = String(s.name || '').toLowerCase().trim();
          return sP.includes(pLow) || pLow.includes(sP) || sN.includes(pLow);
        });
        if (pMatched.length > 0) filtered = pMatched;
      }

      filtered.forEach(s => {
        if (s.name && s.time && !s.name.includes(s.time)) {
          shiftResults.push(`${s.name} (${s.time})`);
        } else {
          shiftResults.push(s.name || s.time);
        }
      });
    }

    // 3. Return ONLY shifts strictly compatible with this branch!
    const cleanUnique = Array.from(new Set(shiftResults)).filter(sh => isShiftCompatibleWithBranch(sh, branchFilter));
    return cleanUnique;
  }

  // Global All Branches view: collect all shifts from custom schedules AND branch timings
  const allShifts = [];

  // 1. From custom training schedules
  if (customShifts.length > 0) {
    let list = customShifts;
    if (programFilter && programFilter !== 'All' && programFilter !== 'ALL') {
      const pLow = programFilter.toLowerCase().trim();
      const progMatched = list.filter(s => {
        const sP = String(s.program || s.course || s.discipline || '').toLowerCase().trim();
        const sN = String(s.name || '').toLowerCase().trim();
        return sP.includes(pLow) || pLow.includes(sP) || sN.includes(pLow);
      });
      if (progMatched.length > 0) list = progMatched;
    }

    list.forEach(s => {
      if (s.name && s.time && !s.name.includes(s.time)) {
        allShifts.push(`${s.name} (${s.time})`);
      } else {
        allShifts.push(s.name || s.time);
      }
    });
  }

  // 2. From all active branches' configured timings
  let branchesToScan = Array.isArray(branchesOverride) && branchesOverride.length > 0 ? branchesOverride : null;
  if (!branchesToScan) {
    try {
      const stored = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
      branchesToScan = stored ? JSON.parse(stored) : INITIAL_BRANCHES;
    } catch (e) {
      branchesToScan = INITIAL_BRANCHES;
    }
  }

  if (Array.isArray(branchesToScan)) {
    branchesToScan.forEach(b => {
      if (b.timings && String(b.timings).trim() !== '') {
        const rawTimings = String(b.timings).trim();
        const slots = rawTimings.includes('|') ? rawTimings.split('|').map(x => x.trim()) : [rawTimings];
        slots.forEach(slot => {
          if (slot) {
            const cleanSlot = slot.replace(/^[-–—\s]+/, '').trim();
            allShifts.push(`${b.name} (${cleanSlot})`);
          }
        });
      }
    });
  }

  if (allShifts.length > 0) {
    return Array.from(new Set(allShifts));
  }

  return [];
};

export const BELT_LEVELS = [
  { level: 1, name: "White Belt", kyu: "10th Kyu", color: "#FFFFFF", textColor: "#000000", order: 1, description: "Beginner level focusing on basic stances, discipline, block techniques, and fundamental kicks.", durationMonths: 3 },
  { level: 2, name: "Yellow Belt", kyu: "9th Kyu", color: "#FACC15", textColor: "#000000", order: 2, description: "Developing basic strikes, counter-punches, and Heian Shodan kata fundamentals.", durationMonths: 3 },
  { level: 3, name: "Orange Belt", kyu: "8th Kyu", color: "#FB923C", textColor: "#FFFFFF", order: 3, description: "Advanced basic techniques, footwork, speed combinations, and Heian Nidan kata.", durationMonths: 4 },
  { level: 4, name: "Green Belt", kyu: "7th Kyu", color: "#4ADE80", textColor: "#FFFFFF", order: 4, description: "Intermediate belt emphasizing precision sparring (Kumite), agility, and Heian Sandan.", durationMonths: 4 },
  { level: 5, name: "Blue Belt", kyu: "6th Kyu", color: "#60A5FA", textColor: "#FFFFFF", order: 5, description: "Fluidity in motion, powerful strikes, open-hand blocks, and Heian Yondan kata mastery.", durationMonths: 6 },
  { level: 6, name: "Purple Belt", kyu: "5th Kyu", color: "#C084FC", textColor: "#FFFFFF", order: 6, description: "Advanced mental focus, combination fighting tactics, and Heian Godan kata mastery.", durationMonths: 6 },
  { level: 7, name: "Brown 4", kyu: "4th Kyu", color: "#A16207", textColor: "#FFFFFF", order: 7, description: "Advanced kyu level focusing on Tekki Shodan and foundational brown belt kata.", durationMonths: 6 },
  { level: 8, name: "Brown 3", kyu: "3rd Kyu", color: "#854D0E", textColor: "#FFFFFF", order: 8, description: "Intermediate brown belt refining Bassai Dai, endurance, and advanced Kumite.", durationMonths: 6 },
  { level: 9, name: "Brown 2", kyu: "2nd Kyu", color: "#713F12", textColor: "#FFFFFF", order: 9, description: "Pre-black belt senior rank mastering Jion and competitive sparring tactics.", durationMonths: 6 },
  { level: 10, name: "Brown 1", kyu: "1st Kyu", color: "#542E0C", textColor: "#FFFFFF", order: 10, description: "Senior 1st Kyu rank preparing for Dan examination, leadership, and teaching assistance.", durationMonths: 6 },
  { level: 11, name: "Black Belt", kyu: "1st Dan", color: "#111827", textColor: "#F59E0B", order: 11, description: "Mastery level representing technical excellence, discipline, teaching ability, and honor.", durationMonths: 24 }
];

export const INITIAL_BRANCHES = [
  {
    id: "c6602171-1875-4e80-ae06-ccdaf8dd3d2e",
    name: "Pulikkal Branch (Head Office)",
    code: "PLK-01",
    billing_mode: "MONTHLY_ONLY",
    monthly_fee: 600,
    monthlyFee: 600,
    admission_fee: 1000,
    admissionFee: 1000,
    address: "Andiyoorkunnu Road, Pulikkal, Malappuram, Kerala - 673637",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "braveacademypkl@gmail.com",
    branch_head: "Sensei Abdul nafih.p (2th Dan)",
    head: "Sensei Abdul nafih.p (2th Dan)",
    timings: "Mon, Thu: 6:00 PM - 7:00 PM | Wed, Sat: 6:00 PM - 7:00 PM | Mon, Wed, Fri: 6:00 AM - 7:30 AM | PULIKKAL KARATE GIRLS BATCH (6:00 PM - 7:00 PM)",
    facilities: ["🥋 Tatami Safety Mats", "🥊 Punching Heavy Bags", "❄️ AC Dojo Hall", "🏆 Tournament Sparring Ring"],
    status: "Active",
    isHeadOffice: true,
    mapUrl: "https://maps.google.com/?q=Pulikkal+Malappuram"
  },
  {
    id: "f1e4df64-aee9-4fdd-9958-b0555e8b08fe",
    name: "GMUP SCHOOL CHANDA",
    code: "BAMA-GMUP-01",
    billing_mode: "TERM_ONLY",
    admission_fee: 200,
    admissionFee: 200,
    monthly_fee: 200,
    monthlyFee: 200,
    school_batch_fee: 200,
    schoolBatchFee: 200,
    address: "Chanda, Malappuram, Kerala",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih",
    head: "Sensei Abdul Nafih",
    timings: "Fri: 4:00 PM - 5:00 PM",
    facilities: ["🥋 Tatami Safety Mats", "🥊 Punching Heavy Bags"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Chanda+Malappuram"
  },
  {
    id: "0bde2093-e5a9-4194-9d51-b3df923f0f90",
    name: "ANSARAR SCHOOL",
    code: "BAMA-ANS-01",
    billing_mode: "TERM_ONLY",
    address: "Kodikuthiparamba, Pulikkal PO, Malappuram - 673637",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih",
    head: "Sensei Abdul Nafih",
    timings: "Wed: 3:30 PM - 4:30 PM",
    facilities: ["🥋 Tatami Safety Mats", "🥊 Punching Heavy Bags"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Pulikkal+Malappuram"
  },
  {
    id: "3bf0add8-00bb-4de3-afa7-0ae857a81daa",
    name: "KICK BOXING PULIKKAL",
    code: "BAMA-KBP-01",
    billing_mode: "MONTHLY_ONLY",
    monthly_fee: 1000,
    monthlyFee: 1000,
    admission_fee: 1500,
    admissionFee: 1500,
    address: "Pulikkal Offset Press, Malappuram",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih",
    head: "Sensei Abdul Nafih",
    timings: "Wed, Sat: 7:00 PM - 8:30 PM",
    facilities: ["🥊 Pro Boxing Ring & Heavy Bags", "🥋 Impact Mats", "⚡ Speed Balls"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Pulikkal+Malappuram"
  },
  {
    id: "182c10b2-dafd-4300-bc25-e1748675cbda",
    name: "GMLP SCHOOL KANJIRAPARABA KDY",
    code: "BAMA-GMLP-01",
    billing_mode: "TERM_ONLY",
    admission_fee: 200,
    admissionFee: 200,
    monthly_fee: 500,
    monthlyFee: 500,
    school_batch_fee: 500,
    schoolBatchFee: 500,
    address: "Kanjiraparaba, Kondotty, Malappuram",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih",
    head: "Sensei Abdul Nafih",
    timings: "Fri: 10:00 AM - 11:30 AM | Wed: 4:30 PM - 5:30 PM",
    facilities: ["🥋 Tatami Safety Mats", "🥊 Punching Heavy Bags"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Kondotty+Malappuram"
  },
  {
    id: "f7003ca2-3144-466e-8b28-d20701f63db4",
    name: "BTAMUP SCHOOL PENGAD",
    code: "BAMA-BTA-01",
    billing_mode: "TERM_ONLY",
    address: "Pengad, Malappuram, Kerala",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih",
    head: "Sensei Abdul Nafih",
    timings: "Tue: 4:15 PM - 5:15 PM",
    facilities: ["🥋 Pro Karate Mats", "🥊 Heavy Bags"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Pengad+Malappuram"
  },
  {
    id: "9aed244a-4818-454a-9002-cee4a48e8c5b",
    name: "GANAPATH V H S S FEROKE",
    code: "BAMA-GAN-01",
    billing_mode: "TERM_ONLY",
    admission_fee: 150,
    admissionFee: 150,
    monthly_fee: 200,
    monthlyFee: 200,
    school_batch_fee: 200,
    schoolBatchFee: 200,
    address: "Feroke, Kozhikode, Kerala",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih",
    head: "Sensei Abdul Nafih",
    timings: "Tue: 4:00 PM - 5:00 PM | Wed: 4:15 PM - 5:15 PM",
    facilities: ["🥋 Tatami Safety Mats", "🥊 Punching Heavy Bags"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Feroke+Kozhikode"
  },
  {
    id: "6eccd83a-471e-49cf-b6f6-40d0ea7d5e32",
    name: "AIRPORT KARATE",
    code: "BAMA-AIR-01",
    billing_mode: "MONTHLY_ONLY",
    address: "Airport Road, Kondotty, Malappuram",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih",
    head: "Sensei Abdul Nafih",
    timings: "Wed: 4:00 PM - 5:00 PM",
    facilities: ["🥋 Pro Karate Mats", "🥊 Focus Mitts & Shields"],
    status: "Active",
    isHeadOffice: false,
    monthly_fee: 250,
    monthlyFee: 250,
    admission_fee: 600,
    admissionFee: 600,
    mapUrl: "https://maps.google.com/?q=Airport+Malappuram"
  },
  {
    id: "4d38ae92-3eff-4eeb-b244-9b19dd0de186",
    name: "AMLP SCHOOL KOONOLMADU",
    code: "BAMA-DOJO-12",
    billing_mode: "TERM_ONLY",
    admission_fee: 150,
    admissionFee: 150,
    monthly_fee: 600,
    monthlyFee: 600,
    school_batch_fee: 600,
    schoolBatchFee: 600,
    address: "Koonolmadu Pallikal, Malappuram, Kerala",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih.p",
    head: "Sensei Abdul Nafih.p",
    timings: "Sat: 3:30 PM - 4:30 PM",
    facilities: ["🥋 Tatami Safety Mats", "🥊 Punching Heavy Bags"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Pallikal+Malappuram"
  },
  {
    id: "af13fe03-4a60-4c2e-991f-d22d6489317b",
    name: "AMLP SCHOOL NEERAD",
    code: "BAMA-AMLP-01",
    billing_mode: "TERM_ONLY",
    admission_fee: 200,
    admissionFee: 200,
    monthly_fee: 500,
    monthlyFee: 500,
    school_batch_fee: 500,
    schoolBatchFee: 500,
    address: "Neerad, Kondotty, Malappuram",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Abdul Nafih",
    head: "Sensei Abdul Nafih",
    timings: "Fri: 9:00 AM - 10:00 AM",
    facilities: ["🥋 Tatami Safety Mats", "🥊 Punching Heavy Bags"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Neerad+kondotty"
  },
  {
    id: "e2dd8c32-3073-44f7-9e8b-0143bfa76a86",
    name: "Chungam Branch",
    code: "CGM-02",
    billing_mode: "MONTHLY_ONLY",
    admission_fee: 1000,
    admissionFee: 1000,
    monthly_fee: 500,
    monthlyFee: 500,
    address: "Main Road Junction, Chungam, Malappuram, Kerala - 673638",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Rahul Kumar (3rd Dan)",
    head: "Sensei Rahul Kumar (3rd Dan)",
    timings: "Tue, Thu, Sat: 5:30 PM - 7:30 PM",
    facilities: ["🥋 Impact Safety Mats", "🥊 Heavy Kick Pads"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Chungam+Malappuram"
  },
  {
    id: "3ba86860-141b-446f-99f4-83f7b8eaafe4",
    name: "Feroke Branch",
    code: "FRK-03",
    billing_mode: "MONTHLY_ONLY",
    admission_fee: 1000,
    admissionFee: 1000,
    monthly_fee: 500,
    monthlyFee: 500,
    address: "Station Road, Near Town Hall, Feroke, Kozhikode, Kerala - 673631",
    phone: "+91 95440 85442",
    whatsapp: "+91 95440 85442",
    email: "info@bama.org",
    branch_head: "Sensei Rajesh Kumar (4th Dan)",
    head: "Sensei Rajesh Kumar (4th Dan)",
    timings: "Sat & Sun: 7:00 AM - 9:30 AM & 4:00 PM - 6:00 PM",
    facilities: ["🥋 Multi-Station Dojo Area", "🥊 Thai Boxing Pads"],
    status: "Active",
    isHeadOffice: false,
    mapUrl: "https://maps.google.com/?q=Feroke+Kozhikode"
  }
];

export const INITIAL_STAFF = [
  {
    id: 'STF-001',
    username: 'nafih',
    name: 'Sensei Nafih',
    role: 'SUPER_ADMIN',
    designation: 'Chief Administrator & Head Instructor',
    branch: 'Pulikkal Branch (Head Office)',
    phone: '+91 95440 85442',
    email: 'braveacademypkl@gmail.com',
    salary: '50000',
    joiningDate: '2020-01-01',
    status: 'ACTIVE',
    classesTaken: 0,
    lastClassDate: '2026-08-26',
    permissions: { students: true, attendance: true, fees: true, whatsapp: true, beltGrading: true, reports: true, instructors: true, branches: true, settings: true, cms: true }
  }
];

export const DEMO_USERS = INITIAL_STAFF.map(s => ({
  id: s.id,
  username: s.username,
  role: s.role,
  name: s.name,
  branch: s.branch,
  assigned_branch_id: s.assigned_branch_id,
  email: s.email,
  permissions: s.permissions
}));

export const SAMPLE_STUDENTS = [];

export const UPCOMING_EVENTS = [];

export const WHATSAPP_TEMPLATES = [
  {
    id: "tpl-custom-blank",
    name: "✍️ Custom / Paste Own Message",
    category: "Custom",
    body: ""
  },
  {
    id: "tpl-fee-due-exact",
    name: "Official Monthly Fee Reminder (Standard)",
    category: "Financial",
    body: "Dear Parent,\n\nThis is a reminder that the monthly fee for {STUDENT_NAME} is pending. Kindly make the payment at your earliest convenience.\n\nThank you,\nBrave Academy of Martial Arts."
  },
  {
    id: "tpl-fee-due",
    name: "Monthly Fee Due Reminder (Detailed)",
    category: "Financial",
    body: "Dear {GUARDIAN_NAME}, this is a reminder from Brave Academy of Martial Arts (B.A.M.A.). The monthly fee of ₹{AMOUNT} for cadet {STUDENT_NAME} ({BRANCH_NAME}) for the current month is due. Kindly pay at office or via GooglePay to +91 95440 85442. Thank you! OSS 🥋"
  },
  {
    id: "tpl-fee-receipt",
    name: "Fee Payment Receipt",
    category: "Financial",
    body: "Dear {GUARDIAN_NAME}, received fee payment of ₹{AMOUNT} for cadet {STUDENT_NAME} ({BRANCH_NAME}). Official Receipt No: {RECEIPT_NO}. Thank you for your support! OSS 🥋"
  },
  {
    id: "tpl-attendance-absent",
    name: "Cadet Absence Alert",
    category: "Attendance",
    body: "Notice: Cadet {STUDENT_NAME} was marked ABSENT for today's Karate training session ({DATE}) at {BRANCH_NAME}. If this is an unexpected absence, kindly update the Sensei. OSS 🥋"
  },
  {
    id: "tpl-grading-invite",
    name: "Belt Examination & Camp Schedule",
    category: "Belt Grading",
    body: "OSS! Dear Parent, {STUDENT_NAME} has been selected for the upcoming {EVENT_TITLE}! Date: {EXAM_DATE}, Time: {TIME}, Venue: {VENUE}. Registration Fee: ₹{FEE}. Please confirm attendance. Sensei B.A.M.A."
  },
  {
    id: "tpl-holiday",
    name: "Holiday & Dojo Notice",
    category: "General",
    body: "Notice: Brave Academy of Martial Arts ({BRANCH_NAME}) will remain closed on {DATE} due to {REASON}. Regular training classes will resume on {RESUME_DATE}. OSS!"
  }
];

export const PROGRAMS = [
  {
    id: "prog-kids",
    title: "Little Ninjas & Kids Karate",
    ageGroup: "Ages 5 - 12",
    description: "Builds rock-solid self-discipline, respect, motor agility, and foundational Shotokan Karate stances.",
    image: "/assets/prog_kids.jpg",
    img: "/assets/prog_kids.jpg",
    features: ["Safety & Anti-Bullying Tactics", "Focus & Academic Concentration", "JKA Syllabus Belt Grading"]
  },
  {
    id: "prog-adults",
    title: "Teens & Adults Shotokan Karate",
    ageGroup: "Ages 13+",
    description: "Master high-impact Kumite sparring, Katas, realistic street self-defence, and physical conditioning.",
    image: "/assets/prog_adults.jpg",
    img: "/assets/prog_adults.jpg",
    features: ["Advanced Sparring Tactics", "Stress Relief & Core Fitness", "Certified Dan Graduation Pathway"]
  },
  {
    id: "prog-traditional",
    title: "Traditional Shotokan Kata & Kihon",
    ageGroup: "All Ages",
    description: "Authentic traditional Japanese Shotokan Kata mastery, stance precision, breath control, and classical bunkai applications.",
    image: "/assets/prog_competition.jpg",
    img: "/assets/prog_competition.jpg",
    features: ["Heian to Dan Master Katas", "Traditional Bunkai Application", "Stance & Form Perfection"]
  },
  {
    id: "prog-kickboxing",
    title: "Kickboxing & Tactical Fitness",
    ageGroup: "All Ages",
    description: "High-intensity cardio kickboxing combined with pad work, heavy bag drills, and explosive endurance.",
    image: "/assets/prog_kickboxing.jpg",
    img: "/assets/prog_kickboxing.jpg",
    features: ["Calorie Burning & Strength", "Focus Pad & Shield Strikes", "State Tournament Entry"]
  },
  {
    id: "prog-selfdefence",
    title: "Women's & General Self Defence",
    ageGroup: "All Ages",
    description: "Practical tactical escape techniques, joint locks, situational awareness drills, and threat neutralization.",
    image: "/assets/prog_self_defence.jpg",
    img: "/assets/prog_self_defence.jpg",
    features: ["Close Combat Deflection", "Real-World Threat Escape", "Confidence & Reflex Drills"]
  },
  {
    id: "prog-tournament",
    title: "Tournament Competition & Kumite Squad",
    ageGroup: "All Ages",
    description: "Specialized elite competition squad coaching for WKF, JKA India, and KKA State/National championship medals.",
    image: "/assets/prog_fitness.jpg",
    img: "/assets/prog_fitness.jpg",
    features: ["WKF Official Rules Coaching", "Speed & Reflex Sparring", "State & National Medal Pathway"]
  }
];

export const FACILITIES = [
  { id: "fac-1", title: "Standard Tatami Matting", desc: "High-density impact absorbing safety mats for throwing & grappling." },
  { id: "fac-2", title: "Heavy Bags & Strike Shields", desc: "Professional Everlast punch bags and thai strike pads for kick power." },
  { id: "fac-3", title: "Digital Attendance & RFID", desc: "Automated student attendance tracking & instant parent WhatsApp updates." },
  { id: "fac-4", title: "Certified Black Belt Instructors", desc: "Direct guidance by JKA & KKA accredited 4th and 5th Dan Senseis." }
];

export const TESTIMONIALS = [
  {
    id: "t-1",
    name: "Dr. K. Suresh Kumar",
    relation: "Parent of Adithya (Green Belt)",
    comment: "B.A.M.A. has completely transformed my son's focus and physical posture. The Senseis are deeply respectful and disciplined."
  },
  {
    id: "t-2",
    name: "Fathima Zahra",
    relation: "Student (Brown Belt Cadet)",
    comment: "The training here gives me extreme confidence. Winning gold in the Kerala State Tournament was a dream come true."
  }
];

export const ACADEMY_STATS = [
  { label: "Active Students", value: "350+" },
  { label: "Black Belt Graduates", value: "25+" },
  { label: "Tournament Medals", value: "120+" },
  { label: "Dojo Branches", value: "3" }
];
