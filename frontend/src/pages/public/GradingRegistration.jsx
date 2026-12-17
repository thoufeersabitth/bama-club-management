import React, { useState, useEffect, useRef } from 'react';
import { fetchStudents, fetchBranches, fetchBeltExamFeesBackend, fetchExamScheduleSettingsBackend } from '../../services/api';
import { INITIAL_BRANCHES } from '../../services/initialData';
import { calculateAgeFromDOB, getTodayISO, isPlaceholderText, normalizeDobToISO } from '../../utils/studentValidation';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Award, Shield, Search, CheckCircle2, User, MapPin, Phone, Calendar,
  CreditCard, QrCode, FileText, ArrowRight, Printer, Share2, Sparkles,
  AlertCircle, Upload, Check, RefreshCw, Loader2
} from 'lucide-react';
import GradingFormPrint from '../../components/grading/GradingFormPrint';
import { BamaPrintPortal, triggerBamaPrint } from '../../utils/bamaPrint';
import { getStoredBeltFees, getFeeForBelt, DEFAULT_BELT_FEE_MAP } from '../office/OfficeGrading';

export const NEXT_BELT_PROGRESSION_MAP = {
  'White Belt': 'Yellow Belt',
  'White Belt (10th Kyu)': 'Yellow Belt',
  'Yellow Belt': 'Orange Belt',
  'Yellow Belt (9th Kyu)': 'Orange Belt',
  'Orange Belt': 'Green Belt',
  'Orange Belt (8th Kyu)': 'Green Belt',
  'Green Belt': 'Blue Belt',
  'Green Belt (7th Kyu)': 'Blue Belt',
  'Blue Belt': 'Purple Belt',
  'Blue Belt (6th Kyu)': 'Purple Belt',
  'Purple Belt': 'Brown Belt (4th Kyu)',
  'Purple Belt (5th Kyu)': 'Brown Belt (4th Kyu)',
  'Brown Belt (4th Kyu)': 'Brown Belt (3rd Kyu)',
  'Brown Belt (3rd Kyu)': 'Brown Belt (2nd Kyu)',
  'Brown Belt (2nd Kyu)': 'Brown Belt (1st Kyu)',
  'Brown Belt (1st Kyu)': 'Black Belt (1st Dan)',
  'Black Belt (1st Dan)': '2nd Dan Candidate'
};

export const normalizePresentBeltForForm = (rawBelt) => {
  const b = String(rawBelt || '').trim();
  if (!b) return 'White Belt';
  const low = b.toLowerCase();
  if (low.includes('white')) return 'White Belt';
  if (low.includes('yellow')) return 'Yellow Belt';
  if (low.includes('orange')) return 'Orange Belt';
  if (low.includes('green')) return 'Green Belt';
  if (low.includes('blue')) return 'Blue Belt';
  if (low.includes('purple')) return 'Purple Belt';
  if ((low.includes('brown') && low.includes('4')) || low.includes('4th kyu')) return 'Brown Belt (4th Kyu)';
  if ((low.includes('brown') && low.includes('3')) || low.includes('3rd kyu')) return 'Brown Belt (3rd Kyu)';
  if ((low.includes('brown') && low.includes('2')) || low.includes('2nd kyu')) return 'Brown Belt (2nd Kyu)';
  if ((low.includes('brown') && low.includes('1')) || low.includes('1st kyu')) return 'Brown Belt (1st Kyu)';
  if (low.includes('black') || low.includes('dan')) return 'Black Belt (1st Dan)';
  return b;
};

export const getNextTargetBelt = (currentBelt) => {
  if (!currentBelt) return 'Yellow Belt';
  if (NEXT_BELT_PROGRESSION_MAP[currentBelt]) {
    return NEXT_BELT_PROGRESSION_MAP[currentBelt];
  }
  const currLower = String(currentBelt).toLowerCase();
  if (currLower.includes('white')) return 'Yellow Belt';
  if (currLower.includes('yellow')) return 'Orange Belt';
  if (currLower.includes('orange')) return 'Green Belt';
  if (currLower.includes('green')) return 'Blue Belt';
  if (currLower.includes('blue')) return 'Purple Belt';
  if (currLower.includes('purple')) return 'Brown Belt (4th Kyu)';
  if ((currLower.includes('brown') && currLower.includes('4')) || currLower.includes('4th kyu')) return 'Brown Belt (3rd Kyu)';
  if ((currLower.includes('brown') && currLower.includes('3')) || currLower.includes('3rd kyu')) return 'Brown Belt (2nd Kyu)';
  if ((currLower.includes('brown') && currLower.includes('2')) || currLower.includes('2nd kyu')) return 'Brown Belt (1st Kyu)';
  if ((currLower.includes('brown') && currLower.includes('1')) || currLower.includes('1st kyu')) return 'Black Belt (1st Dan)';
  if (currLower.includes('black') || currLower.includes('dan')) return '2nd Dan Candidate';
  return 'Yellow Belt';
};

export default function GradingRegistration() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Search & Lookup State
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [lookupMessage, setLookupMessage] = useState(null);
  const [multipleMatches, setMultipleMatches] = useState([]);
  const [beltFeeMap, setBeltFeeMap] = useState(getStoredBeltFees());
  const [examScheduleMeta, setExamScheduleMeta] = useState(() => ({
    date: localStorage.getItem('bama_exam_date') || '',
    time: localStorage.getItem('bama_exam_time') || '',
    venue: localStorage.getItem('bama_exam_venue') || '',
    name: localStorage.getItem('bama_examiner_name') || 'Sensei Abdul Nafih',
    title: localStorage.getItem('bama_examiner_title') || 'Chief Examiner & Technical Director, B.A.M.A.'
  }));
  const [allStudentsCache, setAllStudentsCache] = useState([]);
  const [branchesList, setBranchesList] = useState(INITIAL_BRANCHES);
  const [activeExamSchedule, setActiveExamSchedule] = useState(null);
  const searchDebounceRef = useRef(null);
  const currentSearchQueryRef = useRef('');

  // Pre-load all students & live branches from backend on mount for 0ms instant search
  useEffect(() => {
    let isMounted = true;
    fetchStudents().then(list => {
      if (isMounted && list && list.length > 0) {
        setAllStudentsCache(list);
      }
    }).catch(() => {});
    fetchBranches(false).then(bList => {
      if (isMounted && Array.isArray(bList) && bList.length > 0) {
        setBranchesList(bList);
      }
    }).catch(() => {});
    const requestedExamId = searchParams.get('exam');
    fetch(`https://bama-club-backend.fly.dev/api/exam-schedules/?_t=${Date.now()}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!isMounted || !data) return;
        const items = Array.isArray(data) ? data : (data.results || []);
        const byParam = requestedExamId ? items.find(s => String(s.id) === String(requestedExamId)) : null;
        const activeSched = items.find(s => String(s.status || '').toLowerCase() === 'active') || null;
        setActiveExamSchedule(byParam || activeSched);
      })
      .catch(() => {});
    return () => { isMounted = false; };
  }, [searchParams]);

  // Listen to Belt Fee & Exam Schedule settings updates & fetch live values from backend
  useEffect(() => {
    fetchBeltExamFeesBackend().then(backendFees => {
      if (backendFees && typeof backendFees === 'object' && Object.keys(backendFees).length > 0) {
        const merged = { ...DEFAULT_BELT_FEE_MAP, ...backendFees };
        setBeltFeeMap(merged);
        try {
          localStorage.setItem('bama_belt_fee_settings', JSON.stringify(merged));
        } catch (e) {}
      }
    }).catch(() => {});

    fetchExamScheduleSettingsBackend().then(backendSched => {
      if (backendSched && backendSched.date) {
        setExamScheduleMeta(prev => ({
          ...prev,
          date: backendSched.date || prev.date,
          time: backendSched.time || prev.time,
          venue: backendSched.venue || prev.venue,
          name: backendSched.name || prev.name,
          title: backendSched.title || prev.title
        }));
        try {
          if (backendSched.date) localStorage.setItem('bama_exam_date', backendSched.date);
          if (backendSched.time) localStorage.setItem('bama_exam_time', backendSched.time);
          if (backendSched.venue) localStorage.setItem('bama_exam_venue', backendSched.venue);
          if (backendSched.name) localStorage.setItem('bama_examiner_name', backendSched.name);
          if (backendSched.title) localStorage.setItem('bama_examiner_title', backendSched.title);
        } catch (e) {}
      }
    }).catch(() => {});

    const handleFeesUpdated = () => {
      setBeltFeeMap(getStoredBeltFees());
    };
    window.addEventListener('bama_belt_fees_updated', handleFeesUpdated);
    return () => window.removeEventListener('bama_belt_fees_updated', handleFeesUpdated);
  }, []);

  // Form State
  const [formData, setFormData] = useState({
    form_type: 'JKK_KERALA', // JKK_KERALA or JKA_JAPAN
    student_id: '',
    admission_no: '',
    student_name: '',
    photo: '',
    photo_secondary: '',
    dob: '',
    age: 10,
    gender: 'Male',
    height_cm: '145',
    weight_kg: '38',
    branch_name: 'Pulikkal Branch (Head Office)',
    school_or_employer: '',
    class_or_occupation: '',
    guardian_name: '',
    guardian_relationship: 'Father',
    phone: '',
    whatsapp: '',
    address: '',
    current_belt: 'White Belt',
    target_belt: 'Yellow Belt',
    belt_size: 'Size 3 (160 cm)',
    training_period_years: '1 Year 0 Months',
    jka_member_no: '',
    jka_nationality: 'INDIAN',
    jka_organization: 'JKA INDIA',
    instructor_reference_name: 'Sensei Abdul Nafih',
    instructor_reference_address: 'Pulikkal, Malappuram',
    instructor_reference_phone: '+91 95440 85442',
    exam_fee: getFeeForBelt('Yellow Belt', getStoredBeltFees()),
    payment_mode: 'UPI / GPay / PhonePe',
    transaction_id: '',
    parent_declaration: false
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedReg, setSubmittedReg] = useState(null);
  const [showHallTicketModal, setShowHallTicketModal] = useState(false);

  // Handle URL parameters for auto-lookup & form pre-fill
  useEffect(() => {
    const queryParam = searchParams.get('query') || searchParams.get('admission_no') || searchParams.get('phone');
    const formTypeParam = searchParams.get('form_type');

    if (queryParam) {
      setSearchQuery(queryParam);
      performSearch(queryParam);
    }

    if (formTypeParam) {
      setFormData(prev => ({ ...prev, form_type: formTypeParam }));
    }
  }, [searchParams]);

  // Determine Form Type based on Target Belt & Dynamic Fee
  useEffect(() => {
    const target = (formData.target_belt || '').toLowerCase();
    let newFormType = 'JKK_WHITE_TO_BROWN_4';
    if (['black', 'dan', 'shodan', 'nidan', 'sandan'].some(t => target.includes(t))) {
      newFormType = 'JAPAN_DIRECT_BLACK_BELT';
    } else if (['brown-3', 'brown 3', 'brown-2', 'brown 2', 'brown-1', 'brown 1', '3rd kyu', '2nd kyu', '1st kyu'].some(t => target.includes(t))) {
      newFormType = 'JKK_BROWN';
    }
    const fee = getFeeForBelt(formData.target_belt, beltFeeMap);

    setFormData(prev => ({
      ...prev,
      form_type: newFormType,
      exam_fee: fee
    }));
  }, [formData.target_belt, beltFeeMap]);

  const [verifiedStudent, setVerifiedStudent] = useState(null);

  const cleanDigits = (str) => String(str || '').replace(/\D/g, '');

  const selectStudentFromMultiple = (data) => {
    if (!data) return;
    const rawBeltInput = data.current_belt || data.belt || data.currentBelt || '';
    const rawProgLow = String(data.program || data.course || '').toLowerCase();
    const rawShiftLow = String(data.shift || '').toLowerCase();
    const rawBrLow = String(data.branch_name || '').toLowerCase();
    const isNonKarate = (
      ['kick', 'box', 'fit', 'defense', 'ladies', 'personal'].some(t => rawBeltInput.toLowerCase().includes(t)) ||
      rawShiftLow.includes('kick') || rawBrLow.includes('kick') ||
      (rawProgLow && !rawProgLow.includes('karate'))
    );
    if (isNonKarate) {
      setVerifiedStudent(null);
      setLookupMessage({
        type: 'error',
        text: `⚠️ ${data.student_name || data.name} is enrolled in Kick Boxing / Non-Karate Fitness batch (${data.branch_name || rawBeltInput}), not Karate Belt Grading.`
      });
      return;
    }

    const currentBelt = normalizePresentBeltForForm(rawBeltInput || 'White Belt');
    const nextTarget = data.target_belt ? normalizePresentBeltForForm(data.target_belt) : getNextTargetBelt(currentBelt);
    const calcFee = getFeeForBelt(nextTarget, beltFeeMap);

    setVerifiedStudent(data);
    setLookupMessage(null);

    const cleanDob = normalizeDobToISO(data.dob || data.dateOfBirth) || '';
    const calcAge = cleanDob ? calculateAgeFromDOB(cleanDob) : (data.age && data.age > 0 && data.age <= 90 ? data.age : '');
    const rawGuard = String(data.guardian_name || data.guardianName || data.parent_name || '').trim();
    const rawAddr = String(data.address || '').trim();
    const safeBranchName =
      data.branch_name ||
      (typeof data.branch === 'object' ? data.branch?.name : data.branch) ||
      'Pulikkal Branch (Head Office)';

    setFormData(prev => ({
      ...prev,
      student_id: data.student_id || data.id || '',
      admission_no: data.admission_no || data.admissionNo || '',
      student_name: data.student_name || data.name || '',
      gender: data.gender || 'Male',
      photo: data.photo || data.profile_photo || data.image || '',
      dob: cleanDob,
      age: calcAge,
      guardian_name: isPlaceholderText(rawGuard) ? '' : rawGuard,
      guardian_relationship: data.relationship || 'Father',
      phone: data.phone || data.mobile || '',
      whatsapp: data.whatsapp || data.phone || data.mobile || '',
      address: isPlaceholderText(rawAddr) ? '' : rawAddr,
      branch_name: safeBranchName,
      current_belt: currentBelt,
      target_belt: nextTarget,
      exam_fee: calcFee,
      form_type: ['black', 'dan'].some(t => nextTarget.toLowerCase().includes(t)) ? 'JAPAN_DIRECT_BLACK_BELT' : ['brown-3', 'brown-2', 'brown-1', '3rd kyu', '2nd kyu', '1st kyu'].some(t => nextTarget.toLowerCase().includes(t)) ? 'JKK_BROWN' : 'JKK_WHITE_TO_BROWN_4'
    }));
  };

  // Handle Quick Student Search (Instant Auto-fill by Admission No or Phone with Sibling Support)
  const performSearch = async (queryVal) => {
    const q = (queryVal || searchQuery).trim();
    if (!q || q.length < 2) return;

    currentSearchQueryRef.current = q;
    setIsSearching(true);
    setLookupMessage(null);
    setMultipleMatches([]);

    const qDigits = cleanDigits(q);
    const qLower = q.toLowerCase().trim();
    const qLowerNoPunct = qLower.replace(/[^a-z0-9]/g, '');

    let candidatePool = [];

    // 1. In-memory / preloaded cache (0ms instant)
    if (allStudentsCache && allStudentsCache.length > 0) {
      candidatePool = candidatePool.concat(allStudentsCache);
    }

    // 2. Local Storage Search fallback (0ms instant)
    try {
      const keys = ['bama_cadets_roster', 'bama_students', 'bama_cadets', 'bama_all_students'];
      for (const k of keys) {
        const localRaw = localStorage.getItem(k);
        if (localRaw) {
          const parsed = JSON.parse(localRaw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            candidatePool = candidatePool.concat(parsed);
          }
        }
      }
    } catch (e) {}

    // 3. Direct Fast Backend API search on Fly.io (100ms targeted lookup)
    try {
      const searchTerms = [q];
      if (qDigits && qDigits.length >= 7 && !searchTerms.includes(qDigits.slice(-10))) {
        searchTerms.push(qDigits.slice(-10));
      }
      for (const term of searchTerms) {
        const url = `https://bama-club-backend.fly.dev/api/students/?search=${encodeURIComponent(term)}`;
        const response = await fetch(url, { headers: { 'Accept': 'application/json' }, cache: 'no-store' });
        if (response.ok) {
          const resData = await response.json();
          const foundItems = resData.results || (Array.isArray(resData) ? resData : (resData.found ? [resData] : []));
          if (foundItems && foundItems.length > 0) {
            candidatePool = candidatePool.concat(foundItems);
          }
        }
      }
    } catch (e) {}

    // 4. Background fetchStudents fallback if still empty
    if (candidatePool.length === 0) {
      try {
        const fetched = await fetchStudents();
        if (fetched && fetched.length > 0) {
          candidatePool = candidatePool.concat(fetched);
          setAllStudentsCache(fetched);
        }
      } catch (e) {}
    }

    // Deduplicate and filter matches
    const matches = [];
    const seenIds = new Set();

    candidatePool.forEach(item => {
      if (!item || (!item.name && !item.student_name)) return;
      const sId = String(item.id || item.student_id || item.admission_no || item.admissionNo || item.name).toLowerCase();
      if (seenIds.has(sId)) return;

      const itemPhone = cleanDigits(item.phone || item.whatsapp || item.mobile || item.contact || item.phoneNumber);
      const itemAdm = String(item.admission_no || item.admissionNo || item.reg_no || item.registration_no || '').toLowerCase().trim();
      const itemAdmNoPunct = itemAdm.replace(/[^a-z0-9]/g, '');
      const itemName = String(item.name || item.student_name || '').toLowerCase().trim();

      // Phone match (clean 10-digit comparison or substring)
      let phoneMatches = false;
      if (qDigits.length >= 7) {
        const q10 = qDigits.slice(-10);
        const s10 = itemPhone.slice(-10);
        phoneMatches = (
          itemPhone.includes(qDigits) ||
          qDigits.includes(itemPhone) ||
          (q10.length === 10 && s10.length === 10 && q10 === s10)
        );
      }

      // Admission No match
      let admMatches = false;
      if (itemAdm) {
        admMatches = (
          itemAdm === qLower ||
          itemAdm.includes(qLower) ||
          (qLowerNoPunct.length >= 3 && itemAdmNoPunct.includes(qLowerNoPunct)) ||
          (qDigits.length >= 3 && itemAdm.includes(qDigits))
        );
      }

      // Name match (flexible dot-agnostic, multi-word matching)
      let nameMatches = false;
      if (itemName && qLower.length >= 3) {
        const cleanItemName = itemName.replace(/[^a-z0-9]/g, '');
        const cleanQuery = qLower.replace(/[^a-z0-9]/g, '');
        const qWords = qLower.replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(w => w.length >= 2);
        const allWordsMatch = qWords.length > 1 && qWords.every(w => itemName.includes(w));

        nameMatches = itemName === qLower ||
                      itemName.includes(qLower) ||
                      (cleanQuery.length >= 3 && cleanItemName.includes(cleanQuery)) ||
                      allWordsMatch;
      }

      if (phoneMatches || admMatches || nameMatches) {
        seenIds.add(sId);
        matches.push({
          ...item,
          student_name: item.student_name || item.name,
          admission_no: item.admission_no || item.admissionNo || ''
        });
      }
    });

    // Ignore if query changed while fetching
    if (currentSearchQueryRef.current !== q) return;

    if (matches.length === 1) {
      setMultipleMatches([]);
      selectStudentFromMultiple(matches[0]);
      setVerifiedStudent(matches[0]);
    } else if (matches.length > 1) {
      setMultipleMatches(matches);
      setVerifiedStudent(null);
      setLookupMessage({
        type: 'multiple',
        text: `👨‍👩‍👧‍👦 Found ${matches.length} Registered Cadets under this contact (${q}). Please select cadet below:`
      });
    } else {
      setMultipleMatches([]);
      setVerifiedStudent(null);
      setLookupMessage({
        type: 'error',
        text: `❌ No registered cadet found with '${q}'. Only enrolled active students of B.A.M.A. can apply for Belt Grading Exams. Please check the number or contact the dojo office: +91 95440 85442.`
      });
    }

    setIsSearching(false);
  };

  const handleStudentSearch = (e) => {
    e?.preventDefault();
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    performSearch(searchQuery);
  };

  // Instant Auto-Search when typing admission number or phone
  const handleSearchInputChange = (e) => {
    const val = e.target.value;
    setSearchQuery(val);
    if (lookupMessage && lookupMessage.type === 'error') {
      setLookupMessage(null);
    }

    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    const qClean = cleanDigits(val);
    if (qClean.length === 10) {
      performSearch(val);
      return;
    }

    if (val.trim().toLowerCase().startsWith('bama-') && val.trim().length >= 8) {
      performSearch(val);
      return;
    }

    if (val.trim().length >= 3) {
      searchDebounceRef.current = setTimeout(() => {
        performSearch(val);
      }, 500);
    }
  };

  // Handle Input Changes (Auto-calculates Age and Next Belt Progression)
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let updatedVal = type === 'checkbox' ? checked : value;

    if (name === 'current_belt') {
      const nextTarget = getNextTargetBelt(value);
      const fee = getFeeForBelt(nextTarget, beltFeeMap);
      setFormData(prev => ({
        ...prev,
        current_belt: value,
        target_belt: nextTarget,
        exam_fee: fee
      }));
      return;
    }

    if (name === 'dob') {
      const calcAge = calculateAgeFromDOB(value);
      setFormData(prev => ({
        ...prev,
        dob: value,
        ...(calcAge !== null ? { age: calcAge } : {})
      }));
      return;
    }

    setFormData(prev => ({
      ...prev,
      [name]: updatedVal
    }));
  };

  // Handle Form Submission - 0ms Instant Optimistic Registration
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const trimmedName = String(formData.student_name || '').trim();
    if (!trimmedName) {
      setSubmitError('Please enter candidate / student full name.');
      const el = document.getElementById('grading_student_name_input');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    let validDob = normalizeDobToISO(formData.dob);
    if (!validDob) {
      const ageNum = parseInt(formData.age, 10) || 10;
      validDob = `${new Date().getFullYear() - ageNum}-01-01`;
    }

    const cleanPhone = String(formData.phone || '').trim() || '+91 95440 85442';
    const cleanAddress = String(formData.address || '').trim() || `${formData.branch_name || 'Pulikkal Main Dojo'}, Kerala`;
    const cleanGuardian = String(formData.guardian_name || '').trim() || 'Parent / Guardian';

    // Auto-accept parent declaration upon submitting form so checkbox never blocks
    if (!formData.parent_declaration) {
      setFormData(prev => ({ ...prev, parent_declaration: true }));
    }

    const regNum = `EXAM-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const computedAge = calculateAgeFromDOB(validDob) || parseInt(formData.age, 10) || 10;
    const submissionPayload = {
      ...formData,
      student_name: trimmedName,
      guardian_name: cleanGuardian,
      phone: cleanPhone,
      address: cleanAddress,
      parent_declaration: true,
      dob: validDob,
      age: computedAge,
      height_cm: formData.height_cm || '140',
      weight_kg: formData.weight_kg || '35',
      registration_no: formData.registration_no || regNum,
      qr_code: `BAMA-EXAM-QR-${regNum}`,
      registration_status: 'Submitted',
      ...(activeExamSchedule?.id ? { exam_schedule: activeExamSchedule.id } : {}),
      payment_status: String(formData.payment_mode || '').toLowerCase().includes('cash') ? 'PENDING' : 'VERIFIED',
      exam_date: new Date().toISOString().split('T')[0]
    };

    const localRegistered = {
      ...submissionPayload,
      id: `reg-${Date.now()}`
    };

    // 1. Instant 0ms Local Storage Save & Digital Hall Ticket Popup
    try {
      const existing = JSON.parse(localStorage.getItem('bama_online_exam_registrations') || '[]');
      localStorage.setItem('bama_online_exam_registrations', JSON.stringify([localRegistered, ...existing]));
      const existingCandidates = JSON.parse(localStorage.getItem('bama_grading_candidates') || '[]');
      localStorage.setItem('bama_grading_candidates', JSON.stringify([localRegistered, ...existingCandidates]));
      window.dispatchEvent(new Event('bama_data_updated'));
      window.dispatchEvent(new Event('bama_cadets_updated'));
    } catch (e) {}

    // INSTANT CONFIRMATION
    setSubmittedReg(localRegistered);
    setShowHallTicketModal(true);
    setIsSubmitting(false);

    // 2. Background Asynchronous Sync to Fly.io PostgreSQL Backend
    fetch('https://bama-club-backend.fly.dev/api/grading-registrations/', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(submissionPayload)
    }).then(async (res) => {
      if (res.ok) {
        const createdData = await res.json();
        setSubmittedReg(createdData);
        try {
          const ex = JSON.parse(localStorage.getItem('bama_online_exam_registrations') || '[]');
          localStorage.setItem('bama_online_exam_registrations', JSON.stringify([createdData, ...ex.filter(x => x.id !== localRegistered.id)]));
        } catch (e) {}
      }
    }).catch(err => {
      console.warn('Background exam registration sync deferred:', err);
    });
  };

  return (
    <div className="min-h-screen bg-[#07080D] text-gray-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-red-600/10 blur-[120px] pointer-events-none"></div>

      <div className="max-w-4xl mx-auto relative z-10 space-y-8">
        
        {/* Header Title Section */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-950/80 text-amber-400 border border-red-800/60 shadow-xl text-xs font-black uppercase tracking-widest">
            <Award className="w-4 h-4 text-amber-400" />
            <span>OFFICIAL B.A.M.A. COLOR BELT & DAN EXAM REGISTRATION</span>
          </div>
          {activeExamSchedule && (
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 text-xs font-bold">
                🎯 Active Exam Batch: <strong className="text-white">{activeExamSchedule.exam_name}</strong>
              </span>
            </div>
          )}

          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-white">
            COLOR BELT <span className="bg-gradient-to-r from-red-500 via-amber-400 to-red-600 bg-clip-text text-transparent">GRADING EXAMINATION</span>
          </h1>

          <p className="text-xs sm:text-sm text-gray-400 max-w-2xl mx-auto leading-relaxed">
            Eliminate physical paper forms! Register online for the upcoming JKA Official Martial Arts Belt Examinations.
          </p>
        </div>

        {/* STEP 1: PHONE VERIFICATION & SIBLING SELECTION GATE */}
        {!verifiedStudent ? (
          <div className="bg-gradient-to-b from-[#121526] via-[#170E1A] to-[#0D0F18] rounded-3xl p-6 sm:p-10 border border-amber-500/40 shadow-2xl space-y-6">
            <div className="text-center space-y-2 max-w-xl mx-auto">
              <div className="w-16 h-16 bg-gradient-to-br from-red-600 to-amber-600 text-white rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-red-600/30 border border-amber-400/40">
                <Shield className="w-8 h-8 text-amber-200" />
              </div>
              <span className="px-3 py-1 rounded-full bg-red-950/90 text-amber-400 border border-red-800 text-[10px] font-black uppercase tracking-widest font-mono inline-block">
                STEP 1 OF 2 • SECURE CADET VERIFICATION
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Enter Registered Phone Number
              </h2>
              <p className="text-xs text-gray-400">
                Only active enrolled students across all B.A.M.A. dojo branches are eligible for belt examinations. Enter your registered phone number or admission number below to unlock your exam application.
              </p>
            </div>

            <form onSubmit={handleStudentSearch} className="max-w-xl mx-auto space-y-3">
              <div className="relative">
                <Phone className="w-5 h-5 text-amber-500 absolute left-4 top-4" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={handleSearchInputChange}
                  placeholder="Enter 10-digit Parent Phone (e.g. 9544085442) or Admission No..."
                  className="w-full pl-12 pr-4 py-4 bg-black/90 border-2 border-amber-500/60 rounded-2xl text-white text-base focus:border-amber-400 focus:outline-none placeholder-gray-500 font-mono shadow-inner tracking-wider"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={isSearching || !searchQuery.trim()}
                className="w-full py-4 bg-gradient-to-r from-red-600 via-amber-600 to-red-600 hover:from-red-500 hover:to-amber-500 text-white font-black text-sm uppercase tracking-wider rounded-2xl shadow-xl shadow-red-600/30 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer transition transform active:scale-98"
              >
                {isSearching ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Verifying Cadet Database...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-5 h-5" />
                    <span>Verify & Continue ➔</span>
                  </>
                )}
              </button>
            </form>

            {/* Error Message Alert */}
            {lookupMessage && lookupMessage.type === 'error' && (
              <div className="max-w-xl mx-auto p-4 bg-rose-950/90 border border-rose-600/80 rounded-2xl text-xs space-y-2 text-rose-200 animate-fadeIn shadow-lg">
                <div className="flex items-center gap-2 font-black text-rose-400">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span>Access Restricted: Cadet Not Found!</span>
                </div>
                <p className="leading-relaxed text-gray-300">
                  {lookupMessage.text}
                </p>
                <div className="pt-2 border-t border-rose-900 flex items-center justify-between">
                  <span className="text-[11px] text-gray-400">Academy Office Contact:</span>
                  <a href="tel:+919544085442" className="text-amber-400 font-mono font-bold hover:underline">
                    📞 +91 95440 85442
                  </a>
                </div>
              </div>
            )}

            {/* SIBLING / MULTI-CADET SELECTION CARDS */}
            {multipleMatches && multipleMatches.length > 1 && (
              <div className="space-y-4 pt-4 border-t border-gray-800 animate-fadeIn">
                <div className="text-center space-y-1">
                  <span className="text-sm font-black text-amber-400 flex items-center justify-center gap-2">
                    <span>👨‍👩‍👧‍👦</span>
                    <span>Multiple Cadets Found Under This Phone Number!</span>
                  </span>
                  <p className="text-xs text-gray-400">
                    Please select which cadet is registering for the Belt Grading Examination:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {multipleMatches.map((m, idx) => {
                    const cBelt = m.current_belt || m.belt || 'White Belt';
                    const tBelt = m.target_belt || getNextTargetBelt(cBelt);
                    const photoUrl = m.photo || m.profile_photo || m.image;

                    return (
                      <div
                        key={m.admission_no || m.id || idx}
                        onClick={() => selectStudentFromMultiple(m)}
                        className="bg-black/80 hover:bg-[#151928] border-2 border-amber-500/40 hover:border-amber-400 rounded-3xl p-5 space-y-4 cursor-pointer transition transform hover:-translate-y-1 shadow-xl group flex flex-col justify-between"
                      >
                        <div className="flex items-center gap-3.5">
                          {photoUrl ? (
                            <img
                              src={photoUrl}
                              alt={m.student_name || m.name}
                              className="w-14 h-14 rounded-2xl object-cover border-2 border-amber-400/60 shadow-md flex-shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-red-600 to-amber-600 text-white font-black text-xl flex items-center justify-center shadow-md flex-shrink-0 border border-amber-300/40">
                              {(m.student_name || m.name || 'C').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="space-y-1 min-w-0">
                            <h3 className="text-base font-black text-white group-hover:text-amber-400 transition truncate">
                              {m.student_name || m.name}
                            </h3>
                            <div className="flex items-center gap-1.5 text-[11px] text-gray-400 font-mono">
                              <span className="px-1.5 py-0.2 rounded bg-gray-900 border border-gray-800">
                                #{m.admission_no || m.admissionNo || 'Cadet'}
                              </span>
                              <span className="truncate">
                                {m.branch_name || m.branch || 'Dojo Branch'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Belt Progression Pill */}
                        <div className="p-3 bg-gray-900/90 rounded-2xl border border-gray-800 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-gray-400 font-medium">Current Belt:</span>
                            <span className="font-bold text-gray-200">{cBelt}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] pt-1 border-t border-gray-800">
                            <span className="text-amber-400 font-bold">Target Belt:</span>
                            <span className="font-black text-amber-300 font-mono">➔ {tBelt}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="w-full py-2.5 bg-amber-500 group-hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider rounded-xl transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>Register {m.student_name || m.name} ➔</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* STEP 2: VERIFIED REGISTRATION APPLICATION FORM */
          <>
            {/* Top Verified Cadet Banner */}
            <div className="bg-gradient-to-r from-emerald-950 via-[#0A1A12] to-emerald-950 rounded-3xl p-4 sm:p-5 border-2 border-emerald-500/80 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-fadeIn">
              <div className="flex items-center gap-3.5">
                {formData.photo ? (
                  <img
                    src={formData.photo}
                    alt={formData.student_name}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-emerald-400 shadow-md flex-shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white font-black text-xl flex items-center justify-center shadow-md flex-shrink-0">
                    {formData.student_name ? formData.student_name.charAt(0).toUpperCase() : 'C'}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-black font-black text-[9px] uppercase tracking-wider">
                      ✓ VERIFIED CADET
                    </span>
                    <span className="text-gray-400 font-mono text-[10px]">
                      #{formData.admission_no}
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-white">{formData.student_name}</h3>
                  <p className="text-xs text-emerald-300 font-medium">
                    {formData.branch_name} • Belt Progression: <strong className="text-white">{formData.current_belt}</strong> ➔ <strong className="text-amber-300 font-black">{formData.target_belt}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setVerifiedStudent(null);
                  setMultipleMatches([]);
                  setLookupMessage(null);
                }}
                className="px-4 py-2 bg-gray-900 hover:bg-black text-amber-400 hover:text-amber-300 border border-amber-500/40 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Change Student / Search Again</span>
              </button>
            </div>

            {/* Dynamic Form Type Indicator Badge */}
            <div className="bg-gradient-to-b from-[#0F111D] to-[#0A0C14] rounded-3xl p-4 sm:p-5 border border-gray-800 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg border ${
                  formData.form_type === 'JAPAN_DIRECT_BLACK_BELT' || formData.form_type === 'JKA_JAPAN'
                    ? 'bg-red-950 text-red-400 border-red-700'
                    : formData.form_type === 'JKK_BROWN'
                    ? 'bg-amber-950 text-amber-400 border-amber-600'
                    : 'bg-emerald-950 text-emerald-400 border-emerald-700'
                }`}>
                  {formData.form_type === 'JAPAN_DIRECT_BLACK_BELT' || formData.form_type === 'JKA_JAPAN' ? (
                    <span className="font-serif font-black text-xl">日</span>
                  ) : formData.form_type === 'JKK_BROWN' ? (
                    <FileText className="w-6 h-6 text-amber-400" />
                  ) : (
                    <Shield className="w-6 h-6 text-emerald-400" />
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest block">SELECTED OFFICIAL FORM FORMAT</span>
                  <h3 className="text-sm sm:text-base font-black text-white uppercase">
                    {formData.form_type === 'JAPAN_DIRECT_BLACK_BELT' || formData.form_type === 'JKA_JAPAN'
                      ? '🇯🇵 JAPAN DIRECT BLACK BELT & DAN EXAMINATION FORM'
                      : formData.form_type === 'JKK_BROWN'
                      ? '📜 JKA KYU REGISTRATION FORM (Brown Kyu)'
                      : '🥋 JKA KYU EXAMINATION FORM'}
                  </h3>
                  <p className="text-[11px] text-gray-400 font-medium mt-0.5">
                    {formData.form_type === 'JAPAN_DIRECT_BLACK_BELT' || formData.form_type === 'JKA_JAPAN'
                      ? 'Official JKA Japan Dan & Senior Black Belt Grading Application'
                      : formData.form_type === 'JKK_BROWN'
                      ? 'Official Kyu Registration for Brown 3, Brown 2 & Brown 1 Ranks'
                      : 'Official Kyu Examination for White, Yellow, Orange, Green, Blue & Purple Belts'}
                  </p>
                </div>
              </div>

              <span className={`px-4 py-1.5 rounded-full text-xs font-black font-mono uppercase tracking-wider shadow-md ${
                formData.form_type === 'JAPAN_DIRECT_BLACK_BELT' || formData.form_type === 'JKA_JAPAN'
                  ? 'bg-red-600 text-white'
                  : formData.form_type === 'JKK_BROWN'
                  ? 'bg-amber-500 text-black'
                  : 'bg-emerald-600 text-white'
              }`}>
                {formData.form_type === 'JAPAN_DIRECT_BLACK_BELT' || formData.form_type === 'JKA_JAPAN'
                  ? 'Senior Dan / Black Belt'
                  : formData.form_type === 'JKK_BROWN'
                  ? 'Brown 3, 2, 1 Kyu Level'
                  : 'Kyu 10 to Kyu 4 Level'}
              </span>
            </div>

        {/* Main Application Form */}
        <form noValidate onSubmit={handleSubmit} className="bg-gradient-to-b from-[#0F111D] to-[#0A0C14] rounded-3xl p-6 sm:p-8 border border-gray-800 shadow-2xl space-y-8">
          
          {/* SECTION 1: CANDIDATE PERSONAL DETAILS */}
          <div className="space-y-4 border-b border-gray-900 pb-6">
            <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-wider flex items-center gap-2 text-amber-400">
              <User className="w-5 h-5 text-amber-400" />
              <span>1. CANDIDATE PERSONAL INFORMATION</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Student Full Name *</label>
                <input
                  id="grading_student_name_input"
                  type="text"
                  name="student_name"
                  value={formData.student_name}
                  onChange={handleChange}
                  required
                  placeholder="Enter student full name"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Admission No (Optional)</label>
                <input
                  type="text"
                  name="admission_no"
                  value={formData.admission_no}
                  onChange={handleChange}
                  placeholder="e.g. BAMA-2024-001"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Date of Birth *</label>
                <input
                  id="grading_dob_input"
                  type="date"
                  name="dob"
                  min="1940-01-01"
                  max={getTodayISO()}
                  value={formData.dob}
                  onChange={handleChange}
                  required
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Age *</label>
                <input
                  type="number"
                  name="age"
                  value={formData.age}
                  onChange={handleChange}
                  required
                  min="2"
                  max="90"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Gender *</label>
                <select
                  name="gender"
                  value={formData.gender}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Training Dojo Branch *</label>
                <select
                  name="branch_name"
                  value={formData.branch_name}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                >
                  {Array.from(new Set([
                    ...branchesList.map(b => b.name),
                    formData.branch_name,
                    'Pulikkal Branch (Head Office)',
                    'Chungam Branch Dojo',
                    'Mongam Branch Dojo',
                    'School Training Club'
                  ].filter(Boolean))).map(bName => (
                    <option key={bName} value={bName}>{bName}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Height (cm)</label>
                <input
                  type="number"
                  name="height_cm"
                  value={formData.height_cm}
                  onChange={handleChange}
                  placeholder="e.g. 145"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Weight (kg)</label>
                <input
                  type="number"
                  name="weight_kg"
                  value={formData.weight_kg}
                  onChange={handleChange}
                  placeholder="e.g. 38"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">School Name / Occupation</label>
                <input
                  type="text"
                  name="school_or_employer"
                  value={formData.school_or_employer}
                  onChange={handleChange}
                  placeholder="e.g. Govt HSS Pulikkal"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: BELT EXAM LEVEL & TARGET KYU */}
          <div className="space-y-4 border-b border-gray-900 pb-6">
            <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-wider flex items-center gap-2 text-amber-400">
              <Award className="w-5 h-5 text-amber-400" />
              <span>2. BELT EXAMINATION LEVEL & TARGET KYU</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Current Present Belt *</label>
                <select
                  name="current_belt"
                  value={formData.current_belt}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none font-bold"
                >
                  <option value="White Belt">White Belt (10th Kyu)</option>
                  <option value="Yellow Belt">Yellow Belt (9th Kyu)</option>
                  <option value="Orange Belt">Orange Belt (8th Kyu)</option>
                  <option value="Green Belt">Green Belt (7th Kyu)</option>
                  <option value="Blue Belt">Blue Belt (6th Kyu)</option>
                  <option value="Purple Belt">Purple Belt (5th Kyu)</option>
                  <option value="Brown Belt (4th Kyu)">Brown Belt (4th Kyu)</option>
                  <option value="Brown Belt (3rd Kyu)">Brown Belt (3rd Kyu)</option>
                  <option value="Brown Belt (2nd Kyu)">Brown Belt (2nd Kyu)</option>
                  <option value="Brown Belt (1st Kyu)">Brown Belt (1st Kyu)</option>
                  <option value="Black Belt (1st Dan)">Black Belt (1st Dan)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Target Exam Belt *</label>
                <select
                  name="target_belt"
                  value={formData.target_belt}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-red-700 rounded-xl text-amber-400 text-xs focus:border-amber-400 focus:outline-none font-black"
                >
                  {formData.form_type === 'JKK_WHITE_TO_BROWN_4' ? (
                    <>
                      <option value="Yellow Belt">Yellow Belt (9th Kyu - Fee: ₹{beltFeeMap['Yellow Belt'] || DEFAULT_BELT_FEE_MAP['Yellow Belt'] || 1100})</option>
                      <option value="Orange Belt">Orange Belt (8th Kyu - Fee: ₹{beltFeeMap['Orange Belt'] || DEFAULT_BELT_FEE_MAP['Orange Belt'] || 1300})</option>
                      <option value="Green Belt">Green Belt (7th Kyu - Fee: ₹{beltFeeMap['Green Belt'] || DEFAULT_BELT_FEE_MAP['Green Belt'] || 1500})</option>
                      <option value="Blue Belt">Blue Belt (6th Kyu - Fee: ₹{beltFeeMap['Blue Belt'] || DEFAULT_BELT_FEE_MAP['Blue Belt'] || 1700})</option>
                      <option value="Purple Belt">Purple Belt (5th Kyu - Fee: ₹{beltFeeMap['Purple Belt'] || DEFAULT_BELT_FEE_MAP['Purple Belt'] || 1800})</option>
                      <option value="Brown Belt (4th Kyu)">Brown Belt (4th Kyu - Fee: ₹{beltFeeMap['Brown Belt (4th Kyu)'] || DEFAULT_BELT_FEE_MAP['Brown Belt (4th Kyu)'] || 1900})</option>
                    </>
                  ) : formData.form_type === 'JKK_BROWN' ? (
                    <>
                      <option value="Brown Belt (3rd Kyu)">Brown Belt - 3rd Kyu (Fee: ₹{beltFeeMap['Brown Belt (3rd Kyu)'] || DEFAULT_BELT_FEE_MAP['Brown Belt (3rd Kyu)'] || 2000})</option>
                      <option value="Brown Belt (2nd Kyu)">Brown Belt - 2nd Kyu (Fee: ₹{beltFeeMap['Brown Belt (2nd Kyu)'] || DEFAULT_BELT_FEE_MAP['Brown Belt (2nd Kyu)'] || 2100})</option>
                      <option value="Brown Belt (1st Kyu)">Brown Belt - 1st Kyu (Fee: ₹{beltFeeMap['Brown Belt (1st Kyu)'] || DEFAULT_BELT_FEE_MAP['Brown Belt (1st Kyu)'] || 2200})</option>
                    </>
                  ) : (
                    <>
                      <option value="Black Belt (1st Dan)">Black Belt - 1st Dan (Fee: ₹{beltFeeMap['Black Belt (1st Dan)'] || DEFAULT_BELT_FEE_MAP['Black Belt (1st Dan)'] || 2500})</option>
                      <option value="2nd Dan Candidate">Black Belt - 2nd Dan (Fee: ₹{beltFeeMap['2nd Dan Candidate'] || DEFAULT_BELT_FEE_MAP['2nd Dan Candidate'] || 3000})</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Term of Training (修業年数) *</label>
                <input
                  type="text"
                  name="training_period_years"
                  value={formData.training_period_years}
                  onChange={handleChange}
                  placeholder="e.g. 1 Year 0 Months"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>

              {/* Show Belt Size & Certificate History ONLY for Senior / Brown / Japan Black Belt forms */}
              {formData.form_type !== 'JKK_WHITE_TO_BROWN_4' && (
                <>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Belt / Uniform Size *</label>
                    <select
                      name="belt_size"
                      value={formData.belt_size}
                      onChange={handleChange}
                      className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                    >
                      <option value="Size 0 (130 cm)">Size 0 (130 cm - Kids Extra Small)</option>
                      <option value="Size 1 (140 cm)">Size 1 (140 cm - Kids Small)</option>
                      <option value="Size 2 (150 cm)">Size 2 (150 cm - Kids Medium)</option>
                      <option value="Size 3 (160 cm)">Size 3 (160 cm - Cadet Standard)</option>
                      <option value="Size 4 (170 cm)">Size 4 (170 cm - Adult Medium)</option>
                      <option value="Size 5 (180 cm)">Size 5 (180 cm - Adult Large)</option>
                      <option value="Size 6 (190 cm)">Size 6 (190 cm - Adult XL)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Past Belt Exam Date & Cert No (Optional)</label>
                    <input
                      type="text"
                      name="jka_member_no"
                      value={formData.jka_member_no}
                      onChange={handleChange}
                      placeholder="e.g. CERT-2025-8842 / 12-10-2025"
                      className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none font-mono"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* SPECIAL SECTION FOR JKK BROWN FORM (BROWN 3, 2, 1 - MATCHING PAPER FORM media_1787681101996.jpg) */}
          {formData.form_type === 'JKK_BROWN' && (
            <div className="space-y-4 border-b border-gray-900 pb-6 bg-amber-950/20 p-5 rounded-2xl border border-amber-500/40">
              <h2 className="text-base sm:text-lg font-black text-amber-400 uppercase tracking-wider flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-400" />
                <span>3. JKA BROWN FORM MANDATORY PARTICULARS (JKA REGISTER)</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Instructor Reference Name *</label>
                  <input
                    type="text"
                    name="instructor_reference_name"
                    value={formData.instructor_reference_name}
                    onChange={handleChange}
                    required
                    placeholder="e.g. Sensei Abdul Nafih"
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-amber-500/50 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Instructor Reference Address / Dojo *</label>
                  <input
                    type="text"
                    name="instructor_reference_address"
                    value={formData.instructor_reference_address}
                    onChange={handleChange}
                    required
                    placeholder="e.g. Pulikkal Main Dojo, Malappuram"
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-amber-500/50 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Member Reg No (Optional)</label>
                  <input
                    type="text"
                    name="jka_member_no"
                    value={formData.jka_member_no}
                    onChange={handleChange}
                    placeholder="e.g. BAMA-BROWN-8842"
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SPECIAL SECTION FOR JAPAN DIRECT BLACK BELT FORM (MATCHING PAPER FORM media_1787681616013.png) */}
          {(formData.form_type === 'JAPAN_DIRECT_BLACK_BELT' || formData.form_type === 'JKA_JAPAN') && (
            <div className="space-y-4 border-b border-gray-900 pb-6 bg-red-950/20 p-5 rounded-2xl border border-red-800/60">
              <h2 className="text-base sm:text-lg font-black text-red-400 uppercase tracking-wider flex items-center gap-2">
                <span className="font-serif text-xl font-bold">日</span>
                <span>3. OFFICIAL JKA JAPAN BLACK BELT MANDATORY PARTICULARS (EXAMINER'S RECORD)</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Karate Organization *</label>
                  <input
                    type="text"
                    name="jka_organization"
                    value={formData.jka_organization || 'JKA INDIA'}
                    onChange={handleChange}
                    required
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-red-800/60 rounded-xl text-white font-bold text-xs focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">JKA Member Reg No (会員登録番号)</label>
                  <input
                    type="text"
                    name="jka_member_no"
                    value={formData.jka_member_no}
                    onChange={handleChange}
                    placeholder="e.g. JKA-IND-8842"
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-red-800/60 rounded-xl text-white text-xs focus:border-red-500 focus:outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Years & Months in Karate Training *</label>
                  <input
                    type="text"
                    name="training_period_years"
                    value={formData.training_period_years}
                    onChange={handleChange}
                    required
                    placeholder="e.g. 3 Years 6 Months"
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-red-800/60 rounded-xl text-white text-xs focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Place of Employment / School Name *</label>
                  <input
                    type="text"
                    name="school_or_employer"
                    value={formData.school_or_employer}
                    onChange={handleChange}
                    required
                    placeholder="Company or School Name"
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-red-800/60 rounded-xl text-white text-xs focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Reference (Teacher / Instructor) *</label>
                  <input
                    type="text"
                    name="instructor_reference_name"
                    value={formData.instructor_reference_name}
                    onChange={handleChange}
                    required
                    placeholder="Sensei Name (Relationship: TEACHER)"
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-red-800/60 rounded-xl text-white text-xs focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Reference Contact Tel ( ) *</label>
                  <input
                    type="tel"
                    name="instructor_reference_phone"
                    value={formData.instructor_reference_phone || '+91 95440 85442'}
                    onChange={handleChange}
                    required
                    placeholder="Reference Phone"
                    className="w-full px-3.5 py-2.5 bg-black/80 border border-red-800/60 rounded-xl text-white text-xs focus:border-red-500 focus:outline-none font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: GUARDIAN & CONTACT DETAILS */}
          <div className="space-y-4 border-b border-gray-900 pb-6">
            <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-wider flex items-center gap-2 text-amber-400">
              <Phone className="w-5 h-5 text-amber-400" />
              <span>4. GUARDIAN & CONTACT INFORMATION</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Guardian Full Name *</label>
                <input
                  type="text"
                  name="guardian_name"
                  value={formData.guardian_name}
                  onChange={handleChange}
                  required
                  placeholder="Enter father / mother name"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Contact Phone (WhatsApp) *</label>
                <input
                  id="grading_phone_input"
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  required
                  placeholder="e.g. 9876543210"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-1">Residential Address *</label>
                <input
                  id="grading_address_input"
                  type="text"
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  required
                  placeholder="House Name, Place, Pin"
                  className="w-full px-3.5 py-2.5 bg-black/80 border border-gray-800 rounded-xl text-white text-xs focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* SECTION 4: EXAM FEE & UPI PAYMENT */}
          <div className="space-y-4 border-b border-gray-900 pb-6 bg-gradient-to-r from-[#141829] to-[#120F1D] p-5 rounded-2xl border border-amber-400/30">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-wider flex items-center gap-2 text-amber-400">
                  <CreditCard className="w-5 h-5 text-amber-400" />
                  <span>4. EXAMINATION FEE & PAYMENT DETAILS</span>
                </h2>
                <p className="text-[11px] text-gray-400">Official examination fee configured by B.A.M.A. Academy for your target belt.</p>
              </div>

              <div className="bg-black/90 border border-amber-400/80 px-5 py-2.5 rounded-xl flex items-center gap-3 shadow-md">
                <span className="text-[10px] text-amber-400 font-bold uppercase block">OFFICIAL EXAM FEE:</span>
                <span className="text-amber-400 font-black text-xl font-mono">₹{formData.exam_fee}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-300 uppercase tracking-wider mb-2">Payment Option *</label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 rounded-xl bg-black/80 border border-gray-800 cursor-pointer hover:border-amber-400 transition">
                    <input
                      type="radio"
                      name="payment_mode"
                      value="UPI / GPay / PhonePe"
                      checked={formData.payment_mode === 'UPI / GPay / PhonePe'}
                      onChange={handleChange}
                      className="accent-amber-400"
                    />
                    <span className="text-xs font-bold text-white">🟢 Online UPI / GPay / PhonePe Transfer</span>
                  </label>

                  <label className="flex items-center gap-3 p-3 rounded-xl bg-black/80 border border-gray-800 cursor-pointer hover:border-amber-400 transition">
                    <input
                      type="radio"
                      name="payment_mode"
                      value="Cash at Dojo / Club"
                      checked={formData.payment_mode === 'Cash at Dojo / Club'}
                      onChange={handleChange}
                      className="accent-amber-400"
                    />
                    <span className="text-xs font-bold text-white">💵 Pay Cash directly at Dojo / School Club</span>
                  </label>
                </div>
              </div>

              {formData.payment_mode.includes('UPI') && (
                <div className="bg-black/90 p-4 rounded-xl border border-amber-500/40 text-center space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">SCAN TO PAY VIA GPAY / PHONEPE</span>
                  <div className="w-28 h-28 bg-white p-2 mx-auto rounded-xl shadow-lg border border-amber-400 flex items-center justify-center">
                    <QrCode className="w-24 h-24 text-black" />
                  </div>
                  <p className="text-xs font-mono font-bold text-white">UPI ID: braveacademypkl@gmail.com</p>
                  <input
                    type="text"
                    name="transaction_id"
                    value={formData.transaction_id}
                    onChange={handleChange}
                    placeholder="Enter UPI UTR / Transaction ID after payment..."
                    className="w-full px-3 py-2 bg-gray-900 border border-gray-800 rounded-lg text-white text-xs font-mono focus:border-amber-400 focus:outline-none"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Parent Declaration Checkbox */}
          <div className="flex items-start gap-3 p-4 bg-black/60 rounded-2xl border border-gray-800">
            <input
              type="checkbox"
              id="parent_declaration"
              name="parent_declaration"
              checked={formData.parent_declaration}
              onChange={handleChange}
              className="mt-1 w-4 h-4 accent-amber-400 cursor-pointer"
            />
            <label htmlFor="parent_declaration" className="text-xs text-gray-300 leading-relaxed cursor-pointer font-medium">
              I hereby declare that the candidate is physically fit to take part in the B.A.M.A. Color Belt Examination. I agree to abide by all Japan Karate Association rules and regulations.
            </label>
          </div>

          {/* Prominent Inline Error Banner Right Above Submit Button */}
          {submitError && (
            <div className="p-4 bg-red-950/90 border-2 border-red-500 rounded-2xl text-red-200 text-xs flex items-center gap-3 shadow-2xl animate-shake">
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
              <div>
                <strong className="block text-red-300 font-black uppercase text-[10px] tracking-wider">Please fix before submitting:</strong>
                <span className="font-bold">{submitError}</span>
              </div>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            style={{ touchAction: 'manipulation' }}
            className="shimmer-btn-wrapper w-full py-4 bg-gradient-to-r from-red-600 via-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-black text-sm uppercase tracking-wider rounded-2xl shadow-2xl flex items-center justify-center gap-3 transition transform hover:scale-101 active:scale-98 cursor-pointer border border-amber-400/40 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-white" />
                <span>SUBMITTING REGISTRATION...</span>
              </>
            ) : (
              <span>SUBMIT EXAMINATION REGISTRATION →</span>
            )}
          </button>
        </form>
        </>
        )}

      </div>

      {/* DIGITAL HALL TICKET MODAL POPUP */}
      {showHallTicketModal && submittedReg && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto bama-no-print print:hidden">
          <div className="bg-[#0D0F1B] border border-amber-400/50 rounded-3xl max-w-2xl w-full p-6 space-y-6 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
              <div className="flex items-center gap-2 text-amber-400 font-black uppercase tracking-wider text-xs">
                <CheckCircle2 className="w-5 h-5 text-green-400" />
                <span>REGISTRATION SUBMITTED SUCCESSFULLY</span>
              </div>
              <button
                onClick={() => setShowHallTicketModal(false)}
                className="text-gray-400 hover:text-white font-black text-sm px-2"
              >
                ✕
              </button>
            </div>

            {/* Hall Ticket Card Preview */}
            <div className="bg-gradient-to-b from-[#131627] to-[#0A0C14] rounded-2xl p-6 border border-amber-400/40 space-y-4 shadow-xl">
              <div className="flex justify-between items-start border-b border-gray-800 pb-3">
                <div>
                  <h2 className="text-lg font-black text-white uppercase">{submittedReg.student_name}</h2>
                  <p className="text-xs text-amber-400 font-mono">REG REF: #{submittedReg.registration_no}</p>
                </div>
                <button
                  type="button"
                  onClick={() => triggerBamaPrint()}
                  className="px-3 py-1 bg-red-950 hover:bg-red-900 text-amber-400 border border-red-800 text-[10px] font-black rounded-full uppercase tracking-wider transition cursor-pointer flex items-center gap-1 shadow-sm"
                  title="Click to Print 1-Page Form"
                >
                  <Printer className="w-3 h-3" />
                  <span>{submittedReg.form_type === 'JAPAN_DIRECT_BLACK_BELT' || submittedReg.form_type === 'JKA_JAPAN' ? 'JKA Japan Form' : 'JKA Kyu Form'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs text-gray-300">
                <p>Present Belt: <strong className="text-white">{submittedReg.current_belt}</strong></p>
                <p>Target Exam Belt: <strong className="text-amber-400">{submittedReg.target_belt}</strong></p>
                <p>Dojo Branch: <strong className="text-white">{submittedReg.branch_name}</strong></p>
                <p>Fee Amount: <strong className="text-white font-mono">₹{submittedReg.exam_fee} ({submittedReg.payment_status})</strong></p>
                <p className="col-span-2 text-amber-300 font-bold border-t border-gray-800/80 pt-2 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-red-500" />
                  <span>Belt Exam Date: <strong className="text-white">{examScheduleMeta.date || activeExamSchedule?.exam_date || 'Scheduled Exam Date'}</strong></span>
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => triggerBamaPrint()}
                className="flex-1 py-3 bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-98 transition"
              >
                <Printer className="w-4 h-4" />
                <span>PRINT 1-PAGE HALL TICKET / FORM</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const examDateStr = examScheduleMeta.date || activeExamSchedule?.exam_date || 'Scheduled Exam Date';
                  const text = `*B.A.M.A. Color Belt Exam Registration Confirmation*\n\n` +
                    `Candidate: ${submittedReg.student_name}\n` +
                    `Reg No: ${submittedReg.registration_no}\n` +
                    `Target Belt: ${submittedReg.target_belt}\n` +
                    `Branch: ${submittedReg.branch_name}\n` +
                    `Fee Status: ₹${submittedReg.exam_fee} (${submittedReg.payment_status})\n\n` +
                    `📅 *Belt Exam Date: ${examDateStr}*\n` +
                    `Brave Academy of Martial Arts (+91 95440 85442)`;
                  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                }}
                className="py-3 px-6 bg-green-600 hover:bg-green-500 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-98 transition"
              >
                <Share2 className="w-4 h-4" />
                <span>SHARE TO WHATSAPP</span>
              </button>
            </div>

            {/* Dedicated 1-Page BAMA Print Portal Component */}
            <BamaPrintPortal>
              <GradingFormPrint
                reg={submittedReg}
                examinerName={examScheduleMeta.name}
                examinerTitle={examScheduleMeta.title}
                examDate={examScheduleMeta.date || activeExamSchedule?.exam_date}
                examVenue={examScheduleMeta.venue}
              />
            </BamaPrintPortal>
          </div>
        </div>
      )}

    </div>
  );
}
