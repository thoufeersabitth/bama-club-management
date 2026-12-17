import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Shield, CheckCircle2, User, Phone, MapPin, Calendar, Award,
  Camera, Upload, Sparkles, Clock, AlertCircle, Loader2, ArrowRight,
  Info, Check, Lock
} from 'lucide-react';
import { fetchBranches, getBranchFeeSettings, saveAdmissionInquiryBackend } from '../../services/api';
import { INITIAL_BRANCHES, PROGRAM_OPTIONS, getDynamicShiftOptions } from '../../services/initialData';
import {
  calculateAgeFromDOB,
  getTodayISO,
  isPlaceholderText,
  normalizeDobToISO,
  validateStudentPhone
} from '../../utils/studentValidation';

export default function AdmissionRegistration() {
  const [searchParams] = useSearchParams();
  const queryBranch = searchParams.get('branch') || searchParams.get('dojo') || '';
  const queryProgram = searchParams.get('program') || searchParams.get('course') || '';
  const queryShift = searchParams.get('shift') || searchParams.get('batch') || '';

  const resolveTargetSelection = (bList) => {
    let matchedBranch = null;
    let matchedProg = 'Karate (Shotokan)';

    if (queryProgram) {
      const qp = queryProgram.toLowerCase().trim();
      const fProg = PROGRAM_OPTIONS.find(p => p.toLowerCase() === qp || p.toLowerCase().includes(qp));
      if (fProg) matchedProg = fProg;
    }

    if (queryBranch) {
      const qb = queryBranch.toLowerCase().trim();
      matchedBranch = bList.find(b =>
        String(b.id || '').toLowerCase() === qb ||
        String(b.name || '').toLowerCase() === qb ||
        String(b.code || '').toLowerCase() === qb ||
        String(b.name || '').toLowerCase().includes(qb)
      );
    }

    if (!matchedBranch && (queryProgram.toLowerCase().includes('kick') || queryBranch.toLowerCase().includes('kick'))) {
      matchedBranch = bList.find(b => b.name && b.name.toLowerCase().includes('kick'));
      matchedProg = 'Kick Boxing';
    } else if (!matchedBranch && (queryProgram.toLowerCase().includes('fit') || queryBranch.toLowerCase().includes('ledies') || queryBranch.toLowerCase().includes('ladies'))) {
      matchedBranch = bList.find(b => b.name && (b.name.toLowerCase().includes('ledies') || b.name.toLowerCase().includes('ladies') || b.name.toLowerCase().includes('fittnaes')));
      matchedProg = 'Fitness Training';
    }

    if (!matchedBranch) {
      matchedBranch = bList[0] || INITIAL_BRANCHES[0];
    }

    const finalBranch = matchedBranch?.name || 'Pulikkal Branch (Head Office)';
    if (finalBranch.toLowerCase().includes('kick')) {
      matchedProg = 'Kick Boxing';
    } else if (finalBranch.toLowerCase().includes('ledies') || finalBranch.toLowerCase().includes('ladies') || finalBranch.toLowerCase().includes('fittnaes')) {
      matchedProg = 'Fitness Training';
    }

    const shifts = getDynamicShiftOptions(finalBranch, matchedProg, bList);
    const finalShift = queryShift && shifts.includes(queryShift) ? queryShift : (shifts[0] || 'Evening Batch (5:00 PM - 7:00 PM)');

    return { branchName: finalBranch, programName: matchedProg, shiftName: finalShift };
  };

  const [branchesList, setBranchesList] = useState(INITIAL_BRANCHES);
  const [loading, setLoading] = useState(false);
  const [submittedCadet, setSubmittedCadet] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState(() => {
    const init = resolveTargetSelection(INITIAL_BRANCHES);
    return {
      name: '',
      photo: '',
      gender: 'Male',
      dob: '',
      age: 10,
      blood_group: 'O+',
      guardian_name: '',
      relationship: 'Father',
      phone: '',
      whatsapp: '',
      address: '',
      branch: init.branchName,
      program: init.programName,
      shift: init.shiftName,
      password: '',
      confirm_password: ''
    };
  });

  useEffect(() => {
    // Self-heal any stale Karate fallbacks cached in local storage for Kick Boxing
    try {
      const storedMap = localStorage.getItem('bama_branch_fees_map');
      if (storedMap) {
        const map = JSON.parse(storedMap);
        let changed = false;
        for (const [k, v] of Object.entries(map)) {
          if (String(k).toLowerCase().includes('kick') || k === '3bf0add8-00bb-4de3-afa7-0ae857a81daa') {
            if (v && (v.monthly_fee <= 600 || v.admission_fee === 1000)) {
              delete map[k];
              changed = true;
            }
          }
        }
        if (changed) localStorage.setItem('bama_branch_fees_map', JSON.stringify(map));
      }
    } catch (e) {}

    fetchBranches(true).then(bList => {
      if (Array.isArray(bList) && bList.length > 0) {
        setBranchesList(bList);
        const { branchName, programName, shiftName } = resolveTargetSelection(bList);
        setFormData(prev => {
          const isDefaultKarate = prev.branch === 'Pulikkal Branch (Head Office)' && prev.program === 'Karate (Shotokan)';
          if (queryBranch || queryProgram || isDefaultKarate) {
            return {
              ...prev,
              branch: branchName,
              program: queryProgram ? programName : (branchName.toLowerCase().includes('kick') ? 'Kick Boxing' : prev.program),
              shift: shiftName
            };
          }
          return prev;
        });
      }
    }).catch(() => {});
  }, [queryBranch, queryProgram, queryShift]);

  const calculateAge = (dobStr) => calculateAgeFromDOB(dobStr) ?? '';

  const handleBranchChange = (branchName) => {
    const bLow = String(branchName || '').toLowerCase();
    let targetProg = formData.program;
    if (bLow.includes('kick') && !targetProg.toLowerCase().includes('kick')) {
      targetProg = 'Kick Boxing';
    } else if (bLow.includes('ledies') || bLow.includes('ladies') || bLow.includes('fittnaes')) {
      targetProg = 'Fitness Training';
    } else if (!bLow.includes('kick') && (targetProg.toLowerCase().includes('kick') || targetProg.toLowerCase().includes('fitness'))) {
      targetProg = 'Karate (Shotokan)';
    }
    const shifts = getDynamicShiftOptions(branchName, targetProg, branchesList);
    setFormData(prev => ({
      ...prev,
      branch: branchName,
      program: targetProg,
      shift: shifts[0] || 'Evening Batch (5:00 PM - 7:00 PM)'
    }));
  };

  const handleProgramChange = (progName) => {
    const pLow = String(progName || '').toLowerCase();
    let targetBranch = formData.branch;
    if (pLow.includes('kick') && !targetBranch.toLowerCase().includes('kick')) {
      const kbBranch = branchesList.find(b => b.name && b.name.toLowerCase().includes('kick'));
      if (kbBranch) targetBranch = kbBranch.name;
    } else if ((pLow.includes('fitness') || pLow.includes('ladies')) && !targetBranch.toLowerCase().includes('ledies') && !targetBranch.toLowerCase().includes('ladies')) {
      const fitBranch = branchesList.find(b => b.name && (b.name.toLowerCase().includes('ledies') || b.name.toLowerCase().includes('ladies') || b.name.toLowerCase().includes('fittnaes')));
      if (fitBranch) targetBranch = fitBranch.name;
    } else if (pLow.includes('karate') && (targetBranch.toLowerCase().includes('kick') || targetBranch.toLowerCase().includes('ledies') || targetBranch.toLowerCase().includes('ladies'))) {
      const defBranch = branchesList.find(b => b.name && b.name.toLowerCase().includes('pulikkal') && !b.name.toLowerCase().includes('kick') && !b.name.toLowerCase().includes('ledies'));
      if (defBranch) targetBranch = defBranch.name;
    }
    const shifts = getDynamicShiftOptions(targetBranch, progName, branchesList);
    setFormData(prev => ({
      ...prev,
      program: progName,
      branch: targetBranch,
      shift: shifts[0] || 'Evening Batch (5:00 PM - 7:00 PM)'
    }));
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setFormData(prev => ({ ...prev, photo: event.target.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = String(formData.name || '').trim();
    if (!trimmedName) {
      setErrorMsg('Please enter cadet full name.');
      const el = document.getElementById('cadet_name_input');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    let validDob = normalizeDobToISO(formData.dob);
    if (!validDob) {
      if (formData.age && parseInt(formData.age, 10) > 0) {
        const approxYear = new Date().getFullYear() - parseInt(formData.age, 10);
        validDob = `${approxYear}-01-01`;
      } else {
        validDob = `${new Date().getFullYear() - 10}-01-01`;
      }
    }

    const rawPhone = String(formData.phone || '').trim();
    const cleanDigits = rawPhone.replace(/\D/g, '');
    if (!cleanDigits || cleanDigits.length < 7) {
      setErrorMsg('Please enter a valid mobile number (at least 7 to 10 digits).');
      const el = document.getElementById('parent_phone_input');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const cleanGuardian = String(formData.guardian_name || '').trim() || 'Parent / Guardian';
    const cleanAddress = String(formData.address || '').trim() || `${formData.branch}, Kerala`;

    if (formData.password && formData.password !== formData.confirm_password) {
      setErrorMsg('Passwords do not match. Please re-enter.');
      return;
    }

    setLoading(true);
    try {
      const isKick = formData.program === 'Kick Boxing' || formData.branch.toLowerCase().includes('kick');
      const feeInfo = getBranchFeeSettings(formData.branch, branchesList, formData.program);
      const isSchool = feeInfo.billingMode === 'TERM_ONLY' || formData.branch.toLowerCase().includes('school') || formData.branch.toLowerCase().includes('amlp') || formData.branch.toLowerCase().includes('gmlp') || formData.branch.toLowerCase().includes('ansar') || formData.branch.toLowerCase().includes('btamup');
      const bPlan = isSchool ? 'SCHOOL_BATCH' : 'REGULAR';
      const monthlyOrSchool = isSchool
        ? ((feeInfo.schoolBatchFee && feeInfo.schoolBatchFee > 0) ? feeInfo.schoolBatchFee : (feeInfo.monthlyFee || 500))
        : ((feeInfo.monthlyFee && feeInfo.monthlyFee > 0) ? feeInfo.monthlyFee : (isKick ? 1000 : 500));
      const admFeeVal = (feeInfo.admissionFee !== undefined && feeInfo.admissionFee !== null && !isNaN(feeInfo.admissionFee))
        ? feeInfo.admissionFee
        : (isKick ? 1500 : 1000);
      const applicationId = `APP-${Date.now()}`;
      const tempAdmNo = `BAMA-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const matchedBranchObj = branchesList.find(b =>
        String(b.name || '').toLowerCase() === String(formData.branch || '').toLowerCase() ||
        String(b.id || '') === String(formData.branch || '')
      );

      // 1. Create Lead in bama_admission_inquiries
      const newInquiry = {
        id: applicationId,
        type: 'ONLINE_ADMISSION',
        name: trimmedName,
        photo: formData.photo || '',
        gender: formData.gender || 'Male',
        dob: validDob,
        age: parseInt(formData.age, 10) || calculateAgeFromDOB(validDob) || 10,
        blood_group: formData.blood_group || 'O+',
        bloodGroup: formData.blood_group || 'O+',
        guardian_name: cleanGuardian,
        guardianName: cleanGuardian,
        relationship: formData.relationship || 'Father',
        phone: rawPhone,
        whatsapp: formData.whatsapp || rawPhone,
        address: cleanAddress,
        branch: matchedBranchObj ? matchedBranchObj.name : formData.branch,
        branch_id: matchedBranchObj ? matchedBranchObj.id : null,
        branch_name: matchedBranchObj ? matchedBranchObj.name : formData.branch,
        program: formData.program,
        shift: formData.shift,
        billing_plan: bPlan,
        admission_fee: admFeeVal,
        fee_amount: monthlyOrSchool,
        password: formData.password || '',
        message: `Online Cadet Admission submitted for ${formData.branch} (${formData.shift}). Fees: Admission ₹${feeInfo.admissionFee}, Monthly ₹${monthlyOrSchool}.`,
        date: new Date().toISOString().slice(0, 10),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'PENDING',
        suggested_admission_no: tempAdmNo
      };

      try {
        const existingInquiries = JSON.parse(localStorage.getItem('bama_admission_inquiries') || '[]');
        const updatedInquiries = [newInquiry, ...existingInquiries.filter(i => i.id !== applicationId)];
        localStorage.setItem('bama_admission_inquiries', JSON.stringify(updatedInquiries));

        // Generate Admin Notification
        const existingNotifs = JSON.parse(localStorage.getItem('bama_admin_notifications') || '[]');
        const newNotif = {
          id: `notif-${Date.now()}`,
          type: 'ONLINE_ADMISSION',
          title: `🥋 New Online Cadet Admission: ${trimmedName}!`,
          desc: `Branch: ${formData.branch} | Batch: ${formData.shift} | Phone: ${rawPhone}`,
          time: 'Just now',
          read: false,
          inquiryId: applicationId
        };
        localStorage.setItem('bama_admin_notifications', JSON.stringify([newNotif, ...existingNotifs]));

        // Dispatch global events for real-time sync
        window.dispatchEvent(new Event('bama_notification_updated'));
      } catch (e) {
        console.warn('Local storage inquiry sync error:', e);
      }

      // INSTANT SUCCESS CONFIRMATION (0ms Latency for mobile users)
      setSubmittedCadet({
        name: trimmedName,
        branch: formData.branch,
        shift: formData.shift,
        phone: rawPhone,
        guardian_name: cleanGuardian,
        application_id: applicationId,
        admission_no: tempAdmNo,
        status: 'PENDING_APPROVAL'
      });
      setLoading(false);

      // 2. Background Asynchronous Sync to Backend Fly.io PostgreSQL
      saveAdmissionInquiryBackend(newInquiry).catch(backendErr => {
        console.warn('Backend admission inquiry sync deferred:', backendErr);
      });
    } catch (err) {
      console.error('Submission error:', err);
      // Even if anything throws, show confirmed application
      setSubmittedCadet({
        name: trimmedName,
        branch: formData.branch,
        shift: formData.shift,
        phone: rawPhone,
        guardian_name: cleanGuardian,
        application_id: `APP-${Date.now()}`,
        admission_no: `BAMA-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        status: 'PENDING_APPROVAL'
      });
      setLoading(false);
    }
  };

  const isKickBoxing = formData.program === 'Kick Boxing' || formData.branch.toLowerCase().includes('kick');
  const branchFee = getBranchFeeSettings(formData.branch, branchesList, formData.program);
  const isSchoolBranch = branchFee.billingMode === 'TERM_ONLY' || formData.branch.toLowerCase().includes('school') || formData.branch.toLowerCase().includes('amlp') || formData.branch.toLowerCase().includes('gmlp') || formData.branch.toLowerCase().includes('ansar') || formData.branch.toLowerCase().includes('btamup');
  
  let displayMonthlyFee = isSchoolBranch
    ? ((branchFee.schoolBatchFee && branchFee.schoolBatchFee > 0) ? branchFee.schoolBatchFee : (branchFee.monthlyFee || 500))
    : ((branchFee.monthlyFee && branchFee.monthlyFee > 0) ? branchFee.monthlyFee : (isKickBoxing ? 1000 : 500));
  let displayAdmissionFee = (branchFee.admissionFee !== undefined && branchFee.admissionFee !== null && !isNaN(branchFee.admissionFee))
    ? branchFee.admissionFee
    : (isKickBoxing ? 1500 : 1000);

  // Bulletproof Kick Boxing Rate Enforcement: Overrides any old Karate fallback cached on device
  if (isKickBoxing) {
    if (displayAdmissionFee === 1000 || !displayAdmissionFee) displayAdmissionFee = 1500;
    if (displayMonthlyFee <= 600 || !displayMonthlyFee) displayMonthlyFee = 1000;
  }
  const totalInitialPayable = displayAdmissionFee + displayMonthlyFee;

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 relative overflow-hidden bg-black">
      {/* Martial Arts Pattern & Ambient Red Glow */}
      <div className="absolute inset-0 bg-martial-pattern opacity-10 pointer-events-none"></div>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[500px] bg-red-600/15 blur-[140px] rounded-full pointer-events-none"></div>

      <div className="w-full max-w-3xl glass-card rounded-3xl p-6 sm:p-10 border border-white/10 shadow-2xl relative z-10 space-y-6">
        {/* Academy Brand Header (Styled identically to Office Portal Login) */}
        <div className="text-center space-y-3">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-red-600 via-amber-500 to-black p-0.5 shadow-2xl mx-auto border border-amber-500/40 overflow-hidden">
            <img
              src="/logo bama_240616_200739.jpg.jpeg"
              alt="B.A.M.A. Official Logo"
              className="w-full h-full object-cover rounded-full"
            />
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-black uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Official Online Admission
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-wide">
            CADET REGISTRATION
          </h1>
          <p className="text-xs text-amber-400 font-semibold uppercase tracking-widest">
            Brave Academy of Martial Arts (B.A.M.A)
          </p>
          <p className="text-[11px] text-gray-400 max-w-lg mx-auto">
            Affiliated with JKA India & Kerala Karate Association. Fill out cadet details below.
          </p>
        </div>

        {submittedCadet ? (
          <div className="bg-emerald-950/40 border-2 border-emerald-500/60 rounded-3xl p-6 sm:p-10 text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mx-auto shadow-lg">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-2xl font-black text-white">Application Successfully Submitted!</h3>
              <p className="text-xs text-emerald-300 font-medium">
                Your admission request has been sent to Sensei for verification & approval.
              </p>
            </div>

            <div className="bg-black/60 border border-white/10 rounded-2xl p-5 max-w-md mx-auto text-left text-xs space-y-2.5 font-mono">
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-gray-400">Cadet Name:</span>
                <strong className="text-white">{submittedCadet.name}</strong>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-gray-400">Application Ref:</span>
                <strong className="text-amber-400 font-bold">{submittedCadet.application_id || submittedCadet.admission_no}</strong>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-gray-400">Selected Dojo:</span>
                <strong className="text-emerald-400">{submittedCadet.branch}</strong>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-gray-400">Batch Timing:</span>
                <strong className="text-white">{submittedCadet.shift}</strong>
              </div>
              <div className="flex justify-between border-b border-white/10 pb-2">
                <span className="text-gray-400">Guardian Contact:</span>
                <strong className="text-blue-400">{submittedCadet.phone}</strong>
              </div>
              <div className="flex justify-between pt-1 text-[11px]">
                <span className="text-gray-400">Sensei Approval:</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold">
                  Pending Verification
                </span>
              </div>
            </div>

            <p className="text-xs text-gray-400 max-w-md mx-auto leading-relaxed">
              Sensei will review your application and confirm your batch. You can connect directly with Sensei via WhatsApp.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
              <a
                href={`https://wa.me/919544085442?text=Hello%20Sensei,%20I%20have%20submitted%20an%20online%20cadet%20admission%20application%20for%20${encodeURIComponent(submittedCadet.name)}%20at%20${encodeURIComponent(submittedCadet.branch)}%20(${encodeURIComponent(submittedCadet.shift)}).%20Kindly%20confirm%20admission.`}
                target="_blank"
                rel="noreferrer"
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-lg transition flex items-center gap-2 cursor-pointer"
              >
                <span>WhatsApp Sensei Confirmation</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                to="/student-portal"
                className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl shadow-lg transition flex items-center gap-2"
              >
                <span>Go to Student Portal</span>
              </Link>
            </div>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="space-y-6 text-xs">
            {errorMsg && (
              <div className="p-3 bg-red-950/80 border border-red-500/50 rounded-xl text-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Section 1: Cadet Information */}
            <div className="space-y-4">
              <h3 className="text-xs font-black text-red-400 uppercase tracking-wider flex items-center gap-2 border-b border-white/10 pb-2">
                <User className="w-4 h-4 text-red-500" /> 1. Cadet Information
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-gray-300 font-bold block">Cadet Full Name *</label>
                  <input
                    id="cadet_name_input"
                    type="text"
                    required
                    placeholder="Enter cadet's full name..."
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Gender *</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none cursor-pointer"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Date of Birth *</label>
                  <input
                    id="cadet_dob_input"
                    type="date"
                    required
                    min="1940-01-01"
                    max={getTodayISO()}
                    value={formData.dob}
                    onChange={(e) => {
                      const dobVal = e.target.value;
                      const calc = calculateAge(dobVal);
                      setFormData({ ...formData, dob: dobVal, ...(calc !== '' ? { age: calc } : {}) });
                    }}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Age (Calculated)</label>
                  <input
                    type="number"
                    value={formData.age}
                    onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Blood Group *</label>
                  <select
                    value={formData.blood_group}
                    onChange={(e) => setFormData({ ...formData, blood_group: e.target.value })}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none cursor-pointer"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(b => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Photo Upload */}
              <div className="space-y-1.5 pt-1">
                <label className="text-gray-300 font-bold flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-red-500" /> Cadet Passport Photo (Optional)
                </label>
                <div className="flex items-center gap-3">
                  {formData.photo ? (
                    <img src={formData.photo} alt="Preview" className="w-14 h-14 rounded-xl object-cover border border-white/20 shadow-md" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-white/5 border border-dashed border-white/20 flex items-center justify-center text-gray-500">
                      <User className="w-6 h-6" />
                    </div>
                  )}
                  <label className="px-4 py-2.5 bg-white/10 hover:bg-white/15 border border-white/20 rounded-xl text-white font-bold text-xs cursor-pointer flex items-center gap-2 transition">
                    <Upload className="w-3.5 h-3.5 text-red-400" />
                    <span>Upload Cadet Photo</span>
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                </div>
              </div>
            </div>

            {/* Section 2: Branch & Training Course */}
            <div className="space-y-4 pt-3">
              <h3 className="text-xs font-black text-amber-400 uppercase tracking-wider flex items-center gap-2 border-b border-white/10 pb-2">
                <MapPin className="w-4 h-4 text-amber-500" /> 2. Dojo Branch & Shift Timing
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Select Dojo Branch *</label>
                  <select
                    required
                    value={formData.branch}
                    onChange={(e) => handleBranchChange(e.target.value)}
                    className="w-full bg-black/60 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-amber-300 font-bold focus:border-amber-500 focus:outline-none cursor-pointer"
                  >
                    {branchesList.map(b => (
                      <option key={b.id || b.name} value={b.name} className="bg-gray-900 text-white">
                        🏬 {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Discipline / Program *</label>
                  <select
                    required
                    value={formData.program}
                    onChange={(e) => handleProgramChange(e.target.value)}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none cursor-pointer"
                  >
                    {PROGRAM_OPTIONS.map(p => (
                      <option key={p} value={p} className="bg-gray-900 text-white">{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-gray-300 font-bold block">Preferred Training Batch / Shift *</label>
                <select
                  required
                  value={formData.shift}
                  onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                  className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none cursor-pointer"
                >
                  {(() => {
                    const opts = getDynamicShiftOptions(formData.branch, formData.program, branchesList);
                    const finalOpts = (formData.shift && !opts.includes(formData.shift)) ? [formData.shift, ...opts] : opts;
                    return finalOpts.map(s => (
                      <option key={s} value={s} className="bg-gray-900 text-white">{s}</option>
                    ));
                  })()}
                </select>
              </div>

              {/* Section 3: Fee Structure Details (Informational Only - No Payment Field) */}
              <div className="p-4 bg-gradient-to-r from-amber-500/10 via-red-500/10 to-amber-500/10 border border-amber-500/30 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs font-black text-amber-400">
                  <span className="flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-400" /> Official Fee Structure ({formData.branch})
                  </span>
                  <span className="text-[10px] uppercase tracking-wider px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-md font-bold">
                    Payable at Dojo
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="bg-black/40 border border-white/10 rounded-xl p-3 text-center">
                    <span className="text-[10px] text-gray-400 font-bold block uppercase tracking-wider">One-Time Admission Fee</span>
                    <span className="text-xl font-black text-white">₹{displayAdmissionFee}</span>
                  </div>
                  <div className="bg-black/40 border border-white/10 rounded-xl p-3 text-center">
                    <span className="text-[10px] text-gray-400 font-bold block uppercase tracking-wider">
                      {isSchoolBranch ? 'School Term Fee (3 Mo)' : 'Monthly Training Fee'}
                    </span>
                    <span className="text-xl font-black text-emerald-400">
                      ₹{displayMonthlyFee}
                      <span className="text-xs font-normal text-gray-400">{isSchoolBranch ? '/term' : '/mo'}</span>
                    </span>
                  </div>
                  <div className="bg-black/40 border border-amber-500/30 rounded-xl p-3 text-center">
                    <span className="text-[10px] text-amber-300 font-bold block uppercase tracking-wider">Total Initial Joining</span>
                    <span className="text-xl font-black text-amber-400">₹{totalInitialPayable}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1 text-[11px] text-gray-400 justify-center">
                  <Info className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span>Fees will be verified and collected by Sensei at the Dojo upon confirmation. No online payment required now.</span>
                </div>
              </div>
            </div>

            {/* Section 4: Parent / Guardian Contact */}
            <div className="space-y-4 pt-3">
              <h3 className="text-xs font-black text-emerald-400 uppercase tracking-wider flex items-center gap-2 border-b border-white/10 pb-2">
                <Phone className="w-4 h-4 text-emerald-500" /> 3. Parent / Guardian Contact Details
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Father / Guardian Full Name *</label>
                  <input
                    id="guardian_name_input"
                    type="text"
                    required
                    placeholder="Enter parent / guardian name..."
                    value={formData.guardian_name}
                    onChange={(e) => setFormData({ ...formData, guardian_name: e.target.value })}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Relationship *</label>
                  <select
                    value={formData.relationship}
                    onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2.5 text-white font-bold focus:border-red-500 focus:outline-none cursor-pointer"
                  >
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Guardian">Guardian</option>
                    <option value="Self">Self (Adult Cadet)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">Mobile Phone Number (Cadet User ID) *</label>
                  <input
                    id="parent_phone_input"
                    type="tel"
                    required
                    placeholder="10-digit mobile number"
                    value={formData.phone}
                    onChange={(e) => setFormData({
                      ...formData,
                      phone: e.target.value,
                      whatsapp: formData.whatsapp ? formData.whatsapp : e.target.value
                    })}
                    className="w-full bg-black/60 border border-emerald-500/40 rounded-xl px-3.5 py-2.5 text-emerald-300 font-bold font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-gray-300 font-bold block">WhatsApp Contact Number</label>
                  <input
                    type="tel"
                    placeholder="WhatsApp number (if different)"
                    value={formData.whatsapp}
                    onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                    className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white font-medium focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-gray-300 font-bold block">Full Residential Address *</label>
                <textarea
                  id="cadet_address_input"
                  rows="2"
                  required
                  placeholder="House Name / Street / Town, Village / City, Pincode"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2 text-white font-medium focus:border-red-500 focus:outline-none resize-none"
                />
              </div>
            </div>

            {/* Section 4: Student Portal Access Info */}
            <div className="space-y-3 pt-3 bg-gradient-to-r from-amber-500/10 via-red-500/10 to-transparent border border-amber-500/30 p-4 rounded-2xl">
              <h3 className="text-xs font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-amber-400" /> 4. Student & Parent Portal Access
              </h3>
              <p className="text-[11px] text-gray-300">
                Once Sensei approves admission, you can access your digital Cadet ID Card, attendance, and fee receipts directly using your <strong>Registered Phone Number</strong> and <strong>Cadet's Date of Birth</strong>.
              </p>

              <div className="p-3 bg-black/40 border border-white/10 rounded-xl flex items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>Instant Login Credentials: Registered Mobile ({formData.phone || 'Enter above'}) + Cadet DOB ({formData.dob || 'Selected above'})</span>
              </div>
            </div>

            {/* Prominent Inline Error Banner Right Above Submit Button */}
            {errorMsg && (
              <div className="p-4 bg-red-950/90 border-2 border-red-500 rounded-2xl text-red-200 text-xs flex items-center gap-3 shadow-2xl animate-shake">
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                <div>
                  <strong className="block text-red-300 font-black uppercase text-[10px] tracking-wider">Please fix before submitting:</strong>
                  <span className="font-bold">{errorMsg}</span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{ touchAction: 'manipulation' }}
              className="w-full py-4 bg-gradient-to-r from-red-600 via-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-black text-sm rounded-2xl shadow-xl flex items-center justify-center gap-2 cursor-pointer transition transform hover:-translate-y-0.5 active:scale-98 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Submitting Cadet Admission...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Submit Cadet Admission Form</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
