import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Users, Search, Filter, Plus, QrCode, Edit, Eye, Trash2,
  X, Check, Shield, Award, MapPin, Phone, Mail, FileText,
  Calendar, CreditCard, MessageSquare, UserCheck, Upload, Camera, Image as ImageIcon,
  AlertTriangle, RefreshCw, Scissors, Sparkles, Settings, ZoomIn, Move, Send, Copy, CheckCircle2,
  DollarSign, AlertCircle, Clock, Printer, Briefcase, Heart, Droplet, User, Download, Loader2, FileSpreadsheet, Building2
} from 'lucide-react';
import { fetchStudents, invalidateStudentsCache, getStoredStudents, createStudent, updateStudent, deleteStudent, saveStoredStudents, getGlobalFeeSettings, saveGlobalFeeSettings, saveFeeSettingsBackend, fetchFeeSettings, isMonthOnOrAfterEffective, fetchBranches, fetchTrainingSchedules, getApplicableFees, promoteStudent, openWhatsApp, resolveStudentWhatsAppRecipient, getPreferredWhatsAppChannel, setPreferredWhatsAppChannel, getCoveredMonthsFromDate, saveFeePaymentBackend, exportCadetsBackupJSON, getStandardBranchName, resolveAuthoritativeBranchId, updateBranchFeeSettings, getBranchFeeSettings, fetchAdmissionInquiriesBackend, saveAdmissionInquiriesListBackend } from '../../services/api';
import { BELT_LEVELS, INITIAL_BRANCHES, SHIFT_OPTIONS, getDynamicShiftOptions, PROGRAM_OPTIONS, ACADEMY_PROGRAMS, ACADEMY_INFO, matchesShift } from '../../services/initialData';
import { useAuth } from '../../context/AuthContext';
import { BAMA_LOGO_BASE64 } from '../../constants/bamaLogoBase64';
import CadetFeeReceiptPrint from '../../components/fees/CadetFeeReceiptPrint';
import { BamaPrintPortal, triggerBamaPrint } from '../../utils/bamaPrint';
import {
  calculateAgeFromDOB,
  getTodayISO,
  isAcademyFallbackPhone,
  isPlaceholderAddress,
  isPlaceholderText,
  isValidStudentDOB,
  matchStudentSearch,
  needsProfileUpdate,
  normalizeDobToISO,
  validateStudentPhone
} from '../../utils/studentValidation';
import {
  buildCadetFeeSummary,
  DEFAULT_FEE_DUE_DAY,
  formatOrdinalDay,
  getEffectiveDueDayForMonth,
  isBillingPeriodDue,
  matchesPaidMonthLabel
} from '../../utils/feeLedger';

const FIXED_AVATAR_DIM = 300;
const BLOOD_GROUP_OPTIONS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

export const resolveStudentProgram = (st) => {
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
  if (shiftStr.includes('karate')) return 'Karate (Shotokan)';

  return 'Karate (Shotokan)';
};

export const normalizeKarateBeltName = (rawBelt) => {
  const b = String(rawBelt || '').trim();
  if (!b) return 'White Belt';
  const low = b.toLowerCase();
  if (low.includes('white')) return 'White Belt';
  if (low.includes('yellow')) return 'Yellow Belt';
  if (low.includes('orange')) return 'Orange Belt';
  if (low.includes('green')) return 'Green Belt';
  if (low.includes('blue')) return 'Blue Belt';
  if (low.includes('purple')) return 'Purple Belt';
  if ((low.includes('brown') && low.includes('4')) || low.includes('4th kyu')) return 'Brown 4';
  if ((low.includes('brown') && low.includes('3')) || low.includes('3rd kyu')) return 'Brown 3';
  if ((low.includes('brown') && low.includes('2')) || low.includes('2nd kyu')) return 'Brown 2';
  if ((low.includes('brown') && low.includes('1')) || low.includes('1st kyu')) return 'Brown 1';
  if (low.includes('black') || low.includes('dan')) return 'Black Belt';
  return b;
};

export const NEXT_BELT_PROGRESSION = {
  'White Belt': 'Yellow Belt',
  'Yellow Belt': 'Orange Belt',
  'Orange Belt': 'Green Belt',
  'Green Belt': 'Blue Belt',
  'Blue Belt': 'Purple Belt',
  'Purple Belt': 'Brown Belt (4th Kyu)',
  'Brown Belt (4th Kyu)': 'Brown Belt (3rd Kyu)',
  'Brown Belt (3rd Kyu)': 'Brown Belt (2nd Kyu)',
  'Brown Belt (2nd Kyu)': 'Brown Belt (1st Kyu)',
  'Brown Belt (1st Kyu)': 'Black Belt (1st Dan)',
  'Black Belt (1st Dan)': '2nd Dan Candidate'
};

export const getNextTargetBelt = (currentBelt) => {
  if (!currentBelt) return 'Yellow Belt';
  if (NEXT_BELT_PROGRESSION[currentBelt]) return NEXT_BELT_PROGRESSION[currentBelt];
  const curr = String(currentBelt).toLowerCase();
  if (curr.includes('white')) return 'Yellow Belt';
  if (curr.includes('yellow')) return 'Orange Belt';
  if (curr.includes('orange')) return 'Green Belt';
  if (curr.includes('green')) return 'Blue Belt';
  if (curr.includes('blue')) return 'Purple Belt';
  if (curr.includes('purple')) return 'Brown Belt (4th Kyu)';
  if (curr.includes('brown') && curr.includes('4')) return 'Brown Belt (3rd Kyu)';
  if (curr.includes('brown') && curr.includes('3')) return 'Brown Belt (2nd Kyu)';
  if (curr.includes('brown') && curr.includes('2')) return 'Brown Belt (1st Kyu)';
  if (curr.includes('brown') && curr.includes('1')) return 'Black Belt (1st Dan)';
  if (curr.includes('black') || curr.includes('dan')) return '2nd Dan Candidate';
  return 'Yellow Belt';
};

// Helper to get dynamically active training shift options for a specific branch
const getActiveShiftOptions = (branchName = '') => {
  if (!branchName) return [];

  const results = [];
  const bStr = String(branchName).toLowerCase().trim();

  // 1. Check custom branches stored in localStorage / API for THIS exact branch
  try {
    const storedBranches = localStorage.getItem('bama_custom_branches') || localStorage.getItem('bama_branches');
    const parsedBranches = storedBranches ? JSON.parse(storedBranches) : INITIAL_BRANCHES;
    if (Array.isArray(parsedBranches)) {
      const matchedB = parsedBranches.find(b => {
        const nameStr = String(b.name || '').toLowerCase().trim();
        return nameStr === bStr || (bStr.length > 3 && nameStr.includes(bStr)) || (nameStr.length > 3 && bStr.includes(nameStr));
      });

      if (matchedB && matchedB.timings && String(matchedB.timings).trim() !== '') {
        const timingParts = String(matchedB.timings)
          .split('|')
          .map(t => t.trim())
          .filter(Boolean);

        timingParts.forEach(t => results.push(t));
      }
    }
  } catch (e) {}

  // 2. Check custom stored training schedules created specifically for THIS branch
  try {
    const storedSchedules = localStorage.getItem('bama_training_schedules');
    if (storedSchedules) {
      const parsedSchedules = JSON.parse(storedSchedules);
      if (Array.isArray(parsedSchedules)) {
        const matchedShifts = parsedSchedules.filter(s => {
          const sBranch = String(s.branch || s.branchName || '').toLowerCase().trim();
          return sBranch === bStr || (bStr.length > 3 && sBranch.includes(bStr)) || (sBranch.length > 3 && bStr.includes(sBranch));
        });

        matchedShifts.forEach(s => {
          const shiftStr = s.time ? (s.name && !s.name.includes(s.time) ? `${s.name} (${s.time})` : s.time) : s.name;
          if (shiftStr) results.push(shiftStr);
        });
      }
    }
  } catch (e) {}

  if (results.length > 0) {
    return Array.from(new Set(results));
  }


  return ["Regular Dojo Batch (5:00 PM - 7:00 PM)"];
};

export default function StudentManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const branchFromUrl = searchParams.get('branch');
  const [students, setStudents] = useState(getStoredStudents);
  const [search, setSearch] = useState('');
  const [selectedBelt, setSelectedBelt] = useState('ALL');
  const [selectedBranch, setSelectedBranch] = useState(() => branchFromUrl || 'ALL');
  const [selectedProgram, setSelectedProgram] = useState('ALL');
  const [selectedShift, setSelectedShift] = useState('ALL');
  const [selectedBillingPlan, setSelectedBillingPlan] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedTab, setSelectedTab] = useState('All');
  const [inspectorStudent, setInspectorStudent] = useState(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Modals State
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [isSavingCadet, setIsSavingCadet] = useState(false);
  const [deletingStudent, setDeletingStudent] = useState(null);
  const [activeCardStudent, setActiveCardStudent] = useState(null);
  const [detailStudent, setDetailStudent] = useState(null);
  const [activeProfileTab, setActiveProfileTab] = useState('overview');
  const [selectedDuesMonths, setSelectedDuesMonths] = useState([]);
  const [settleSuccessMsg, setSettleSuccessMsg] = useState('');
  const [studentActiveReceipt, setStudentActiveReceipt] = useState(null);
  const [globalFeeSettings, setGlobalFeeSettings] = useState(getGlobalFeeSettings());
  const [showGlobalFeeModal, setShowGlobalFeeModal] = useState(false);
  const [isSavingFeeSettings, setIsSavingFeeSettings] = useState(false);
  const [feeEffectiveTiming, setFeeEffectiveTiming] = useState('CURRENT_MONTH');
  const [selectedFeeBranch, setSelectedFeeBranch] = useState('ALL');
  const [branchFeeData, setBranchFeeData] = useState(() => {
    const g = getGlobalFeeSettings();
    return {
      admissionFee: g.defaultAdmissionFee ?? 1000,
      monthlyFee: g.defaultMonthlyFee ?? 500,
      schoolBatchFee: g.defaultSchoolBatchFee ?? 500
    };
  });

  const handleFeeBranchChange = (branchVal) => {
    setSelectedFeeBranch(branchVal);
    if (branchVal === 'ALL') {
      const g = getGlobalFeeSettings();
      setBranchFeeData({
        admissionFee: g.defaultAdmissionFee ?? 1000,
        monthlyFee: g.defaultMonthlyFee ?? 500,
        schoolBatchFee: g.defaultSchoolBatchFee ?? 500,
        billingMode: 'MONTHLY_ONLY'
      });
    } else {
      const bFees = getBranchFeeSettings(branchVal, branchesList);
      const isSchool = branchVal && (
        String(branchVal).toLowerCase().includes('school') ||
        String(branchVal).toLowerCase().includes('amlp') ||
        String(branchVal).toLowerCase().includes('gmlp') ||
        String(branchVal).toLowerCase().includes('ansar') ||
        String(branchVal).toLowerCase().includes('btamup')
      );
      const cleanMode = (bFees.billingMode === 'MONTHLY_ONLY' || bFees.billingMode === 'TERM_ONLY')
        ? bFees.billingMode
        : (isSchool ? 'TERM_ONLY' : 'MONTHLY_ONLY');

      setBranchFeeData({
        ...bFees,
        billingMode: cleanMode
      });
    }
  };
  const [showInquiriesModal, setShowInquiriesModal] = useState(false);
  const [inquiriesList, setInquiriesList] = useState(() => {
    try {
      const saved = localStorage.getItem('bama_admission_inquiries');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(inq => inq.id !== 'INQ-101' && inq.id !== 'INQ-102');
        }
      }
    } catch (e) {}
    return [];
  });

  useEffect(() => {
    const handleInquiryUpdate = () => {
      try {
        const saved = localStorage.getItem('bama_admission_inquiries');
        if (saved) setInquiriesList(JSON.parse(saved));
      } catch (e) {}
    };

    const handleFeeSettingsUpdate = () => {
      setGlobalFeeSettings(getGlobalFeeSettings());
    };

    fetchFeeSettings().then(res => {
      if (res?.settings) {
        setGlobalFeeSettings(res.settings);
      }
    });

    fetchAdmissionInquiriesBackend().then(backendInqs => {
      if (Array.isArray(backendInqs) && backendInqs.length > 0) {
        setInquiriesList(prev => {
          const map = new Map();
          const getInqKey = (i) => i.id || `${i.phone || ''}_${i.name || ''}`;
          (prev || []).forEach(i => map.set(getInqKey(i), i));
          backendInqs.forEach(i => {
            const k = getInqKey(i);
            if (!map.has(k)) {
              map.set(k, i);
            } else {
              const existing = map.get(k);
              map.set(k, { ...existing, ...i });
            }
          });
          const merged = Array.from(map.values()).filter(i => i.id !== 'INQ-101' && i.id !== 'INQ-102');
          try {
            localStorage.setItem('bama_admission_inquiries', JSON.stringify(merged));
          } catch (e) {}
          return merged;
        });
      }
    });

    window.addEventListener('bama_notification_updated', handleInquiryUpdate);
    window.addEventListener('bama_fee_settings_updated', handleFeeSettingsUpdate);
    return () => {
      window.removeEventListener('bama_notification_updated', handleInquiryUpdate);
      window.removeEventListener('bama_fee_settings_updated', handleFeeSettingsUpdate);
    };
  }, []);

  // Automatic WhatsApp Welcome Dispatch State
  // Sensei Online Cadet Admission & Fee Verification Approval State
  const [approvingInquiry, setApprovingInquiry] = useState(null);
  const [approvalData, setApprovalData] = useState(null);
  const [approvedSuccessData, setApprovedSuccessData] = useState(null);

  const [autoWhatsAppWelcome, setAutoWhatsAppWelcome] = useState(true);
  const [welcomeDispatchModal, setWelcomeDispatchModal] = useState(null);

  // ID Card Download Ref & State
  const idCardRef = useRef(null);
  const [isDownloadingCard, setIsDownloadingCard] = useState(false);

  const handleDownloadIdCard = async () => {
    if (!idCardRef.current || !activeCardStudent) return;
    setIsDownloadingCard(true);
    try {
      const html2canvasModule = await import('html2canvas');
      const html2canvas = html2canvasModule.default || html2canvasModule;
      const { jsPDF } = await import('jspdf');

      const element = idCardRef.current;
      const cadetName = (activeCardStudent.name || 'Cadet').replace(/[^a-zA-Z0-9]/g, '_');
      const admission = (activeCardStudent.admissionNo || activeCardStudent.admission_no || 'ID').replace(/[^a-zA-Z0-9]/g, '_');

      // Wait for all images inside card to be ready
      const images = Array.from(element.getElementsByTagName('img'));
      await Promise.all(images.map(img => {
        if (img.complete) return Promise.resolve();
        return new Promise(res => {
          img.onload = res;
          img.onerror = res;
        });
      }));

      const canvas = await html2canvas(element, {
        scale: 2.5,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff',
        ignoreElements: (el) => el.classList.contains('no-print')
      });

      let imgData = null;
      try {
        imgData = canvas.toDataURL('image/jpeg', 0.98);
      } catch (e1) {
        try {
          imgData = canvas.toDataURL('image/png');
        } catch (e2) {
          console.warn('[toDataURL failed, attempting print fallback]', e2);
        }
      }

      if (!imgData) {
        window.print();
        return;
      }

      // Dynamically calculate exact card dimensions matching canvas aspect ratio (no trailing white space)
      const cardWidthMm = 88;
      const cardHeightMm = Math.round(((canvas.height * cardWidthMm) / canvas.width) * 10) / 10;
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [cardWidthMm, cardHeightMm]
      });

      pdf.addImage(imgData, 'JPEG', 0, 0, cardWidthMm, cardHeightMm, undefined, 'FAST');

      const fileName = `BAMA_CADET_ID_${cadetName}_${admission}.pdf`;
      try {
        const blob = pdf.output('blob');
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          document.body.removeChild(link);
          URL.revokeObjectURL(blobUrl);
        }, 3000);
      } catch (blobErr) {
        console.warn('[Direct Blob Download fallback to pdf.save]', blobErr);
        pdf.save(fileName);
      }
    } catch (err) {
      console.error('[ID Card PDF Download Error]', err);
      window.print();
    } finally {
      setIsDownloadingCard(false);
    }
  };

  // Promote Cadet Modal State
  const [promoteModalStudent, setPromoteModalStudent] = useState(null);
  const [promoTargetBelt, setPromoTargetBelt] = useState('Yellow Belt');
  const [promoExamDate, setPromoExamDate] = useState(new Date().toISOString().split('T')[0]);
  const [promoExaminer, setPromoExaminer] = useState('Sensei Abdul Nafih (2nd Dan)');
  const [promoCertNo, setPromoCertNo] = useState('');
  const [promoRemarks, setPromoRemarks] = useState('Promoted on merit via Academy Examination');
  const [promoSuccessData, setPromoSuccessData] = useState(null);

  const handleOpenPromoteModal = (std) => {
    if (!std) return;
    const currentB = std.currentBelt || std.current_belt || 'White Belt';
    const nextB = getNextTargetBelt(currentB);
    setPromoteModalStudent(std);
    setPromoTargetBelt(nextB);
    setPromoExamDate(new Date().toISOString().split('T')[0]);
    setPromoExaminer('Sensei Abdul Nafih (2nd Dan)');
    setPromoCertNo(`CERT-BAMA-${Math.floor(1000 + Math.random() * 9000)}`);
    setPromoRemarks(`Promoted from ${currentB} to ${nextB} on merit.`);
  };

  // Inline Photo Resizer State for New Admission Form
  const [addPhotoState, setAddPhotoState] = useState({
    rawSrc: '',
    zoom: 1.0,
    panX: 0,
    panY: 0
  });

  // Inline Photo Resizer State for Edit Form
  const [editPhotoState, setEditPhotoState] = useState({
    rawSrc: '',
    zoom: 1.0,
    panX: 0,
    panY: 0
  });

  const addCanvasRef = useRef(null);
  const editCanvasRef = useRef(null);

  const { user, activeBranch } = useAuth();
  const isInstructor = user?.role === 'INSTRUCTOR' || user?.role === 'STAFF' || user?.role === 'BRANCH_STAFF' || user?.role === 'BRANCH_ADMIN' || (user?.role !== 'SUPER_ADMIN' && user?.role !== 'ADMIN' && user?.role !== 'HEAD_OFFICE');

  // Form State containing all student fields including Shift Batch & Admission Fee = 1000 & Custom Paid Amount Inputs
  const [formData, setFormData] = useState({
    name: '',
    program: 'Karate (Shotokan)',
    photo: '',
    guardianName: '',
    occupation: '',
    phone: '',
    whatsapp: '',
    dob: '',
    age: 12,
    currentBelt: 'White Belt',
    branch: '',
    shift: 'Evening Batch (5:00 PM - 7:00 PM)',
    joiningDate: new Date().toISOString().split('T')[0],
    admissionFee: 1000,
    admissionFeePaidAmount: 1000,
    feeFrequency: 'MONTHLY',
    feeAmount: 500,
    initialPaidAmount: 500,
    feeStatus: 'Paid',
    gender: 'Male',
    bloodGroup: 'O+',
    address: ''
  });

  const [branchesList, setBranchesList] = useState(() => {
    try {
      const saved = localStorage.getItem('bama_custom_branches');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return INITIAL_BRANCHES;
  });

  const loadBranchesList = () => {
    fetchBranches().then(data => {
      if (data && data.length > 0) setBranchesList(data);
    });
  };

  const loadTrainingSchedules = () => {
    fetchTrainingSchedules().then(schedules => {
      if (schedules && schedules.length > 0) {
        localStorage.setItem('bama_training_schedules', JSON.stringify(schedules));
      }
    });
  };

  useEffect(() => {
    loadBranchesList();
    loadTrainingSchedules();
    window.addEventListener('bama_branches_updated', loadBranchesList);
    window.addEventListener('bama_schedules_updated', loadTrainingSchedules);
    window.addEventListener('storage', () => {
      loadBranchesList();
      loadTrainingSchedules();
    });
    return () => {
      window.removeEventListener('bama_branches_updated', loadBranchesList);
      window.removeEventListener('bama_schedules_updated', loadTrainingSchedules);
    };
  }, []);

  useEffect(() => {
    const loadRoster = () => {
      fetchStudents().then(data => {
        setStudents(data || []);
        if (data && data.length > 0 && !inspectorStudent) {
          setInspectorStudent(data[0]);
        }
      });
    };

    loadRoster();

    window.addEventListener('bama_data_updated', loadRoster);
    window.addEventListener('bama_active_branch_changed', loadRoster);
    window.addEventListener('focus', loadRoster);
    document.addEventListener('visibilitychange', loadRoster);
    return () => {
      window.removeEventListener('bama_data_updated', loadRoster);
      window.removeEventListener('bama_active_branch_changed', loadRoster);
      window.removeEventListener('focus', loadRoster);
      document.removeEventListener('visibilitychange', loadRoster);
    };
  }, [user, activeBranch]);

  // Sync selectedBranch or open inquiries if URL search parameter changes
  useEffect(() => {
    const bParam = searchParams.get('branch');
    if (bParam && bParam !== selectedBranch) {
      setSelectedBranch(bParam);
    }
    const tParam = searchParams.get('tab');
    if (tParam === 'inquiries') {
      setShowInquiriesModal(true);
    }
  }, [searchParams]);

  // Handle Photo Pick for New Cadet Form
  const handleAddPhotoPick = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setAddPhotoState({
          rawSrc: event.target.result,
          zoom: 1.0,
          panX: 0,
          panY: 0
        });
      };
      reader.readAsDataURL(file);
    }
  };

  // Helper to extract canvas image data safely upon form submission
  const getCanvasDataUrl = (canvasRef, fallbackPhoto) => {
    if (canvasRef.current) {
      try {
        return canvasRef.current.toDataURL('image/jpeg', 0.85);
      } catch (e) {}
    }
    return fallbackPhoto || '';
  };

  // Render Canvas Preview for Add Form
  useEffect(() => {
    if (!addPhotoState.rawSrc || !addCanvasRef.current) return;
    const canvas = addCanvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      const dim = FIXED_AVATAR_DIM;
      canvas.width = dim;
      canvas.height = dim;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, dim, dim);

      const scale = Math.max(dim / img.width, dim / img.height) * addPhotoState.zoom;
      const w = img.width * scale;
      const h = img.height * scale;
      const x = (dim - w) / 2 + addPhotoState.panX;
      const y = (dim - h) / 2 + addPhotoState.panY;

      ctx.drawImage(img, x, y, w, h);
    };
    img.src = addPhotoState.rawSrc;
  }, [addPhotoState]);

  // Handle Photo Pick for Edit Form
  const handleEditPhotoPick = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setEditPhotoState({
          rawSrc: event.target.result,
          zoom: 1.0,
          panX: 0,
          panY: 0
        });
      };
      reader.readAsDataURL(file);
    }
  };

  // Render Canvas Preview for Edit Form
  useEffect(() => {
    if (!editPhotoState.rawSrc || !editCanvasRef.current) return;
    const canvas = editCanvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      const dim = FIXED_AVATAR_DIM;
      canvas.width = dim;
      canvas.height = dim;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, dim, dim);

      const scale = Math.max(dim / img.width, dim / img.height) * editPhotoState.zoom;
      const w = img.width * scale;
      const h = img.height * scale;
      const x = (dim - w) / 2 + editPhotoState.panX;
      const y = (dim - h) / 2 + editPhotoState.panY;

      ctx.drawImage(img, x, y, w, h);
    };
    img.src = editPhotoState.rawSrc;
  }, [editPhotoState]);

  // Start Sensei Approval for an Online Admission or Web Lead
  const handleStartApproval = (inquiry) => {
    const brLow = String(inquiry.branch || inquiry.branch_name || '').toLowerCase();
    const shLow = String(inquiry.shift || '').toLowerCase();
    const prLow = String(inquiry.program || '').toLowerCase();
    const isKick = prLow.includes('kick') || brLow.includes('kick') || shLow.includes('kick');
    const isFitness = prLow.includes('fit') || brLow.includes('ledies') || brLow.includes('ladies') || brLow.includes('fittnaes') || shLow.includes('fit');
    const resolvedProg = isKick
      ? 'Kick Boxing'
      : isFitness
        ? 'Fitness Training'
        : (inquiry.program || 'Karate (Shotokan)');
    const bFees = getBranchFeeSettings(inquiry.branch, branchesList, resolvedProg);
    const isSchool = bFees.billingMode === 'TERM_ONLY' || ['school', 'amlp', 'gmlp', 'ansar', 'btamup', 'btmamup', 'gmup', 'koonol', 'neerad', 'kanjiraparaba', 'pengad', 'chanda', 'ganapath'].some(k => brLow.includes(k));
    const admFee = inquiry.admission_fee || inquiry.admissionFee || bFees.admissionFee || (isKick ? 1500 : 1000);
    const monFee = inquiry.fee_amount || inquiry.feeAmount || (isSchool ? (bFees.schoolBatchFee || 500) : (bFees.monthlyFee || (isKick ? 1000 : 500)));

    const year = new Date().getFullYear();
    const nextSeq = String(students.length + 1).padStart(3, '0');
    const defaultAdmNo = inquiry.suggested_admission_no || ('BAMA-' + year + '-' + nextSeq);

    setApprovalData({
      inquiryId: inquiry.id,
      cadetName: inquiry.name || '',
      guardianName: inquiry.guardian_name || inquiry.guardianName || '',
      relationship: inquiry.relationship || 'Father',
      phone: inquiry.phone || '',
      whatsapp: inquiry.whatsapp || inquiry.phone || '',
      gender: inquiry.gender || 'Male',
      dob: inquiry.dob || '2016-01-01',
      age: inquiry.age || 10,
      bloodGroup: inquiry.blood_group || inquiry.bloodGroup || 'O+',
      address: inquiry.address || '',
      branch: inquiry.branch || (isKick ? 'KICK BOXING PULIKKAL' : 'Pulikkal Branch (Head Office)'),
      branch_id: inquiry.branch_id || null,
      shift: inquiry.shift || (isKick ? 'KICK BOXING PULIKKAL (Wed, Sat: 7:00 PM - 8:30 PM)' : 'Evening Batch (5:00 PM - 7:00 PM)'),
      program: resolvedProg,
      photo: inquiry.photo || '',
      admissionNo: defaultAdmNo,
      // Sensei Cash Decisions
      admissionFee: admFee,
      admissionFeePaid: true,
      admissionFeePaidAmount: admFee,
      monthlyFee: monFee,
      monthlyFeePaid: true,
      monthlyFeePaidAmount: monFee,
      paymentMode: 'Cash',
      joiningDate: new Date().toISOString().split('T')[0],
      portalPassword: inquiry.password || ''
    });

    setApprovingInquiry(inquiry);
  };

  // Confirm Sensei Approval & Admit Cadet
  const handleConfirmApproval = async () => {
    if (isSavingCadet) return;
    if (!approvalData || !approvalData.cadetName || !approvalData.cadetName.trim()) {
      alert('Cadet Name is required!');
      return;
    }

    const approvedGuard = String(approvalData.guardianName || '').trim();
    if (!approvedGuard || approvedGuard.length < 2 || isPlaceholderText(approvedGuard)) {
      alert('⚠️ Valid Parent / Guardian Name is required before approving admission.');
      return;
    }

    const approvedPhoneErr = validateStudentPhone(approvalData.phone, { required: true });
    if (approvedPhoneErr) {
      alert(`⚠️ ${approvedPhoneErr}`);
      return;
    }

    const approvedAddr = String(approvalData.address || '').trim();
    if (!approvedAddr || approvedAddr.length < 3 || isPlaceholderText(approvedAddr)) {
      alert('⚠️ Valid Residential Address is required before approving admission.');
      return;
    }

    const admFee = Math.max(0, parseInt(approvalData.admissionFee) || 0);
    const admFeePaid = approvalData.admissionFeePaid ? Math.max(0, parseInt(approvalData.admissionFeePaidAmount) || 0) : 0;
    const monFee = Math.max(0, parseInt(approvalData.monthlyFee) || 0);
    const monFeePaid = approvalData.monthlyFeePaid ? Math.max(0, parseInt(approvalData.monthlyFeePaidAmount) || 0) : 0;

    const totalDue = admFee + monFee;
    const totalCollected = admFeePaid + monFeePaid;
    const pendingDue = Math.max(0, totalDue - totalCollected);
    const feeStatus = pendingDue === 0 ? 'Paid' : totalCollected > 0 ? 'Partial' : 'Pending';
    const isAdmPaid = admFee === 0 || admFeePaid >= admFee;

    const rawBranchInput = approvalData.branch || 'Pulikkal Branch (Head Office)';
    const matchedB = branchesList.find(b => 
      (approvalData.branch_id && String(b.id) === String(approvalData.branch_id)) ||
      String(b.id) === String(approvalData.branch) ||
      String(b.name).toLowerCase() === String(rawBranchInput).toLowerCase()
    );
    const branchTargetName = matchedB ? matchedB.name : getStandardBranchName(rawBranchInput, branchesList);
    const branchTargetId = matchedB ? matchedB.id : resolveAuthoritativeBranchId(approvalData.branch_id || branchTargetName);

    const brLow = branchTargetName.toLowerCase();
    const shLow = String(approvalData.shift || '').toLowerCase();
    const finalProg = (brLow.includes('kick') || shLow.includes('kick') || String(approvalData.program || '').toLowerCase().includes('kick'))
      ? 'Kick Boxing'
      : (brLow.includes('ledies') || brLow.includes('ladies') || brLow.includes('fittnaes'))
        ? 'Fitness Training'
        : (approvalData.program || 'Karate (Shotokan)');
    const finalBelt = finalProg.toLowerCase().includes('karate') ? 'White Belt' : finalProg;

    const approvalFeeInfo = getBranchFeeSettings(branchTargetName, branchesList, finalProg);
    const isSchool = approvalFeeInfo.billingMode === 'TERM_ONLY' || ['school', 'amlp', 'gmlp', 'ansar', 'btamup', 'btmamup', 'gmup', 'koonol', 'neerad', 'kanjiraparaba', 'pengad', 'chanda', 'ganapath'].some(k => brLow.includes(k));
    const feeFreq = isSchool ? 'QUARTERLY' : 'MONTHLY';
    const coveredMonths = monFeePaid >= monFee ? getCoveredMonthsFromDate(approvalData.joiningDate, feeFreq) : [];

    const approvedCadet = {
      name: approvalData.cadetName.trim(),
      guardianName: approvedGuard,
      guardian_name: approvedGuard,
      relationship: approvalData.relationship || 'Father',
      phone: approvalData.phone.replace(/[^0-9]/g, ''),
      whatsapp: (approvalData.whatsapp || approvalData.phone).replace(/[^0-9]/g, ''),
      gender: approvalData.gender,
      dob: approvalData.dob,
      age: parseInt(approvalData.age) || 10,
      bloodGroup: approvalData.bloodGroup,
      blood_group: approvalData.bloodGroup,
      address: approvalData.address,
      branch: branchTargetId,
      branch_id: branchTargetId,
      branch_name: branchTargetName,
      branchName: branchTargetName,
      dojo_branch: branchTargetName,
      shift: approvalData.shift,
      program: finalProg,
      course: finalProg,
      discipline: finalProg,
      currentBelt: finalBelt,
      current_belt: finalBelt,
      photo: approvalData.photo || '/assets/prog_adults.jpg',
      admissionNo: approvalData.admissionNo,
      admission_no: approvalData.admissionNo,
      admissionFee: admFee,
      admission_fee: admFee,
      admissionFeePaidAmount: admFeePaid,
      admission_fee_paid_amount: admFeePaid,
      admissionFeePaid: isAdmPaid,
      admission_fee_paid: isAdmPaid,
      feeAmount: monFee,
      fee_amount: monFee,
      initialPaidAmount: monFeePaid,
      initial_paid_amount: monFeePaid,
      feeFrequency: feeFreq,
      fee_frequency: feeFreq,
      feeCycleMonths: feeFreq === 'QUARTERLY' ? 3 : 1,
      paid_months: coveredMonths,
      paidMonths: coveredMonths,
      feeStatus: feeStatus,
      fee_status: feeStatus,
      pendingAmount: pendingDue,
      pending_amount: pendingDue,
      totalCollectedNow: totalCollected,
      paymentMode: approvalData.paymentMode,
      joiningDate: approvalData.joiningDate,
      attendanceRate: 100,
      status: 'Active',
      source: 'ONLINE_ADMISSION_APPROVED'
    };

    setIsSavingCadet(true);
    try {
      const saved = await createStudent(approvedCadet);
      const finalSaved = { ...approvedCadet, ...(saved || {}) };
      const updatedList = [finalSaved, ...students.filter(s => s.id !== finalSaved.id && s.admissionNo !== finalSaved.admissionNo)];
      setStudents(updatedList);
      saveStoredStudents(updatedList);

      // Update Inquiry Status to ADMITTED
      const updatedInquiries = inquiriesList.map(inq => {
        if (inq.id === approvalData.inquiryId) {
          return { ...inq, status: 'ADMITTED', admittedCadetNo: approvalData.admissionNo };
        }
        return inq;
      });
      setInquiriesList(updatedInquiries);
      localStorage.setItem('bama_admission_inquiries', JSON.stringify(updatedInquiries));
      saveAdmissionInquiriesListBackend(updatedInquiries).catch(() => {});

      // Save password to credentials store if provided
      if (approvalData.portalPassword) {
        try {
          const creds = JSON.parse(localStorage.getItem('bama_student_credentials') || '{}');
          const key = finalSaved.id || finalSaved.admissionNo || approvedCadet.phone;
          creds[key] = { password: approvalData.portalPassword, updated_at: new Date().toISOString() };
          creds[approvedCadet.phone] = { password: approvalData.portalPassword, updated_at: new Date().toISOString() };
          localStorage.setItem('bama_student_credentials', JSON.stringify(creds));
        } catch (e) {}
      }

      // Record fee in offline fees if any collected
      if (totalCollected > 0) {
        try {
          const existingFees = JSON.parse(localStorage.getItem('bama_offline_fees_v1') || '[]');
          const feeRec = {
            id: 'FEE-' + Date.now(),
            receipt_no: 'REC-' + Math.floor(1000 + Math.random() * 9000),
            student: finalSaved.id,
            student_id: finalSaved.id,
            student_name: approvedCadet.name,
            student_admission_no: approvedCadet.admissionNo,
            branch: branchTargetName,
            amount: totalCollected,
            paid_amount: totalCollected,
            payment_mode: approvalData.paymentMode,
            payment_date: approvalData.joiningDate,
            notes: 'Online Admission Approved: Admission Fee ' + admFeePaid + ' + Monthly Fee ' + monFeePaid,
            fee_type: 'ADMISSION_AND_TUITION',
            created_at: new Date().toISOString()
          };
          localStorage.setItem('bama_offline_fees_v1', JSON.stringify([feeRec, ...existingFees]));
          window.dispatchEvent(new Event('bama_data_updated'));
        } catch (e) {}
      }

      setApprovedSuccessData({
        cadet: finalSaved,
        totalDue,
        totalCollected,
        pendingDue,
        feeStatus,
        admFeePaid,
        monFeePaid,
        paymentMode: approvalData.paymentMode
      });
      setApprovingInquiry(null);
    } catch (err) {
      alert(err?.message || 'Error confirming cadet admission. Please verify phone/details and try again.');
    } finally {
      setIsSavingCadet(false);
    }
  };

  // Submit New Cadet Admission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSavingCadet) return;

    // 1. Strict Validation on Mandatory Fields
    const trimmedName = (formData.name || '').trim();
    if (!trimmedName || trimmedName.length < 2) {
      alert('⚠️ Cadet Name is required! ദയവായി കുട്ടിയുടെ മുഴുവൻ പേര് നൽകുക.');
      return;
    }

    const trimmedGuardian = (formData.guardianName || '').trim();
    if (!trimmedGuardian || trimmedGuardian.length < 2 || isPlaceholderText(trimmedGuardian)) {
      alert('⚠️ Valid Parent / Guardian Name is required! Dummy/keyboard-mash text is not allowed.');
      return;
    }

    const phoneErr = validateStudentPhone(formData.phone, { required: true });
    if (phoneErr) {
      alert(`⚠️ ${phoneErr}`);
      return;
    }

    const waErr = validateStudentPhone(formData.whatsapp, { required: false });
    if (waErr) {
      alert(`⚠️ WhatsApp: ${waErr}`);
      return;
    }

    if (!formData.branch || formData.branch.trim() === '') {
      alert('⚠️ Dojo Branch is required! ദയവായി ഒരു ബ്രാഞ്ച് സെലക്ട് ചെയ്യുക.');
      return;
    }

    if (!formData.shift || formData.shift.trim() === '') {
      alert('⚠️ Training Shift is required! ദയവായി ട്രെയിനിങ് ഷിഫ്റ്റ് ബാച്ച് സെലക്ട് ചെയ്യുക.');
      return;
    }

    if (!formData.address || formData.address.trim().length < 3 || isPlaceholderAddress(formData.address)) {
      alert('⚠️ Valid Residential Address (House Name & Place) is required! Generic/dummy text is not allowed.');
      return;
    }

    if (!formData.dob || !normalizeDobToISO(formData.dob)) {
      alert('⚠️ Valid Date of Birth (year 1940 or later, not future) is required!');
      return;
    }

    const finalPhoto = addPhotoState.rawSrc ? getCanvasDataUrl(addCanvasRef, formData.photo) : formData.photo;
    const admissionFeeAmt = formData.admissionFee !== undefined && formData.admissionFee !== '' ? Math.max(0, parseInt(formData.admissionFee) || 0) : 1000;
    const admissionFeePaidAmt = parseInt(formData.admissionFeePaidAmount) || 0;
    const monthlyFeeAmt = parseInt(formData.feeAmount) || 500;
    const monthlyFeePaidAmt = parseInt(formData.initialPaidAmount) || 0;

    const totalRequired = admissionFeeAmt + monthlyFeeAmt;
    const totalCollectedNow = admissionFeePaidAmt + monthlyFeePaidAmt;
    const totalPendingDues = Math.max(0, totalRequired - totalCollectedNow);
    const isAdmissionPaid = admissionFeeAmt === 0 || admissionFeePaidAmt >= admissionFeeAmt;
    const calculatedFeeStatus = totalPendingDues === 0 ? 'Paid' : totalCollectedNow > 0 ? 'Partial' : 'Pending';

    const admNoGenerated = `BAMA-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    // Exact & Unaltered Branch Target Resolution from User Selection
    const rawBranchInput = formData.branch_name || formData.branch || formData.branch_id || user?.branch || 'Pulikkal Branch (Head Office)';
    const matchedB = branchesList.find(b => 
      String(b.id) === String(formData.branch_id) ||
      String(b.id) === String(formData.branch) ||
      String(b.name).toLowerCase() === String(rawBranchInput).toLowerCase() ||
      String(b.code).toLowerCase() === String(rawBranchInput).toLowerCase()
    );

    const branchTargetName = matchedB ? matchedB.name : getStandardBranchName(rawBranchInput, branchesList);
    const branchTargetId = matchedB ? matchedB.id : resolveAuthoritativeBranchId(formData.branch_id || branchTargetName);

    const feeFreq = formData.feeFrequency || 'MONTHLY';
    const coveredPaidMonths = monthlyFeePaidAmt >= monthlyFeeAmt 
      ? getCoveredMonthsFromDate(formData.joiningDate, feeFreq) 
      : [];

    const brAddLow = branchTargetName.toLowerCase();
    const selProg = brAddLow.includes('kick')
      ? 'Kick Boxing'
      : (brAddLow.includes('ledies') || brAddLow.includes('ladies') || brAddLow.includes('fittnaes'))
        ? 'Fitness Training'
        : (formData.program || 'Karate (Shotokan)');
    const isKarateProg = selProg.toLowerCase().includes('karate');
    const selBelt = isKarateProg ? (formData.currentBelt || 'White Belt') : selProg;

    const newStudentData = {
      ...formData,
      program: selProg,
      course: selProg,
      discipline: selProg,
      currentBelt: selBelt,
      current_belt: selBelt,
      name: trimmedName,
      guardianName: trimmedGuardian,
      guardian_name: trimmedGuardian,
      phone: cleanPhone,
      whatsapp: (formData.whatsapp || cleanPhone).replace(/[^0-9]/g, '') || cleanPhone,
      branch: branchTargetId,
      branch_id: branchTargetId,
      branch_name: branchTargetName,
      branchName: branchTargetName,
      dojo_branch: branchTargetName,
      photo: finalPhoto,
      admissionNo: admNoGenerated,
      admission_no: admNoGenerated,
      admissionFee: admissionFeeAmt,
      admission_fee: admissionFeeAmt,
      admissionFeePaidAmount: admissionFeePaidAmt,
      admission_fee_paid_amount: admissionFeePaidAmt,
      admissionFeePaid: isAdmissionPaid,
      admission_fee_paid: isAdmissionPaid,
      feeFrequency: feeFreq,
      fee_frequency: feeFreq,
      feeCycleMonths: feeFreq === 'MONTHLY' ? 1 : feeFreq === 'HALF_YEARLY' ? 6 : feeFreq === 'YEARLY' ? 12 : 3,
      paid_months: coveredPaidMonths,
      paidMonths: coveredPaidMonths,
      feeAmount: monthlyFeeAmt,
      fee_amount: monthlyFeeAmt,
      initialPaidAmount: monthlyFeePaidAmt,
      initial_paid_amount: monthlyFeePaidAmt,
      feeStatus: calculatedFeeStatus,
      fee_status: calculatedFeeStatus,
      pendingAmount: totalPendingDues,
      pending_amount: totalPendingDues,
      totalCollectedNow: totalCollectedNow,
      attendanceRate: 100,
      status: 'Active'
    };

    setIsSavingCadet(true);
    try {
      const saved = await createStudent(newStudentData);
      const finalSaved = { ...newStudentData, ...saved, program: selProg, course: selProg, discipline: selProg, currentBelt: selBelt, current_belt: selBelt };
      const updatedList = [finalSaved, ...students];
      setStudents(updatedList);
      saveStoredStudents(updatedList);

      setShowAddModal(false);

      // Trigger Auto WhatsApp Welcome Modal
      if (autoWhatsAppWelcome) {
        const cleanPhone = (formData.phone || '').replace(/[^0-9]/g, '');
        const waPhone = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;
        const feePlanLabel = feeFreq === 'QUARTERLY' ? `Every 3 Months (Quarterly - ₹${monthlyFeeAmt} for 3 Months)` : `Monthly (₹${monthlyFeeAmt}/Month)`;
        const rawText = 
          `🥋 *WELCOME TO BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n\n` +
          `Dear Parent (${formData.guardianName}),\n\n` +
          `We are delighted to confirm the successful admission of cadet *${formData.name}*!\n\n` +
          `📋 *OFFICIAL ADMISSION & FEE RECEIPT DETAILS:*\n` +
          `• Admission No: *${saved.admissionNo || saved.admission_no}*\n` +
          `• Belt Rank: *${formData.currentBelt}*\n` +
          `• Branch Dojo: *${formData.branch}*\n` +
          `• Training Shift: *${formData.shift}*\n` +
          `• Fee Billing Plan: *${feePlanLabel}*\n` +
          `• Admission Fee Total: *₹${admissionFeeAmt}* (Paid: *₹${admissionFeePaidAmt}*)\n` +
          `• Tuition Fee: *₹${monthlyFeeAmt}* (Paid: *₹${monthlyFeePaidAmt}*)\n` +
          (coveredPaidMonths.length > 0 ? `• Cleared Period: *${coveredPaidMonths.join(', ')}* [FULLY PAID]\n` : '') +
          `• Total Amount Collected Now: *₹${totalCollectedNow}*\n` +
          `• Remaining Dues Balance: *₹${totalPendingDues}* (${calculatedFeeStatus})\n` +
          `• Residential Address: *${formData.address || 'N/A'}*\n` +
          `• Joining Date: *${formData.joiningDate}*\n\n` +
          `Thank you for trusting B.A.M.A.! Discipline • Respect • Excellence. OSS 🥋`;

        setWelcomeDispatchModal({
          studentName: formData.name,
          parentName: formData.guardianName,
          phone: waPhone,
          rawMessage: rawText,
          admNo: saved.admissionNo || saved.admission_no
        });
      }

      // Reset form
      setFormData({
        name: '',
        photo: '',
        guardianName: '',
        occupation: '',
        phone: '',
        whatsapp: '',
        age: 12,
        currentBelt: 'White Belt',
        branch: user?.branch || 'Pulikkal Branch (Head Office)',
        shift: 'Evening Batch (5:00 PM - 7:00 PM)',
        joiningDate: new Date().toISOString().split('T')[0],
        admissionFee: 1000,
        admissionFeePaidAmount: 1000,
        feeAmount: 500,
        initialPaidAmount: 500,
        feeStatus: 'Paid',
        gender: 'Male',
        bloodGroup: 'O+',
        address: ''
      });
    } catch (err) {
      alert(err?.message || 'Error creating student. Please check fields and try again.');
    } finally {
      setIsSavingCadet(false);
    }
  };

  // Save Branch-Specific OR Global Fee Defaults and Update Roster Across Backend & Frontend
  const handleSaveGlobalFeeSettings = async () => {
    setIsSavingFeeSettings(true);
    try {
      const now = new Date();
      const currentMonthIdx = now.getMonth();
      const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ];
      const currentMonthName = monthNames[currentMonthIdx];
      const currentYear = now.getFullYear();
      const nextMonthDate = new Date(currentYear, currentMonthIdx + 1, 1);
      const nextMonthName = monthNames[nextMonthDate.getMonth()];
      const nextMonthYear = nextMonthDate.getFullYear();
      const nextMonthStr = `${nextMonthName} ${nextMonthYear}`;
      const currentMonthStr = `${currentMonthName} ${currentYear}`;

      if (selectedFeeBranch && selectedFeeBranch !== 'ALL') {
        const matchedBranch = branchesList.find(b => b.id === selectedFeeBranch || b.name === selectedFeeBranch);
        const branchId = matchedBranch?.id || selectedFeeBranch;
        const branchName = matchedBranch?.name || selectedFeeBranch;

        const newAdm = parseInt(branchFeeData.admissionFee) >= 0 ? parseInt(branchFeeData.admissionFee) : 1000;
        const newMonthly = parseInt(branchFeeData.monthlyFee) || 500;
        const newSchool = parseInt(branchFeeData.schoolBatchFee) || 500;
        const dueDayVal = parseInt(globalFeeSettings?.feeDueDay) || DEFAULT_FEE_DUE_DAY;

        // Also sync global feeDueDay to backend so Parent Portal & all devices apply the same due date
        const updatedGlobalWithDue = { ...globalFeeSettings, feeDueDay: dueDayVal };
        saveGlobalFeeSettings(updatedGlobalWithDue);
        saveFeeSettingsBackend(updatedGlobalWithDue).catch(() => {});

        const isBranchSchool = branchName.toLowerCase().includes('school') || branchName.toLowerCase().includes('amlp') || branchName.toLowerCase().includes('gmlp') || branchName.toLowerCase().includes('ansar') || branchName.toLowerCase().includes('btamup');
        const effectiveMode = branchFeeData.billingMode || (isBranchSchool ? 'TERM_ONLY' : 'MONTHLY_ONLY');

        await updateBranchFeeSettings(branchId, {
          monthly_fee: newMonthly,
          admission_fee: newAdm,
          school_batch_fee: newSchool,
          billing_mode: effectiveMode
        });

        setBranchesList(prev => prev.map(b => {
          if (b.id === branchId || b.name === branchName) {
            return {
              ...b,
              monthly_fee: newMonthly,
              monthlyFee: newMonthly,
              admission_fee: newAdm,
              admissionFee: newAdm,
              school_batch_fee: newSchool,
              schoolBatchFee: newSchool,
              billing_mode: effectiveMode,
              billingMode: effectiveMode
            };
          }
          return b;
        }));

        const pendingCloudPatches = [];

        if (globalFeeSettings.updateExistingStudents ?? true) {
          const currentStudents = students.length > 0 ? students : getStoredStudents();
          const branchKey = getBranchKeyFromStr(branchName);

          const updatedRoster = currentStudents.map(s => {
            const sBranch = s.branch_name || s.branchName || (typeof s.branch === 'object' ? s.branch?.name : s.branch) || '';
            const sKey = getBranchKeyFromStr(sBranch);
            const isThisBranch = (branchKey && sKey && branchKey === sKey) || sBranch.toLowerCase().includes(branchName.toLowerCase());

            if (!isThisBranch) return s;

            const isSchool = effectiveMode === 'TERM_ONLY' ? true : (effectiveMode === 'MONTHLY_ONLY' ? false : (s.billingPlan === 'SCHOOL_BATCH' || s.billing_plan === 'SCHOOL_BATCH' || s.feeFrequency === 'QUARTERLY'));
            const applicableRate = isSchool ? newSchool : newMonthly;
            const currentAdmPaidFlag = (newAdm === 0) || !!(s.admissionFeePaid ?? s.admission_fee_paid);
            const newAdmPaidAmt = currentAdmPaidFlag ? newAdm : Math.min(newAdm, parseInt(s.admissionFeePaidAmount ?? s.admission_fee_paid_amount ?? 0) || 0);

            if (feeEffectiveTiming === 'NEXT_MONTH') {
              const updatedObj = {
                ...s,
                scheduled_fee_amount: applicableRate,
                scheduled_effective_month: nextMonthStr,
                next_month_fee: applicableRate,
                admissionFee: newAdm,
                admission_fee: newAdm,
                admissionFeePaid: currentAdmPaidFlag,
                admission_fee_paid: currentAdmPaidFlag,
                admissionFeePaidAmount: newAdmPaidAmt,
                admission_fee_paid_amount: newAdmPaidAmt
              };

              if (s.id && !String(s.id).startsWith('std-')) {
                pendingCloudPatches.push({
                  id: s.id,
                  payload: {
                    admission_fee: newAdm,
                    admissionFee: newAdm,
                    admission_fee_paid: currentAdmPaidFlag,
                    admission_fee_paid_amount: newAdmPaidAmt
                  }
                });
              }
              return updatedObj;
            } else {
              const currentPaid = parseInt(s.initialPaidAmount || s.initial_paid_amount || 0);
              const newPending = Math.max(0, applicableRate - currentPaid);
              const newFeeStatus = newPending === 0 ? 'Paid' : currentPaid > 0 ? 'Partial' : 'Pending';

              const updatedObj = {
                ...s,
                billingPlan: isSchool ? 'SCHOOL_BATCH' : 'REGULAR',
                billing_plan: isSchool ? 'SCHOOL_BATCH' : 'REGULAR',
                feeFrequency: isSchool ? 'QUARTERLY' : 'MONTHLY',
                fee_frequency: isSchool ? 'QUARTERLY' : 'MONTHLY',
                feeCycleMonths: isSchool ? 3 : 1,
                feeAmount: applicableRate,
                fee_amount: applicableRate,
                monthlyFee: applicableRate,
                monthly_fee: applicableRate,
                admissionFee: newAdm,
                admission_fee: newAdm,
                admissionFeePaid: currentAdmPaidFlag,
                admission_fee_paid: currentAdmPaidFlag,
                admissionFeePaidAmount: newAdmPaidAmt,
                admission_fee_paid_amount: newAdmPaidAmt,
                pendingAmount: newPending,
                pending_amount: newPending,
                feeStatus: newFeeStatus,
                fee_status: newFeeStatus,
                scheduled_fee_amount: null,
                scheduled_effective_month: null
              };

              if (s.id && !String(s.id).startsWith('std-')) {
                pendingCloudPatches.push({
                  id: s.id,
                  payload: {
                    fee_amount: applicableRate,
                    feeAmount: applicableRate,
                    pending_amount: newPending,
                    fee_status: newFeeStatus,
                    admission_fee: newAdm,
                    admissionFee: newAdm,
                    admission_fee_paid: currentAdmPaidFlag,
                    admission_fee_paid_amount: newAdmPaidAmt,
                    billing_plan: isSchool ? 'SCHOOL_BATCH' : 'REGULAR',
                    billingPlan: isSchool ? 'SCHOOL_BATCH' : 'REGULAR',
                    fee_frequency: isSchool ? 'QUARTERLY' : 'MONTHLY',
                    feeFrequency: isSchool ? 'QUARTERLY' : 'MONTHLY',
                    fee_cycle_months: isSchool ? 3 : 1,
                    feeCycleMonths: isSchool ? 3 : 1
                  }
                });
              }
              return updatedObj;
            }
          });

          // Flush updates in sequential batches of 5 so 100% of PostgreSQL records persist without dropped requests!
          for (let idx = 0; idx < pendingCloudPatches.length; idx += 5) {
            const batch = pendingCloudPatches.slice(idx, idx + 5);
            await Promise.all(
              batch.map(item => updateStudent(item.id, item.payload).catch(() => null))
            );
          }

          setStudents(updatedRoster);
          saveStoredStudents(updatedRoster);
          invalidateStudentsCache();
        }

        window.dispatchEvent(new Event('bama_fee_settings_updated'));
        window.dispatchEvent(new Event('bama_data_updated'));
        setShowGlobalFeeModal(false);

        const timingMsg = feeEffectiveTiming === 'NEXT_MONTH'
          ? `🗓️ അടുത്ത മാസം (${nextMonthStr}) മുതൽ പ്രാബല്യത്തിൽ വരും.\nനിലവിലെ കുട്ടികളുടെ ഈ മാസത്തെ ഫീസും രസീതുകളും തകിടം മറിയില്ല.\n✨ പുതിയ അഡ്മിഷൻ എടുക്കുന്ന കുട്ടികൾക്ക് ഈ പുതിയ ഫീസ് ഉടൻ ബാധകമാണ്!`
          : `📅 ഈ മാസം (${currentMonthStr}) മുതൽ തന്നെ പ്രാബല്യത്തിൽ വന്നു.\nനിലവിലെ കുട്ടികളുടെ ഈ മാസത്തെ ഫീസും അപ്ഡേറ്റ് ആയിട്ടുണ്ട്.`;

        alert(
          `✅ ഫീസ് വിവരങ്ങൾ വിജയകരമായി സേവ് ചെയ്തു (${branchName}):\n\n` +
          `• Billing Plan: ${effectiveMode === 'MONTHLY_ONLY' ? '🥋 1 Month Only (Monthly Regular Dojo)' : '🏫 3 Months Only (School Term Batch)'}\n` +
          `• One-Time Admission Fee: ₹${newAdm}\n` +
          (effectiveMode === 'MONTHLY_ONLY' ? `• Monthly Training Fee: ₹${newMonthly} / Month\n` : `• School Term Fee: ₹${newSchool} / 3 Months\n`) +
          `\n${timingMsg}`
        );
        return;
      }

      // Global Fallback Save
      const dueDayVal = parseInt(globalFeeSettings?.feeDueDay) || DEFAULT_FEE_DUE_DAY;
      const updatedGlobal = {
        ...globalFeeSettings,
        defaultAdmissionFee: parseInt(branchFeeData.admissionFee) >= 0 ? parseInt(branchFeeData.admissionFee) : 1000,
        defaultMonthlyFee: parseInt(branchFeeData.monthlyFee) || 500,
        defaultSchoolBatchFee: parseInt(branchFeeData.schoolBatchFee) || 500,
        feeDueDay: dueDayVal
      };
      saveGlobalFeeSettings(updatedGlobal);
      await saveFeeSettingsBackend(updatedGlobal);
      setGlobalFeeSettings(updatedGlobal);

      const newMonthly = updatedGlobal.defaultMonthlyFee;
      const newSchoolBatch = updatedGlobal.defaultSchoolBatchFee;
      const newAdmission = updatedGlobal.defaultAdmissionFee;
      const shouldUpdateExisting = globalFeeSettings.updateExistingStudents ?? true;

      if (shouldUpdateExisting) {
        const currentStudents = students.length > 0 ? students : getStoredStudents();
        const globalCloudPatches = [];
        const updatedRoster = currentStudents.map(s => {
          const isSchool = (
            s.feeFrequency === 'QUARTERLY' || 
            s.billingPlan === 'SCHOOL_BATCH' || 
            s.billing_plan === 'SCHOOL_BATCH' || 
            (s.shift && s.shift.toLowerCase().includes('school'))
          );

          const applicableRate = isSchool ? newSchoolBatch : newMonthly;

          if (feeEffectiveTiming === 'NEXT_MONTH') {
            const updatedObj = {
              ...s,
              scheduled_fee_amount: applicableRate,
              scheduled_effective_month: nextMonthStr,
              next_month_fee: applicableRate,
              admissionFee: newAdmission,
              admission_fee: newAdmission
            };
            if (s.id && !String(s.id).startsWith('std-')) {
              globalCloudPatches.push({
                id: s.id,
                payload: {
                  admission_fee: newAdmission,
                  admissionFee: newAdmission
                }
              });
            }
            return updatedObj;
          } else {
            const currentPaid = parseInt(s.initialPaidAmount || s.initial_paid_amount || 0);
            const newPending = Math.max(0, applicableRate - currentPaid);
            const newFeeStatus = newPending === 0 ? 'Paid' : currentPaid > 0 ? 'Partial' : 'Pending';

            const updatedObj = {
              ...s,
              feeAmount: applicableRate,
              fee_amount: applicableRate,
              monthlyFee: applicableRate,
              monthly_fee: applicableRate,
              admissionFee: newAdmission,
              admission_fee: newAdmission,
              pendingAmount: newPending,
              pending_amount: newPending,
              feeStatus: newFeeStatus,
              fee_status: newFeeStatus,
              scheduled_fee_amount: null,
              scheduled_effective_month: null
            };

            if (s.id && !String(s.id).startsWith('std-')) {
              globalCloudPatches.push({
                id: s.id,
                payload: {
                  fee_amount: applicableRate,
                  feeAmount: applicableRate,
                  pending_amount: newPending,
                  fee_status: newFeeStatus,
                  admission_fee: newAdmission,
                  admissionFee: newAdmission
                }
              });
            }

            return updatedObj;
          }
        });

        for (let idx = 0; idx < globalCloudPatches.length; idx += 5) {
          const batch = globalCloudPatches.slice(idx, idx + 5);
          await Promise.all(
            batch.map(item => updateStudent(item.id, item.payload).catch(() => null))
          );
        }

        setStudents(updatedRoster);
        saveStoredStudents(updatedRoster);
        invalidateStudentsCache();
      }

      window.dispatchEvent(new Event('bama_fee_settings_updated'));
      window.dispatchEvent(new Event('bama_data_updated'));

      setShowGlobalFeeModal(false);
      const timingMsg = feeEffectiveTiming === 'NEXT_MONTH'
        ? `🗓️ അടുത്ത മാസം (${nextMonthStr}) മുതൽ പ്രാബല്യത്തിൽ വരും.\nനിലവിലെ കുട്ടികളുടെ ഈ മാസത്തെ ഫീസിൽ മാറ്റമില്ല.\n✨ പുതിയ അഡ്മിഷനുകൾക്ക് ഈ പുതിയ ഫീസ് ഉടൻ ബാധകമാണ്!`
        : `📅 ഈ മാസം (${currentMonthStr}) മുതൽ തന്നെ പ്രാബല്യത്തിൽ വന്നു.`;

      alert(
        `✅ അക്കാദമി ഫീസ് വിവരങ്ങൾ സേവ് ചെയ്തു:\n\n` +
        `• Regular Dojo: ₹${newMonthly} / Month\n` +
        `• School Batch: ₹${newSchoolBatch} / 3 Months\n` +
        `• Admission Fee: ₹${newAdmission}\n\n` +
        timingMsg
      );
    } catch (err) {
      console.error('Error saving fee settings:', err);
      alert('Error saving fee settings. Please check your internet connection.');
    } finally {
      setIsSavingFeeSettings(false);
    }
  };

  const STANDARD_BELT_RANKS = [
    'White Belt',
    'Yellow Belt',
    'Orange Belt',
    'Green Belt',
    'Blue Belt',
    'Purple Belt',
    'Brown Belt (4th Kyu)',
    'Brown Belt (3rd Kyu)',
    'Brown Belt (2nd Kyu)',
    'Brown Belt (1st Kyu)',
    'Black Belt (1st Dan)',
    'Black Belt (2nd Dan)'
  ];

  const getNextBeltRank = (currBelt = '') => {
    const c = String(currBelt).toLowerCase();
    for (let i = 0; i < STANDARD_BELT_RANKS.length; i++) {
      if (c.includes(STANDARD_BELT_RANKS[i].toLowerCase()) || STANDARD_BELT_RANKS[i].toLowerCase().includes(c)) {
        return STANDARD_BELT_RANKS[Math.min(i + 1, STANDARD_BELT_RANKS.length - 1)];
      }
    }
    return 'Yellow Belt';
  };

  // Submit Belt Promotion
  const handleConfirmPromotion = async (e) => {
    e.preventDefault();
    if (!promoteModalStudent) return;

    try {
      await promoteStudent(promoteModalStudent.id, {
        target_belt: promoTargetBelt,
        exam_date: promoExamDate,
        examiner: promoExaminer,
        certificate_no: promoCertNo,
        remarks: promoRemarks
      });

      const updatedList = students.map(s => {
        if (s.id === promoteModalStudent.id || s.admissionNo === promoteModalStudent.admissionNo || s.admission_no === promoteModalStudent.admission_no) {
          return {
            ...s,
            currentBelt: promoTargetBelt,
            current_belt: promoTargetBelt
          };
        }
        return s;
      });

      setStudents(updatedList);
      saveStoredStudents(updatedList);
      window.dispatchEvent(new Event('bama_data_updated'));
      window.dispatchEvent(new Event('bama_cadets_updated'));

      setDetailStudent(prev => {
        if (prev && (prev.id === promoteModalStudent.id || prev.admissionNo === promoteModalStudent.admissionNo || prev.admission_no === promoteModalStudent.admission_no)) {
          return {
            ...prev,
            currentBelt: promoTargetBelt,
            current_belt: promoTargetBelt
          };
        }
        return prev;
      });

      const parentName = promoteModalStudent.guardianName || promoteModalStudent.guardian_name || 'Parent';
      const cadetName = promoteModalStudent.name;
      const phone = (promoteModalStudent.whatsapp || promoteModalStudent.phone || '').replace(/[^0-9]/g, '');
      const waPhone = phone.length === 10 ? '91' + phone : phone;

      const text = encodeURIComponent(
        `🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n\n` +
        `🎉 *OFFICIAL BELT PROMOTION CONGRATULATIONS!*\n\n` +
        `Dear Parent (${parentName}),\n` +
        `We are thrilled to announce that cadet *${cadetName}* (${promoteModalStudent.admissionNo || promoteModalStudent.admission_no}) has successfully passed the examination and is promoted to:\n\n` +
        `🏅 *Promoted Rank:* *${promoTargetBelt}*\n` +
        `📜 *Certificate No:* *${promoCertNo}*\n` +
        `📅 *Exam Date:* *${promoExamDate}*\n` +
        `🥋 *Chief Examiner:* *${promoExaminer}*\n\n` +
        `Keep up the dedication and spirit of Karate-Do! Discipline • Respect • Excellence. OSS 🥋`
      );

      const targetCadet = promoteModalStudent;
      setPromoteModalStudent(null);
      setPromoSuccessData({
        cadetName,
        targetBelt: promoTargetBelt,
        certNo: promoCertNo,
        phone: waPhone,
        message: text
      });
    } catch (err) {
      setPromoteModalStudent(null);
    }
  };

  // Open Edit Modal & Pre-populate ALL Personal Details
  const handleOpenEditModal = (student) => {
    const rawBranch = student.branch_name || student.branch_detail?.name || student.branchName || (typeof student.branch === 'object' ? student.branch?.name : student.branch) || student.branch_id || (student.shift ? String(student.shift).split('(')[0] : '');
    const exactBranchName = getStandardBranchName(rawBranch, branchesList);
    const matchedB = (branchesList || []).find(b => 
      String(b.name).toLowerCase() === exactBranchName.toLowerCase() ||
      String(b.id) === String(student.branch_id) ||
      String(b.code).toLowerCase() === exactBranchName.toLowerCase()
    );
    const exactBranchId = matchedB ? matchedB.id : (student.branch_id || exactBranchName);

    const courseProg = resolveStudentProgram(student);
    const isKarate = courseProg.toLowerCase().includes('karate');
    const rawBelt = String(student.currentBelt || student.current_belt || '').trim();
    const resolvedBelt = isKarate
      ? (rawBelt && !['no belt', 'no_belt', 'no-belt', 'n/a', 'none'].includes(rawBelt.toLowerCase()) ? normalizeKarateBeltName(rawBelt) : 'White Belt')
      : courseProg;

    const branchShifts = getDynamicShiftOptions(exactBranchName, courseProg, branchesList);
    const resolvedShift = student.shift || (branchShifts.length > 0 ? branchShifts[0] : 'Evening Batch (5:00 PM - 7:00 PM)');

    const cleanDob = normalizeDobToISO(student.dob || student.dateOfBirth) || '';
    const computedAge = cleanDob ? calculateAgeFromDOB(cleanDob) : null;
    const rawAddr = String(student.address || '').trim();
    const rawGuard = String(student.guardianName || student.guardian_name || '').trim();
    const rawPhone = String(student.phone || '').trim();
    const rawWa = String(student.whatsapp || '').trim();
    const safePhone = isAcademyFallbackPhone(rawPhone) ? '' : rawPhone;
    const safeWa = isAcademyFallbackPhone(rawWa) ? safePhone : (rawWa || safePhone);

      const admFeeVal = student.admission_fee !== undefined ? parseInt(student.admission_fee) : (student.admissionFee !== undefined ? parseInt(student.admissionFee) : 1000);
      const admPaidFlag = admFeeVal === 0 || !!(student.admission_fee_paid ?? student.admissionFeePaid ?? true);
      const admPaidAmtVal = admPaidFlag ? admFeeVal : Math.max(0, parseInt(student.admission_fee_paid_amount ?? student.admissionFeePaidAmount ?? 0) || 0);

      setEditingStudent({
        ...student,
        program: courseProg,
        course: courseProg,
        discipline: courseProg,
        name: student.name || student.student_name || '',
        guardianName: isPlaceholderText(rawGuard) ? '' : rawGuard,
        guardian_name: isPlaceholderText(rawGuard) ? '' : rawGuard,
        occupation: student.occupation || student.guardian_occupation || '',
        phone: safePhone,
        whatsapp: safeWa,
        dob: cleanDob,
        age: computedAge !== null ? computedAge : (cleanDob ? student.age || '' : ''),
        gender: student.gender || 'Male',
        bloodGroup: student.bloodGroup || student.blood_group || 'O+',
        currentBelt: resolvedBelt,
        current_belt: resolvedBelt,
        branch: exactBranchName,
        branch_id: exactBranchId,
        branch_name: exactBranchName,
        branchName: exactBranchName,
        dojo_branch: exactBranchName,
        shift: resolvedShift,
        admissionFee: admFeeVal,
        admission_fee: admFeeVal,
        admissionFeePaid: admPaidFlag,
        admission_fee_paid: admPaidFlag,
        admissionFeePaidAmount: admPaidAmtVal,
        admission_fee_paid_amount: admPaidAmtVal,
        feeAmount: student.fee_amount ?? student.feeAmount ?? 500,
        fee_amount: student.fee_amount ?? student.feeAmount ?? 500,
        address: student.address || '',
        medicalNotes: student.medicalNotes || student.medical_notes || ''
      });
    setEditPhotoState({ rawSrc: '', zoom: 1.0, panX: 0, panY: 0 });
  };

  // Submit Update Cadet Profile (All 10+ Personal Detail Fields)
  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;

    const rawDob = String(editingStudent.dob || '').trim();
    const normalizedDob = rawDob ? normalizeDobToISO(rawDob) : null;
    if (rawDob && !normalizedDob) {
      alert('⚠️ Invalid Date of Birth. Please enter a real date (year 1940 or later, not future), or leave DOB blank.');
      return;
    }

    const editGuard = String(editingStudent.guardianName || editingStudent.guardian_name || '').trim();
    if (editGuard && isPlaceholderText(editGuard)) {
      alert('⚠️ Dummy or generic text (like "Parent" or "Paren") is not allowed for Parent / Guardian Name.');
      return;
    }

    const editPhoneErr = validateStudentPhone(editingStudent.phone, { required: true });
    if (editPhoneErr) {
      alert(`⚠️ ${editPhoneErr}`);
      return;
    }

    const editWaErr = validateStudentPhone(editingStudent.whatsapp, { required: false });
    if (editWaErr) {
      alert(`⚠️ WhatsApp: ${editWaErr}`);
      return;
    }

    const editAddr = String(editingStudent.address || '').trim();
    if (editAddr && isPlaceholderText(editAddr)) {
      alert('⚠️ Dummy or keyboard-mash text is not allowed for Address.');
      return;
    }

    setIsSavingCadet(true);

    try {
      const resolvedAge = normalizedDob
        ? calculateAgeFromDOB(normalizedDob)
        : (editingStudent.age ? parseInt(editingStudent.age, 10) || null : null);
      const existingPhoto = editingStudent.photo || editingStudent.photoUrl || ((students || []).find(s => s.id === editingStudent.id || (s.admissionNo && s.admissionNo === editingStudent.admissionNo) || (s.admission_no && s.admission_no === editingStudent.admission_no))?.photo) || '';
      const finalPhoto = editPhotoState.rawSrc ? (getCanvasDataUrl(editCanvasRef, editPhotoState.rawSrc) || editPhotoState.rawSrc) : existingPhoto;
      const initialPaid = parseInt(editingStudent.initialPaidAmount || editingStudent.initial_paid_amount || 0);
      const feeAmt = parseInt(editingStudent.feeAmount || editingStudent.fee_amount || 500);
      const admissionFeeAmt = editingStudent.admissionFee !== undefined ? Math.max(0, parseInt(editingStudent.admissionFee) || 0) : (editingStudent.admission_fee !== undefined ? Math.max(0, parseInt(editingStudent.admission_fee) || 0) : 1000);
      const isAdmissionPaid = admissionFeeAmt === 0 || !!(editingStudent.admissionFeePaid ?? editingStudent.admission_fee_paid ?? true);
      const admPaidAmt = isAdmissionPaid ? admissionFeeAmt : Math.min(admissionFeeAmt, Math.max(0, parseInt(editingStudent.admissionFeePaidAmount ?? editingStudent.admission_fee_paid_amount ?? 0) || 0));
      const pending = Math.max(0, feeAmt - initialPaid);
      const calculatedFeeStatus = pending === 0 ? 'Paid' : initialPaid > 0 ? 'Partial' : 'Pending';

      // 100% Guaranteed Target Branch Resolution from the user selection in Edit Modal
      const chosenBranchName = editingStudent.branch_name || editingStudent.branch || '';
      const matchedEditB = (branchesList || []).find(b => 
        String(b.name).toLowerCase() === String(chosenBranchName).toLowerCase() ||
        String(b.id) === String(editingStudent.branch_id) ||
        String(b.code).toLowerCase() === String(chosenBranchName).toLowerCase()
      );
      const editBranchName = matchedEditB ? matchedEditB.name : getStandardBranchName(chosenBranchName, branchesList);
      const editBranchId = matchedEditB ? matchedEditB.id : (editingStudent.branch_id || editBranchName);

      const editProg = editingStudent.program || editingStudent.course || editingStudent.discipline || 'Karate (Shotokan)';
      const editIsKarate = editProg.toLowerCase().includes('karate');
      const editRawBelt = String(editingStudent.currentBelt || editingStudent.current_belt || '').trim();
      const editHasRealBelt = Boolean(editRawBelt && !['no belt', 'no_belt', 'no-belt', 'n/a', 'none', 'null', 'undefined', ''].includes(editRawBelt.toLowerCase()));
      const finalBelt = editIsKarate ? (editHasRealBelt ? editRawBelt : 'White Belt') : 'No Belt';

      // Ensure training shift aligns with the new branch
      let editShift = editingStudent.shift || '';
      const branchShifts = getDynamicShiftOptions(editBranchName, editProg, branchesList);
      if (!editShift || (branchShifts.length > 0 && !branchShifts.includes(editShift))) {
        editShift = branchShifts.length > 0 ? branchShifts[0] : (editShift || 'Evening Batch (5:00 PM - 7:00 PM)');
      }

      const updatedData = {
        ...editingStudent,
        program: editProg,
        course: editProg,
        hasCustomFee: true,
        has_custom_fee: true,
        photo: finalPhoto,
        name: editingStudent.name,
        guardianName: editGuard,
        guardian_name: editGuard,
        occupation: editingStudent.occupation || '',
        guardian_occupation: editingStudent.occupation || '',
        phone: editingStudent.phone,
        whatsapp: editingStudent.whatsapp || editingStudent.phone,
        dob: normalizedDob,
        age: resolvedAge,
        gender: editingStudent.gender || 'Male',
        bloodGroup: editingStudent.bloodGroup || editingStudent.blood_group || 'O+',
        blood_group: editingStudent.bloodGroup || editingStudent.blood_group || 'O+',
        currentBelt: finalBelt,
        current_belt: finalBelt,
        branch: editBranchId, // UUID for Django ForeignKey
        branch_id: editBranchId,
        branch_name: editBranchName,
        branchName: editBranchName,
        dojo_branch: editBranchName,
        branch_detail: matchedEditB ? { id: matchedEditB.id, name: matchedEditB.name, code: matchedEditB.code } : { id: editBranchId, name: editBranchName },
        shift: editShift,
        admissionFee: admissionFeeAmt,
        admission_fee: admissionFeeAmt,
        admissionFeePaid: isAdmissionPaid,
        admission_fee_paid: isAdmissionPaid,
        admissionFeePaidAmount: admPaidAmt,
        admission_fee_paid_amount: admPaidAmt,
        feeFrequency: editingStudent.feeFrequency || editingStudent.fee_frequency || 'MONTHLY',
        fee_frequency: editingStudent.feeFrequency || editingStudent.fee_frequency || 'MONTHLY',
        feeCycleMonths: (editingStudent.feeFrequency || editingStudent.fee_frequency || 'MONTHLY') === 'MONTHLY' ? 1 : 3,
        feeAmount: feeAmt,
        fee_amount: feeAmt,
        pendingAmount: pending,
        pending_amount: pending,
        feeStatus: calculatedFeeStatus,
        fee_status: calculatedFeeStatus,
        address: editingStudent.address || '',
        medicalNotes: editingStudent.medicalNotes || editingStudent.medical_notes || '',
        medical_notes: editingStudent.medicalNotes || editingStudent.medical_notes || ''
      };

      const isMatch = (s) => String(s.id).trim() === String(editingStudent.id).trim() ||
        (s.admissionNo && editingStudent.admissionNo && String(s.admissionNo).trim() === String(editingStudent.admissionNo).trim()) ||
        (s.admission_no && editingStudent.admission_no && String(s.admission_no).trim() === String(editingStudent.admission_no).trim());

      // Optimistic local state update
      setStudents(prev => prev.map(s => isMatch(s) ? { ...s, ...updatedData } : s));
      if (detailStudent && isMatch(detailStudent)) {
        setDetailStudent(prev => ({ ...prev, ...updatedData }));
      }

      // Perform update with background persistence
      const saved = await updateStudent(editingStudent.id, updatedData);
      const mergedSaved = { ...updatedData, ...(saved || {}) };
      
      setStudents(prev => prev.map(s => isMatch(s) ? { ...s, ...mergedSaved } : s));
      if (detailStudent && isMatch(detailStudent)) {
        setDetailStudent(prev => ({ ...prev, ...mergedSaved }));
      }
      
      setEditingStudent(null);
      setEditPhotoState({ rawSrc: '', zoom: 1.0, panX: 0, panY: 0 });
    } catch (err) {
      console.error('Error during student update:', err);
      setEditingStudent(null);
      setEditPhotoState({ rawSrc: '', zoom: 1.0, panX: 0, panY: 0 });
    } finally {
      setIsSavingCadet(false);
    }
  };

  // Confirm Delete Student
  const handleDeleteConfirm = async () => {
    if (!deletingStudent) return;
    const stdId = deletingStudent.id;
    const admNo = deletingStudent.admissionNo || deletingStudent.admission_no;
    
    // 1. Instantly remove ONLY this specific record ID from local React UI state & localStorage
    const updatedList = students.filter(s => {
      const sId = String(s.id || '').trim();
      if (stdId) return sId !== String(stdId).trim();
      const sAdm = String(s.admissionNo || s.admission_no || '').trim();
      return !admNo || sAdm !== String(admNo).trim();
    });
    setStudents(updatedList);
    saveStoredStudents(updatedList);
    setDeletingStudent(null);
    if (detailStudent && (String(detailStudent.id) === String(stdId) || String(detailStudent.admissionNo || detailStudent.admission_no) === String(admNo))) {
      setDetailStudent(null);
    }
    if (inspectorStudent && (String(inspectorStudent.id) === String(stdId) || String(inspectorStudent.admissionNo || inspectorStudent.admission_no) === String(admNo))) {
      setInspectorStudent(updatedList.length > 0 ? updatedList[0] : null);
    }

    // 2. Permanently delete from live database
    try {
      await deleteStudent(stdId, admNo);
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  // Auto-apply scheduled fees if current date has reached or passed effective month
  useEffect(() => {
    if (!students || students.length === 0) return;
    const now = new Date();
    const currentMonthIdx = now.getMonth();
    const currentYear = now.getFullYear();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    let hasChanges = false;
    const updated = students.map(s => {
      if (s.scheduled_fee_amount && s.scheduled_effective_month) {
        const parts = s.scheduled_effective_month.split(' ');
        const sMonthName = parts[0];
        const sYear = parseInt(parts[1]) || currentYear;
        const sMonthIdx = monthNames.indexOf(sMonthName);
        if (sMonthIdx !== -1 && (currentYear > sYear || (currentYear === sYear && currentMonthIdx >= sMonthIdx))) {
          hasChanges = true;
          const newRate = parseInt(s.scheduled_fee_amount);
          return {
            ...s,
            feeAmount: newRate,
            fee_amount: newRate,
            monthlyFee: newRate,
            monthly_fee: newRate,
            scheduled_fee_amount: null,
            scheduled_effective_month: null
          };
        }
      }
      return s;
    });

    if (hasChanges) {
      setStudents(updated);
      saveStoredStudents(updated);
    }
  }, [students?.length]);

  // Filter cadets based on Search, Belt, Branch, Shift Batch, Category, and Selected Tab
  const filteredStudents = students.filter(s => {
    const matchesSearch = matchStudentSearch(s, search);
    const matchesBelt = selectedBelt === 'ALL' || (s.currentBelt || s.current_belt) === selectedBelt;
    
    // Strict & Bulletproof Branch Filtering (Supports all 11 branches & Active Branch Scope)
    const getCadetBranchKey = (cadet) => {
      if (!cadet) return '';
      const bObj = cadet.branch_detail || (typeof cadet.branch === 'object' ? cadet.branch : null);
      const bObjName = bObj ? (bObj.name || bObj.title || '') : '';
      const bId = cadet.branch_id || (typeof cadet.branch === 'object' ? cadet.branch?.id : '');
      const rawBranch = cadet.branch_name || cadet.branchName || cadet.dojo_branch || cadet.dojoBranch || cadet.branch_dojo || bObjName || cadet.branch || '';
      const bStr = (String(rawBranch) + ' ' + String(bId) + ' ' + String(cadet.branch || '') + ' ' + String(cadet.shift || '')).toLowerCase().trim();

      if (bStr.includes('kick')) return 'kickboxing_pulikkal';
      if (bStr.includes('chanda') || bStr.includes('gmup')) return 'chanda';
      if (bStr.includes('ansar')) return 'ansar';
      if (bStr.includes('kanjiraparaba') || bStr.includes('gmlp')) return 'kanjiraparaba';
      if (bStr.includes('pengad') || bStr.includes('btmamups') || bStr.includes('btamup')) return 'pengad';
      if (bStr.includes('ganapath')) return 'ganapath';
      if (bStr.includes('airport')) return 'airport';
      if (bStr.includes('koonolmadu') || bStr.includes('koonol') || bStr.includes('dojo-12') || bStr.includes('4d38ae92')) return 'koonolmadu';
      if (bStr.includes('neerad') || (bStr.includes('amlp') && !bStr.includes('koonol'))) return 'neerad';
      if (bStr.includes('chungam') || bStr.includes('cgm') || bStr.includes('dojo-02')) return 'chungam';
      if (bStr.includes('mongam') || bStr.includes('dojo-03')) return 'mongam';
      if (bStr.includes('feroke') || bStr.includes('dojo-04')) return 'feroke';
      if (bStr.includes('pulikkal') || bStr.includes('plk') || bStr.includes('dojo-01') || bStr.includes('head office')) return 'pulikkal';
      
      return rawBranch ? String(rawBranch).toLowerCase().trim() : '';
    };

    const cadetBranchKey = getCadetBranchKey(s);
    
    // Active Branch Resolution
    const userRole = user?.role || '';
    const isSuperAdmin = userRole === 'SUPER_ADMIN' || userRole === 'ADMIN' || userRole === 'HEAD_OFFICE';

    let activeScope = 'ALL';
    if (selectedBranch) {
      activeScope = selectedBranch;
    } else if (activeBranch) {
      activeScope = activeBranch;
    }

    const scopeLower = String(activeScope).toLowerCase().trim();
    let matchesBranch = true;

    if (scopeLower && !scopeLower.includes('all')) {
      const targetBranchObj = (branchesList || []).find(b => 
        String(b.id || '').toLowerCase().trim() === scopeLower ||
        String(b.code || '').toLowerCase().trim() === scopeLower ||
        String(b.name || '').toLowerCase().trim() === scopeLower
      );

      if (targetBranchObj) {
        const isHeadOffice = !!(targetBranchObj.is_head_office || targetBranchObj.isHeadOffice || targetBranchObj.code === 'PLK-01');
        if (isHeadOffice) {
          matchesBranch = (cadetBranchKey === 'pulikkal');
        } else {
          const targetId = String(targetBranchObj.id || '').toLowerCase().trim();
          const targetCode = String(targetBranchObj.code || '').toLowerCase().trim();
          const targetName = String(targetBranchObj.name || '').toLowerCase().trim();
          const sId = String(s.branch_id || (typeof s.branch === 'object' ? s.branch?.id : '') || s.branch_detail?.id || '').toLowerCase().trim();
          const sCode = String(s.branch_code || s.branch_detail?.code || '').toLowerCase().trim();
          const sName = String(s.branch_name || s.branchName || (typeof s.branch === 'object' ? s.branch?.name : s.branch) || s.branch_detail?.name || '').toLowerCase().trim();
          matchesBranch = (targetId && sId && targetId === sId) || (targetCode && sCode && targetCode === sCode) || (targetName && sName && targetName === sName) || (targetName && cadetBranchKey && cadetBranchKey === getCadetBranchKey({ branch_name: targetName }));
        }
      } else if (scopeLower.includes('kick')) {
        matchesBranch = (cadetBranchKey === 'kickboxing_pulikkal');
      } else if (scopeLower.includes('chanda') || scopeLower.includes('gmup')) {
        matchesBranch = (cadetBranchKey === 'chanda');
      } else if (scopeLower.includes('ansar')) {
        matchesBranch = (cadetBranchKey === 'ansar');
      } else if (scopeLower.includes('kanjiraparaba') || scopeLower.includes('gmlp')) {
        matchesBranch = (cadetBranchKey === 'kanjiraparaba');
      } else if (scopeLower.includes('pengad') || scopeLower.includes('btmamups') || scopeLower.includes('btamup')) {
        matchesBranch = (cadetBranchKey === 'pengad');
      } else if (scopeLower.includes('ganapath')) {
        matchesBranch = (cadetBranchKey === 'ganapath');
      } else if (scopeLower.includes('airport')) {
        matchesBranch = (cadetBranchKey === 'airport');
      } else if (scopeLower.includes('koonolmadu') || scopeLower.includes('koonol') || scopeLower.includes('dojo-12')) {
        matchesBranch = (cadetBranchKey === 'koonolmadu');
      } else if (scopeLower.includes('neerad') || (scopeLower.includes('amlp') && !scopeLower.includes('koonol'))) {
        matchesBranch = (cadetBranchKey === 'neerad');
      } else if (scopeLower.includes('chungam') || scopeLower.includes('cgm') || scopeLower.includes('dojo-02')) {
        matchesBranch = (cadetBranchKey === 'chungam');
      } else if (scopeLower.includes('mongam') || scopeLower.includes('dojo-03')) {
        matchesBranch = (cadetBranchKey === 'mongam');
      } else if (scopeLower.includes('feroke') || scopeLower.includes('dojo-04')) {
        matchesBranch = (cadetBranchKey === 'feroke');
      } else if (scopeLower.includes('pulikkal') || scopeLower.includes('plk') || scopeLower.includes('head office')) {
        matchesBranch = (cadetBranchKey === 'pulikkal');
      } else {
        const cadetBranchName = String(s.branch_name || s.branch || s.branch_id || '').toLowerCase().trim();
        matchesBranch = (cadetBranchKey === scopeLower || cadetBranchName === scopeLower || String(s.branch_id) === String(activeScope));
      }
    }

    const cadetShift = s.shift || 'Evening Batch (5:00 PM - 7:00 PM)';
    const matchesShiftFilter = matchesShift(cadetShift, selectedShift);

    const cadetCat = s.category || (s.age <= 13 ? 'Kids' : s.age <= 17 ? 'Teens' : 'Adults');
    const matchesCategory = selectedCategory === 'ALL' || cadetCat.toLowerCase() === selectedCategory.toLowerCase();

    const isSchool = (
      s.feeFrequency === 'QUARTERLY' || 
      s.billingPlan === 'SCHOOL_BATCH' || 
      s.billing_plan === 'SCHOOL_BATCH' || 
      (s.shift && s.shift.toLowerCase().includes('school'))
    );
    let matchesPlan = true;
    if (selectedBillingPlan === 'REGULAR') matchesPlan = !isSchool;
    if (selectedBillingPlan === 'SCHOOL_BATCH') matchesPlan = isSchool;

    // Program / Course Discipline Filter
    const cadetProg = resolveStudentProgram(s);
    const matchesProgram = selectedProgram === 'ALL' || 
      cadetProg.toLowerCase().includes(selectedProgram.toLowerCase()) || 
      selectedProgram.toLowerCase().includes(cadetProg.toLowerCase());

    // Tab Filter
    const isInactive = s.status === 'Inactive';
    const totalAdmFee = parseFloat(s.admissionFee ?? s.admission_fee ?? 1000);
    const paidAdmFee = parseFloat(s.admissionFeePaidAmount ?? s.admission_fee_paid_amount ?? 0);
    const isAdmissionFeePending = totalAdmFee > 0 && (s.admissionFeePaid === false || s.admission_fee_paid === false || paidAdmFee < totalAdmFee);
    let matchesTab = true;
    if (selectedTab === 'Active') matchesTab = !isInactive;
    if (selectedTab === 'Inactive') matchesTab = isInactive;
    if (selectedTab === 'AdmissionFeePending') matchesTab = isAdmissionFeePending;
    if (selectedTab === 'MissingInfo') matchesTab = needsProfileUpdate(s).needsAttention;

    // Global Search Override: If user specifically searches for a cadet by name, admission no, or phone,
    // ensure matching cadets are never hidden by active branch or shift filter!
    const hasSearch = search && search.trim().length > 0;
    if (hasSearch && matchesSearch) {
      return matchesBelt && matchesProgram && matchesCategory && matchesPlan && matchesTab;
    }

    return matchesSearch && matchesBelt && matchesBranch && matchesProgram && matchesShiftFilter && matchesCategory && matchesPlan && matchesTab;
  });

  // Pagination Calculations (10 per page)
  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage) || 1;
  const indexOfLastStudent = Math.min(currentPage * itemsPerPage, filteredStudents.length);
  const indexOfFirstStudent = (currentPage - 1) * itemsPerPage;
  const currentPaginatedStudents = filteredStudents.slice(indexOfFirstStudent, indexOfLastStudent);

  // Export Branch / Filtered Cadets List as Excel / CSV
  const handleExportCadetsCSV = () => {
    if (!filteredStudents || filteredStudents.length === 0) {
      alert("ഡൗൺലോഡ് ചെയ്യാൻ കുട്ടികൾ ആരുമില്ല (No cadets found to download).");
      return;
    }

    const branchLabel = selectedBranch && selectedBranch !== 'ALL' 
      ? String(selectedBranch).replace(/[^a-zA-Z0-9_-]/g, '_') 
      : (activeBranch && activeBranch !== 'ALL' ? String(activeBranch).replace(/[^a-zA-Z0-9_-]/g, '_') : 'All_Branches');
    const dateStr = new Date().toISOString().split('T')[0];
    const filename = `BAMA_${branchLabel}_Cadets_${dateStr}.csv`;

    const headers = [
      'Sl No',
      'Admission No',
      'Student Name',
      'Father / Guardian Name',
      'Relationship',
      'Mobile Number',
      'WhatsApp Number',
      'Belt Rank',
      'Training Shift / Batch',
      'Discipline / Course',
      'Branch Dojo',
      'Gender',
      'Age',
      'Blood Group',
      'Fee Status',
      'Last Paid Month',
      'Admission Date'
    ];

    const rows = filteredStudents.map((s, idx) => {
      const bObj = s.branch_detail || (typeof s.branch === 'object' ? s.branch : null);
      const bName = s.branch_name || s.branchName || bObj?.name || (typeof s.branch === 'string' ? s.branch : '');
      const fatherName = s.guardianName || s.guardian_name || s.fatherName || s.father_name || s.parent_name || '';
      const relationship = s.relationship || (fatherName ? 'Father' : '');
      const mobileNum = s.phone || s.mobile || s.phoneNumber || s.phone_number || s.contact || '';
      const whatsappNum = s.whatsapp || mobileNum || '';

      return [
        idx + 1,
        s.admissionNo || s.admission_no || s.admissionNumber || s.admission_number || '',
        s.name || s.student_name || '',
        fatherName,
        relationship,
        mobileNum,
        whatsappNum,
        s.currentBelt || s.current_belt || '',
        s.shift || '',
        resolveStudentProgram(s),
        bName,
        s.gender || '',
        s.age || '',
        s.bloodGroup || s.blood_group || '',
        s.feeStatus || s.fee_status || '',
        s.last_fee_month || s.lastFeeMonth || '',
        s.dateOfJoining || s.date_of_joining || ''
      ];
    });

    const csvContent = "\uFEFF" + [
      headers.map(h => `"${h}"`).join(','),
      ...rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Quick Printable PDF Cadets Roster
  const handlePrintCadetsList = () => {
    if (!filteredStudents || filteredStudents.length === 0) {
      alert("പ്രിന്റ് ചെയ്യാൻ കുട്ടികൾ ആരുമില്ല (No cadets found to print).");
      return;
    }

    const branchLabel = selectedBranch && selectedBranch !== 'ALL' 
      ? selectedBranch 
      : (activeBranch && activeBranch !== 'ALL' ? activeBranch : 'All Branches (Central Academy)');
    const dateStr = new Date().toLocaleDateString('en-GB');

    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('പോപ്പ്-അപ്പ് അനുവദിക്കുക (Please allow browser popups to print).');
      return;
    }

    const rowsHtml = filteredStudents.map((s, idx) => {
      const adm = s.admissionNo || s.admission_no || s.admissionNumber || '-';
      const name = s.name || s.student_name || '';
      const father = s.guardianName || s.guardian_name || s.fatherName || s.father_name || '-';
      const phone = s.phone || s.mobile || '-';
      const belt = s.currentBelt || s.current_belt || '-';
      const shift = s.shift || '-';
      const fee = s.feeStatus || s.fee_status || 'Pending';
      return `
        <tr>
          <td style="text-align:center; padding: 6px 8px; border: 1px solid #ddd; font-weight:bold;">${idx + 1}</td>
          <td style="text-align:center; padding: 6px 8px; border: 1px solid #ddd; font-family: monospace; font-weight:bold;">${adm}</td>
          <td style="padding: 6px 8px; border: 1px solid #ddd; font-weight: bold; font-size: 11.5px;">${name}</td>
          <td style="padding: 6px 8px; border: 1px solid #ddd; font-weight: 600; color: #1f2937;">${father}</td>
          <td style="text-align:center; padding: 6px 8px; border: 1px solid #ddd; font-family: monospace; font-weight:bold; color: #0284c7;">${phone}</td>
          <td style="text-align:center; padding: 6px 8px; border: 1px solid #ddd; font-weight: 600;">${belt}</td>
          <td style="padding: 6px 8px; border: 1px solid #ddd;">${shift}</td>
          <td style="text-align:center; padding: 6px 8px; border: 1px solid #ddd; font-weight:bold; color: ${fee === 'Paid' ? '#059669' : '#dc2626'};">${fee}</td>
        </tr>
      `;
    }).join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>BAMA Cadets Roster - ${branchLabel}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 11px; color: #111; margin: 20px; }
          .header { text-align: center; margin-bottom: 16px; border-bottom: 2px solid #b91c1c; padding-bottom: 10px; }
          h1 { margin: 0; font-size: 18px; color: #b91c1c; text-transform: uppercase; letter-spacing: 0.5px; }
          h2 { margin: 4px 0 0; font-size: 13px; color: #374151; }
          p { margin: 4px 0 0; color: #6b7280; font-size: 10px; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          th { background-color: #f3f4f6; color: #1f2937; padding: 7px 8px; font-size: 10px; text-transform: uppercase; border: 1px solid #ddd; }
          tr:nth-child(even) { background-color: #fbfbfb; }
          @media print {
            body { margin: 8mm; }
            button { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>Brave Academy of Martial Arts (B.A.M.A)</h1>
          <h2>Branch Cadets Roster: ${branchLabel}</h2>
          <p>Total Enrolled: ${filteredStudents.length} Cadets • Generated: ${dateStr}</p>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 35px;">#</th>
              <th style="width: 80px;">Adm No</th>
              <th>Student Name</th>
              <th>Father / Guardian Name</th>
              <th style="width: 105px;">Mobile Number</th>
              <th style="width: 90px;">Belt</th>
              <th>Shift / Batch</th>
              <th style="width: 65px;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 500);
  };

  const renderPromoteModal = () => {
    return (
      <>
        {promoteModalStudent && (
          <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-lg bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => setPromoteModalStudent(null)}
                className="absolute top-5 right-5 text-gray-400 hover:text-gray-900 transition p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3.5 border-b border-gray-100 pb-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shadow-sm flex-shrink-0">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-gray-900 leading-tight">Promote Cadet Belt Rank</h3>
                  <p className="text-xs text-gray-500 font-medium">Record examination result & upgrade cadet belt rank in real-time.</p>
                </div>
              </div>

              {/* Cadet Info Summary Box */}
              <div className="p-4 bg-gradient-to-r from-emerald-50/70 via-teal-50/40 to-white border-2 border-emerald-200/90 rounded-2xl flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-3">
                  {promoteModalStudent.photo ? (
                    <img src={promoteModalStudent.photo} alt={promoteModalStudent.name} className="w-12 h-12 rounded-full object-cover border-2 border-emerald-500 shadow-sm" />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-emerald-600 text-white font-black text-lg flex items-center justify-center shadow-sm">
                      {promoteModalStudent.name ? promoteModalStudent.name.charAt(0).toUpperCase() : 'C'}
                    </div>
                  )}
                  <div>
                    <h4 className="font-black text-gray-900 text-sm leading-tight">{promoteModalStudent.name}</h4>
                    <span className="text-[11px] text-gray-600 font-mono font-bold block">
                      {promoteModalStudent.admissionNo || promoteModalStudent.admission_no} • {promoteModalStudent.branch_name || promoteModalStudent.branch || 'Head Office'}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[9px] text-gray-400 font-bold uppercase block">Current Belt</span>
                  <span className="px-2.5 py-1 bg-white text-gray-800 font-bold rounded-lg border border-gray-200 text-xs shadow-xs inline-block">
                    🥋 {promoteModalStudent.currentBelt || promoteModalStudent.current_belt || 'White Belt'}
                  </span>
                </div>
              </div>

              <form onSubmit={handleConfirmPromotion} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-gray-700 font-bold mb-1 text-emerald-800 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Promoted Belt Rank *
                    </label>
                    <select
                      required
                      value={promoTargetBelt}
                      onChange={(e) => setPromoTargetBelt(e.target.value)}
                      className="w-full bg-emerald-50/50 border-2 border-emerald-300 rounded-xl px-3 py-2.5 text-emerald-900 font-black text-xs focus:bg-white focus:outline-none focus:border-emerald-500 cursor-pointer shadow-xs"
                    >
                      {STANDARD_BELT_RANKS.map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-gray-500" /> Exam Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={promoExamDate}
                      onChange={(e) => setPromoExamDate(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-gray-900 font-bold text-xs focus:bg-white focus:outline-none focus:border-emerald-500 shadow-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-gray-500" /> Chief Examiner *
                    </label>
                    <input
                      type="text"
                      required
                      value={promoExaminer}
                      onChange={(e) => setPromoExaminer(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-gray-900 font-medium text-xs focus:bg-white focus:outline-none focus:border-emerald-500 shadow-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-gray-500" /> Certificate No
                    </label>
                    <input
                      type="text"
                      value={promoCertNo}
                      onChange={(e) => setPromoCertNo(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-gray-900 font-mono font-bold text-xs focus:bg-white focus:outline-none focus:border-emerald-500 shadow-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">Remarks / Merit Notes</label>
                  <input
                    type="text"
                    value={promoRemarks}
                    onChange={(e) => setPromoRemarks(e.target.value)}
                    placeholder="e.g. Excellent Kata performance & sparring form"
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-gray-900 text-xs focus:bg-white focus:outline-none focus:border-emerald-500 shadow-xs"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setPromoteModalStudent(null)}
                    className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-black text-xs shadow-md shadow-emerald-500/25 flex items-center gap-2 transform hover:-translate-y-0.5 transition cursor-pointer"
                  >
                    <Award className="w-4 h-4" /> Confirm Belt Promotion 🥋
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* PROMOTION SUCCESS POPUP WITH WHATSAPP AND CLOSE BUTTON */}
        {promoSuccessData && (
          <div className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
            <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 border-2 border-emerald-400 space-y-5 shadow-2xl text-center relative">
              <button
                type="button"
                onClick={() => setPromoSuccessData(null)}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-900 transition p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-700 border-2 border-emerald-300 flex items-center justify-center mx-auto shadow-md">
                <Award className="w-8 h-8 text-emerald-600" />
              </div>

              <div className="space-y-1">
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider font-mono">
                  🎉 PROMOTION SUCCESSFUL
                </span>
                <h3 className="text-xl font-black text-gray-900 pt-2">
                  {promoSuccessData.cadetName} Promoted!
                </h3>
                <p className="text-xs text-gray-600 font-medium">
                  Successfully upgraded to <strong className="text-emerald-700 font-bold">{promoSuccessData.targetBelt}</strong> in Academy Database.
                </p>
              </div>

              <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200 text-xs text-gray-600 space-y-1.5 text-left">
                <div className="flex justify-between">
                  <span className="text-gray-500 font-medium">Promoted Belt:</span>
                  <strong className="text-emerald-800 font-bold">🥋 {promoSuccessData.targetBelt}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 font-medium">Certificate No:</span>
                  <strong className="font-mono text-gray-900">{promoSuccessData.certNo}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 font-medium">Parent Contact:</span>
                  <strong className="font-mono text-emerald-700">+{promoSuccessData.phone}</strong>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    openWhatsApp({ phone: promoSuccessData.phone, message: promoSuccessData.message });
                    setPromoSuccessData(null);
                  }}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Send WhatsApp Notice</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPromoSuccessData(null)}
                  className="py-3 px-5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  ✕ Close
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  };

  // FULL DEDICATED CADET 360° PROFILE & FINANCIAL DUES DASHBOARD PAGE VIEW
  const renderDetailView = () => {
    if (!detailStudent) return null;
    const std = detailStudent;
    const stdProg = resolveStudentProgram(std);
    const isKarate = stdProg.toLowerCase().includes('karate');
    const rawBelt = String(std.currentBelt || std.current_belt || '').trim();
    const hasRealBelt = Boolean(rawBelt && !['no belt', 'no_belt', 'no-belt', 'n/a', 'none', 'null', 'undefined', ''].includes(rawBelt.toLowerCase()));
    const canPromote = isKarate && hasRealBelt;
    const detailLedgerSummary = buildCadetFeeSummary(std, globalFeeSettings);
    const monthlyRate = detailLedgerSummary.feeRate;
    const admFee = detailLedgerSummary.admissionFee;
    const admPaid = detailLedgerSummary.admissionPaid;
    const admPending = detailLedgerSummary.admissionPending;

    const monthlyPaid = detailLedgerSummary.tuitionPaidTotal;
    const monthlyPending = detailLedgerSummary.tuitionPendingTotal;
    const totalPending = detailLedgerSummary.totalPending;
    const totalCollected = detailLedgerSummary.totalPaid;

    const parentName = std.guardianName || std.guardian_name || 'Parent';
    const contactPhone = std.phone || 'N/A';
    const cleanPhone = (std.whatsapp || std.phone || '').replace(/[^0-9]/g, '');

    const sendWhatsAppStatement = () => {
      const isQuarterlyStmt = detailLedgerSummary.isQuarterly;
      const formatStmtPeriod = (p) => {
        if (isQuarterlyStmt) {
          return `${p.label} (${Array.isArray(p.months) && p.months.length > 0 ? p.months.join(', ') : p.period})`;
        }
        return p.label;
      };
      const clearedLabels = (detailLedgerSummary.paidPeriods || []).map(formatStmtPeriod);
      const dueLabels = (detailLedgerSummary.duePeriods || []).map((p) => (
        `${formatStmtPeriod(p)} (₹${p.pendingAmount})`
      ));
      const pendingSummaryTags = [
        ...(detailLedgerSummary.duePeriods || []).map(formatStmtPeriod),
        ...(admPending > 0 ? [`Admission Fee ₹${admPending}`] : []),
      ];

      const text = 
        `🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n\n` +
        `📌 *OFFICIAL CADET 360° STATEMENT & FEE SUMMARY*\n` +
        `Cadet Name: *${std.name}*\n` +
        `Admission No: *${std.admissionNo || std.admission_no}*\n` +
        `Rank: *${std.currentBelt || std.current_belt || 'White Belt'}*\n` +
        `Branch Dojo: *${std.branch_name || std.branch || 'Pulikkal Head Office'}*\n` +
        `Shift: *${std.shift || 'Evening Batch'}*\n` +
        `Billing Plan: *${isQuarterlyStmt ? 'School Batch (3-Month Term Plan)' : 'Regular Dojo (Monthly Plan)'}*\n\n` +
        `📋 *FINANCIAL DUES BREAKDOWN:*\n` +
        (admFee === 0 
          ? `• Admission Fee: *🎁 FREE / WAIVED (₹0)*\n` 
          : `• Admission Fee: *₹${admFee}* (Paid: *₹${admPaid}*, Pending: *₹${admPending}*)\n`) +
        `• ${isQuarterlyStmt ? 'School Batch Term Fee' : 'Monthly Tuition Fee'}: *₹${monthlyRate}${isQuarterlyStmt ? ' / 3 Mos' : ' / Mo'}* (Paid: *₹${monthlyPaid}*, Pending: *₹${monthlyPending}*)\n` +
        (clearedLabels.length > 0 ? `• ✅ Cleared ${isQuarterlyStmt ? 'Terms' : 'Months'}: *${clearedLabels.join(', ')}*\n` : '') +
        (dueLabels.length > 0 ? `• ⚠️ Pending / Overdue: *${dueLabels.join(', ')}*\n` : '') +
        `-----------------------------------\n` +
        `💰 *TOTAL OUTSTANDING BALANCE: ₹${totalPending}*\n\n` +
        (totalPending === 0 
          ? `✅ All dues are 100% cleared! Thank you. OSS 🥋` 
          : `Dear Parent (${parentName}), kindly clear the pending dues of ₹${totalPending}${pendingSummaryTags.length > 0 ? ` (${pendingSummaryTags.join(', ')})` : ''} at the academy office or via GooglePay to +91 95440 85442. OSS 🥋`);

      openWhatsApp({
        phone: cleanPhone || contactPhone,
        message: text
      });
    };

    return (
      <div className="space-y-5 animate-in fade-in duration-150">
        
        {/* 1. TOP HEADER & NAVIGATION BAR */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/90 shadow-sm space-y-4">
          
          {/* Top Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3.5">
            <button
              type="button"
              onClick={() => {
                setDetailStudent(null);
                setSelectedDuesMonths([]);
                setSettleSuccessMsg('');
              }}
              className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer"
            >
              <span>←</span>
              <span>Back to Cadets List</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openWhatsApp({ 
                  phone: cleanPhone || contactPhone, 
                  message: `🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n\nOSS Parent of Cadet *${std.name}* (${std.admissionNo || std.admission_no}).\nRank: *${std.currentBelt || std.current_belt || 'White Belt'}*\nBranch: *${std.branch_name || std.branch || 'Head Office'}*\n\nGreetings from BAMA Academy office! How can we assist you today? OSS 🥋` 
                })}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>

              <a
                href={`tel:${contactPhone}`}
                className="px-3.5 py-2 bg-white hover:bg-gray-50 text-gray-700 rounded-xl font-bold text-xs border border-gray-200 flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Call</span>
              </a>

              <button
                type="button"
                onClick={() => setActiveCardStudent(std)}
                className="px-3.5 py-2 bg-white hover:bg-gray-50 text-gray-700 rounded-xl font-bold text-xs border border-gray-200 flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-amber-600" />
                <span>ID Card</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenEditModal(std)}
                className="px-3.5 py-2 bg-white hover:bg-blue-50 text-blue-700 rounded-xl font-bold text-xs border border-blue-200 flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                onClick={() => setDeletingStudent(std)}
                className="px-3 py-2 bg-white hover:bg-red-50 text-red-600 rounded-xl font-bold text-xs border border-red-200 flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Cadet Profile Overview */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl p-0.5 bg-gradient-to-br from-amber-400 to-amber-600 shadow-sm flex-shrink-0">
                {std.photo ? (
                  <img src={std.photo} alt={std.name} className="w-full h-full object-cover rounded-[14px]" />
                ) : (
                  <div className="w-full h-full bg-gray-900 rounded-[14px] flex items-center justify-center font-black text-amber-400 text-2xl">
                    {std.name ? std.name.charAt(0).toUpperCase() : 'C'}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black text-gray-900 capitalize tracking-tight">
                    {std.name}
                  </h1>

                  {/* Course / Program Badge */}
                  <span className="px-2.5 py-0.5 rounded-lg bg-red-50 text-red-900 border border-red-200 text-xs font-black">
                    {stdProg.toLowerCase().includes('boxing') && !stdProg.toLowerCase().includes('kick') ? '🥊 Boxing' :
                     stdProg.toLowerCase().includes('kick') ? '💥 Kick Boxing' :
                     stdProg.toLowerCase().includes('fitness') ? '🏋️‍♂️ Fitness Training' :
                     stdProg.toLowerCase().includes('defense') ? '🛡️ Self Defense' :
                     stdProg.toLowerCase().includes('ladies') ? '🧕 Ladies Special Batch' :
                     stdProg.toLowerCase().includes('personal') ? '👑 Personal Training (1-on-1)' :
                     '🥋 Karate (Shotokan)'}
                  </span>

                  {/* Belt Badge & Promote Button - ONLY FOR VALID KARATE BELTS (NEVER RENDER NO BELT) */}
                  {canPromote && (
                    <>
                      <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black uppercase">
                        🥋 {rawBelt}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenPromoteModal(std)}
                        className="px-2.5 py-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-black flex items-center gap-1 shadow-sm transition cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>Promote Belt ➔</span>
                      </button>
                    </>
                  )}

                  {/* Prominently Highlighted Status Badge */}
                  {(() => {
                    const statusVal = String(std.status || 'Active').trim();
                    const isSuspended = statusVal.toLowerCase() === 'suspended';
                    const isInactive = statusVal.toLowerCase() === 'inactive';
                    
                    if (isSuspended) {
                      return (
                        <span className="px-3 py-1 rounded-xl bg-gradient-to-r from-rose-600 to-red-700 text-white font-black text-xs shadow-md shadow-rose-600/20 inline-flex items-center gap-1.5 uppercase">
                          <span className="w-2 h-2 rounded-full bg-white" />
                          SUSPENDED
                        </span>
                      );
                    }
                    if (isInactive) {
                      return (
                        <span className="px-3 py-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-black text-xs shadow-md shadow-amber-500/20 inline-flex items-center gap-1.5 uppercase">
                          <span className="w-2 h-2 rounded-full bg-white" />
                          INACTIVE
                        </span>
                      );
                    }
                    return (
                      <span className="px-3 py-1 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs shadow-md shadow-emerald-500/20 inline-flex items-center gap-1.5 uppercase">
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                        ACTIVE CADET
                      </span>
                    );
                  })()}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 font-medium">
                  <span className="font-mono bg-gray-100 text-gray-800 border border-gray-200 px-2 py-0.5 rounded-md font-bold">
                    {std.admissionNo || std.admission_no}
                  </span>
                  <span>•</span>
                  <span>{std.branch_name || std.branch || 'Head Office'}</span>
                  <span>•</span>
                  <span>{std.shift || 'Evening Batch'}</span>
                  <span>•</span>
                  <span>{std.category || (std.age <= 13 ? 'Kids' : std.age <= 17 ? 'Teens' : 'Adults')}</span>
                </div>
              </div>
            </div>

            {/* Quick Balance Status */}
            <div className="text-left sm:text-right bg-gray-50 border border-gray-200 rounded-xl p-3">
              <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider block">Financial Status</span>
              <span className={`text-base sm:text-lg font-black font-mono ${totalPending === 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {totalPending === 0 ? '✓ Cleared (₹0 Due)' : `₹${totalPending.toLocaleString()} Pending`}
              </span>
            </div>
          </div>

        </div>

        {/* 2. MAIN TWO-COLUMN CLEAN SINGLE-PAGE DASHBOARD */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          
          {/* LEFT COLUMN: CADET & GUARDIAN BIO */}
          <div className="space-y-5">
            
            {/* Bio Card */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm space-y-3.5 text-xs">
              <h3 className="font-black text-gray-900 uppercase tracking-wider flex items-center gap-2 border-b border-gray-100 pb-2">
                <Users className="w-4 h-4 text-blue-600" /> Cadet & Guardian Bio
              </h3>

              <div className="space-y-2.5 font-medium">
                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Cadet Status:</span>
                  <span className="px-2.5 py-0.5 rounded-md font-black text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    {std.status || 'Active'}
                  </span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Enrolled Course:</span>
                  <strong className="text-red-700 font-black flex items-center gap-1">{stdProg}</strong>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Parent / Guardian:</span>
                  <strong className="text-gray-900 font-black">{std.guardianName || std.guardian_name || 'N/A'}</strong>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Relationship:</span>
                  <span className="text-gray-800">{std.relationship || 'Father'}</span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Guardian Occupation:</span>
                  <span className="text-gray-800">{std.occupation || std.guardian_occupation || 'N/A'}</span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Contact Phone:</span>
                  <a href={`tel:${std.phone}`} className="text-emerald-700 font-mono font-bold hover:underline flex items-center gap-1">
                    <Phone className="w-3 h-3" /> {std.phone || 'N/A'}
                  </a>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">WhatsApp:</span>
                  <span className="text-gray-900 font-mono font-bold">{std.whatsapp || std.phone || 'N/A'}</span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Age & Gender:</span>
                  <span className="text-gray-800">
                    {(() => {
                      const liveAge = calculateAgeFromDOB(std.dob);
                      if (liveAge !== null) return `${liveAge} Yrs`;
                      if (isValidStudentDOB(std.dob) && std.age) return `${std.age} Yrs`;
                      return 'Age N/A';
                    })()} • {std.gender || 'Male'}
                  </span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Date of Birth:</span>
                  <span className="text-gray-800 font-mono">
                    {isValidStudentDOB(std.dob) ? normalizeDobToISO(std.dob) : 'Pending / Unverified'}
                  </span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2 items-center">
                  <span className="text-gray-500 flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5 text-rose-600" /> Blood Group:
                  </span>
                  <span className="px-2.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-black text-xs inline-flex items-center gap-1 shadow-2xs">
                    🩸 {std.bloodGroup || std.blood_group || 'Not Specified'}
                  </span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Date Joined:</span>
                  <span className="text-gray-800 font-mono">{std.joiningDate || std.joining_date || '2026-01-01'}</span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Training Shift:</span>
                  <span className="text-gray-900 font-bold">{std.shift || 'Evening Batch'}</span>
                </div>

                <div className="flex justify-between border-b border-gray-50 pb-2">
                  <span className="text-gray-500">Dojo Branch:</span>
                  <span className="text-gray-900 font-bold">{std.branch_name || std.branch || 'Head Office'}</span>
                </div>
              </div>

              {/* Residential Address Block */}
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-1 mt-3">
                <span className="text-gray-500 font-black text-[10px] uppercase tracking-wider flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-red-500" /> Residential Address:
                </span>
                <p className="text-gray-900 font-bold text-xs leading-relaxed">
                  {std.address || std.residential_address || std.location || `${std.branch_name || 'Pulikkal'}, Malappuram, Kerala`}
                </p>
              </div>

            </div>

          </div>

          {/* RIGHT COLUMN: FINANCIAL HUB & DUES LEDGER */}
          <div className="lg:col-span-2 space-y-5">
            
            {/* Outstanding Balance Banner (Synced with Cadet Portal Ledger) */}
            {(() => {
              const ledgerSummary = buildCadetFeeSummary(std, globalFeeSettings);
              const isQuarterly = ledgerSummary.isQuarterly;
              const effectiveTotalPending = ledgerSummary.totalPending;

              return (
                <div className={`p-4 sm:p-5 rounded-2xl border ${
                  effectiveTotalPending === 0 
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950' 
                    : 'bg-rose-50/80 border-rose-200 text-rose-950'
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider block opacity-75">
                        {effectiveTotalPending === 0 ? '✓ Account Status' : '⚠️ Outstanding Balance Warning'}
                      </span>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-2xl sm:text-3xl font-black font-mono">
                          {effectiveTotalPending === 0 ? '✓ ₹0 Dues (Fully Cleared)' : `₹${effectiveTotalPending.toLocaleString()} Dues Pending`}
                        </span>
                      </div>
                      <p className="text-xs mt-1 font-medium opacity-90">
                        Total Collected: <strong>₹{totalCollected.toLocaleString()}</strong> • {isQuarterly ? '3-Month Term Fee' : 'Monthly Tuition'}: <strong>₹{monthlyRate} {isQuarterly ? '/ 3 Mos' : '/ mo'}</strong>
                        {admPending > 0 && ledgerSummary.tuitionPendingTotal === 0 && (
                          <span className="ml-2 text-rose-800 font-black">
                            • Includes Unpaid One-Time Admission Fee (₹{admPending.toLocaleString()}) — Tuition Cleared ✓
                          </span>
                        )}
                        {effectiveTotalPending === 0 && ledgerSummary.nextDuePeriod && (
                          <span className="ml-2 text-emerald-800 font-bold">
                            • Next Due: {ledgerSummary.nextDuePeriod.dueDateLabel}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const paidMonthsStr = (Array.isArray(std.paid_months) && std.paid_months.length > 0)
                            ? std.paid_months.join(', ')
                            : 'September 2026';
                          setStudentActiveReceipt({
                            receipt_no: `REC-${std.admissionNo || std.admission_no || 'BAMA'}-${Date.now().toString().slice(-4)}`,
                            student_detail: std,
                            is_quarterly: isQuarterly,
                            month: paidMonthsStr,
                            amount: ledgerSummary.tuitionPaidTotal || std.fee_amount || 500,
                            paid_amount: ledgerSummary.tuitionPaidTotal || std.fee_amount || 500,
                            payment_date: new Date().toLocaleDateString('en-GB'),
                            cleared_months: Array.isArray(std.paid_months) ? std.paid_months : ['September 2026'],
                            parent_phone: cleanPhone || contactPhone,
                            parent_name: parentName,
                            shift: std.shift || 'Evening Batch',
                            branch: std.branch_name || std.branch || 'Head Office'
                          });
                        }}
                        className="px-3.5 py-2 bg-gray-900 hover:bg-black text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer flex-shrink-0"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print / PDF Receipt</span>
                      </button>

                      <button
                        type="button"
                        onClick={sendWhatsAppStatement}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer flex-shrink-0"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Send WhatsApp Notice</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Fee Breakdown Cards */}
            {(() => {
              const ledgerSummary = buildCadetFeeSummary(std, globalFeeSettings);
              const isQuarterly = ledgerSummary.isQuarterly;
              const isTuitionCleared = ledgerSummary.tuitionPendingTotal === 0;
              const tuitionPendingAmt = ledgerSummary.tuitionPendingTotal;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  
                  {/* Tuition Card */}
                  <div className="p-4 bg-white rounded-2xl border border-gray-200/90 shadow-sm space-y-2 text-xs">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                      <span className="font-black text-gray-900 flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-emerald-600" /> {isQuarterly ? 'School Batch (3-Month Term Fee)' : 'Monthly Tuition Fee'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        isTuitionCleared ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {isTuitionCleared ? '✓ Paid' : 'Pending'}
                      </span>
                    </div>
                    <div className="space-y-1 font-medium">
                      <div className="flex justify-between text-gray-600">
                        <span>Billing Plan:</span>
                        <span className="font-bold text-blue-900">{isQuarterly ? '🏫 School Batch (Every 3 Mos)' : '🥋 Regular Dojo (Monthly)'}</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>Fee Rate:</span>
                        <span className="font-mono text-gray-900 font-bold">₹{monthlyRate} {isQuarterly ? 'for 3 Months' : '/ Month'}</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>Paid So Far:</span>
                        <span className="font-mono text-emerald-700 font-bold">₹{monthlyPaid}</span>
                      </div>
                      <div className="flex justify-between text-gray-600 pt-1 border-t border-gray-100">
                        <span>Pending Balance:</span>
                        <span className={`font-mono font-black ${tuitionPendingAmt === 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {tuitionPendingAmt === 0 ? '✓ ₹0 (Paid)' : `₹${tuitionPendingAmt}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Admission Fee Card */}
                  <div className="p-4 bg-white rounded-2xl border border-gray-200/90 shadow-sm space-y-2 text-xs">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                      <span className="font-black text-gray-900 flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-amber-600" /> One-Time Admission Fee
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        admFee === 0 ? 'bg-emerald-600 text-white' : admPending === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {admFee === 0 ? '🎁 Free / Waived' : admPending === 0 ? 'Paid' : 'Pending'}
                      </span>
                    </div>
                    <div className="space-y-1 font-medium">
                      <div className="flex justify-between text-gray-600">
                        <span>Total Admission:</span>
                        <span className="font-mono text-gray-900 font-bold">{admFee === 0 ? '🎁 ₹0 (Waived)' : `₹${admFee}`}</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>Paid Amount:</span>
                        <span className="font-mono text-emerald-700 font-bold">₹{admPaid}</span>
                      </div>
                      <div className="flex justify-between text-gray-600 pt-1 border-t border-gray-100">
                        <span>Pending Admission:</span>
                        <span className="font-mono font-black text-rose-600">₹{admPending}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Dues Ledger Studio: Dedicated School Batch Term Cards vs Regular Dojo Monthly Ledger */}
            {(() => {
              const cadetFreq = String(std.fee_frequency || std.feeFrequency || 'MONTHLY').toUpperCase();
              const isQuarterly = cadetFreq === 'QUARTERLY' || cadetFreq === '3_MONTHS' || cadetFreq === 'SCHOOL_BATCH';

              const joiningStr = std.joiningDate || std.joining_date || std.created_at || '2026-01-01';
              let joiningMonthIdx = 0;
              let startYear = 2026;
              try {
                const jDate = new Date(joiningStr);
                if (!isNaN(jDate.getTime())) {
                  startYear = jDate.getFullYear();
                  joiningMonthIdx = jDate.getMonth();
                }
              } catch (e) {}

              const paidMonthsList = Array.isArray(std.paid_months) ? std.paid_months : (Array.isArray(std.paidMonths) ? std.paidMonths : []);
              const totalPaidAmount = parseFloat(std.initialPaidAmount ?? std.initial_paid_amount ?? 0);

              // ----------------------------------------------------
              // A. SCHOOL BATCH: 3-MONTH TERM BLOCKS (TERM 1, TERM 2, ETC.)
              // ----------------------------------------------------
              if (isQuarterly) {
                const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
                const nowRef = new Date();
                const feeDueDayVal = parseInt(globalFeeSettings?.feeDueDay) || DEFAULT_FEE_DUE_DAY;

                const schoolTerms = [];
                for (let t = 0; t < 4; t++) {
                  const termMonths = [];
                  const termStartGlobalIdx = (startYear * 12 + joiningMonthIdx) + (t * 3);

                  for (let i = 0; i < 3; i++) {
                    const globalIdx = termStartGlobalIdx + i;
                    const mIdx = globalIdx % 12;
                    const yr = Math.floor(globalIdx / 12);
                    termMonths.push(`${MONTH_NAMES[mIdx]} ${yr}`);
                  }
                  const startYearNum = Math.floor(termStartGlobalIdx / 12);
                  const startMonthNum = termStartGlobalIdx % 12;
                  const startM = termMonths[0].split(' ')[0];
                  const endM = termMonths[2].split(' ')[0];
                  const yr1 = termMonths[0].split(' ')[1];
                  const yr2 = termMonths[2].split(' ')[1];
                  const yrLabel = yr1 === yr2 ? yr1 : `${yr1}–${yr2}`;

                  const anyInList = termMonths.some(m => {
                    const [mn, my] = m.split(' ');
                    return matchesPaidMonthLabel(paidMonthsList, mn, Number(my));
                  });
                  const coveredByTotal = totalPaidAmount >= (t + 1) * monthlyRate;
                  const isPaid = anyInList || coveredByTotal;

                  // Term is only due once its starting month reaches configured feeDueDay (e.g. 28th)
                  const isCurrentOrPastTerm = isBillingPeriodDue(startYearNum, startMonthNum, nowRef, feeDueDayVal);
                  const isUpcomingTerm = !isCurrentOrPastTerm;

                  schoolTerms.push({
                    termIndex: t,
                    title: `Term ${t + 1}`,
                    period: `${startM} – ${endM} ${yrLabel}`,
                    startMonthName: startM,
                    months: termMonths,
                    rate: monthlyRate,
                    isPaid,
                    isCurrentOrPastTerm,
                    isUpcomingTerm
                  });
                }

                const handleSettleTerm = async (term) => {
                  const newPaidMonths = Array.from(new Set([...paidMonthsList, ...term.months]));
                  const newTotalPaid = Math.max(totalPaidAmount + term.rate, (term.termIndex + 1) * term.rate);

                  const updatedStudentObj = {
                    ...std,
                    paid_months: newPaidMonths,
                    paidMonths: newPaidMonths,
                    initialPaidAmount: newTotalPaid,
                    initial_paid_amount: newTotalPaid
                  };

                  setDetailStudent(updatedStudentObj);

                  const currentStudents = getStoredStudents();
                  const updatedRoster = currentStudents.map(s => 
                    (s.id === std.id || s.admissionNo === std.admissionNo) ? updatedStudentObj : s
                  );
                  saveStoredStudents(updatedRoster);
                  setStudents(updatedRoster);

                  const receiptNo = `REC-SCH-${std.admissionNo || 'BAMA'}-${Date.now().toString().slice(-4)}`;
                  try {
                    await updateStudent(std.id, {
                      paid_months: newPaidMonths,
                      initial_paid_amount: newTotalPaid,
                      fee_status: 'Paid',
                      pending_amount: 0
                    });
                  } catch (e) {}

                  try {
                    await saveFeePaymentBackend({
                      student: std.id,
                      month: `${term.title} (${term.period})`,
                      year: 2026,
                      amount: term.rate,
                      paid_amount: term.rate,
                      pending_amount: 0,
                      status: 'Paid',
                      receipt_no: receiptNo
                    });
                  } catch (e) {}

                  window.dispatchEvent(new CustomEvent('bama_data_updated'));

                  setSettleSuccessMsg(`✓ Successfully cleared ${term.title} (${term.period}) for ₹${term.rate}!`);

                  const receiptObj = {
                    receipt_no: receiptNo,
                    student_detail: std,
                    is_quarterly: true,
                    month: `${term.title}: ${term.months.join(', ')}`,
                    amount: term.rate,
                    paid_amount: term.rate,
                    payment_date: new Date().toLocaleDateString('en-GB'),
                    cleared_months: term.months,
                    parent_phone: cleanPhone || contactPhone,
                    parent_name: parentName,
                    shift: std.shift || 'School Batch',
                    branch: std.branch_name || std.branch || 'School Branch'
                  };

                  setStudentActiveReceipt(receiptObj);
                  
                  const receiptText = 
                    `🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n\n` +
                    `🧾 *OFFICIAL SCHOOL BATCH TERM FEE RECEIPT / ഫീസ് രസീത്*\n` +
                    `Receipt No: *${receiptNo}*\n` +
                    `Cadet Name: *${std.name}* (${std.admissionNo || std.admission_no})\n` +
                    `Branch Dojo: *${std.branch_name || std.branch || 'Head Office'}*\n` +
                    `Billing Plan: *School Batch (3-Month Term Plan)*\n` +
                    `Payment Date: *${new Date().toLocaleDateString('en-GB')}*\n\n` +
                    `📋 *CLEARED TERM DETAILS:* \n` +
                    `• Term: *${term.title} (${term.period})*\n` +
                    `• Included Months: *${term.months.join(', ')}* [FULLY PAID]\n` +
                    `• Term Amount Received: *₹${term.rate}*\n` +
                    `------------------------------------\n` +
                    `Dear Parent (${parentName}), fee payment for ${term.title} has been successfully recorded. Thank you! OSS 🥋`;

                  openWhatsApp({
                    phone: cleanPhone || contactPhone,
                    message: receiptText
                  });
                };

                const overdueTerms = schoolTerms.filter(t => !t.isPaid && t.isCurrentOrPastTerm);

                return (
                  <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-black text-gray-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-blue-600" /> School Batch 3-Month Term Ledger
                          </h3>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-200">
                            🏫 3-Month Term Plan (₹{monthlyRate}/Term)
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 font-medium mt-0.5">
                          {overdueTerms.length === 0 
                            ? '✓ Current term is fully cleared (₹0 Due). Next term is upcoming.' 
                            : `⚠️ Current active term (${overdueTerms[0].title}: ${overdueTerms[0].period}) is due for payment.`}
                        </p>
                      </div>
                    </div>

                    {settleSuccessMsg && (
                      <div className="p-2.5 bg-emerald-100 border border-emerald-300 rounded-xl text-emerald-900 font-black text-xs flex items-center justify-between">
                        <span>{settleSuccessMsg}</span>
                        <button onClick={() => setSettleSuccessMsg('')} className="text-emerald-700 hover:text-emerald-900 cursor-pointer"><X className="w-4 h-4" /></button>
                      </div>
                    )}

                    {/* Term Cards with Accurate Status */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {schoolTerms.map((term, tIdx) => {
                        const isCurrentDue = !term.isPaid && term.isCurrentOrPastTerm;
                        const isUpcoming = !term.isPaid && term.isUpcomingTerm;

                        return (
                          <div 
                            key={tIdx} 
                            className={`p-4 rounded-2xl border-2 transition ${
                              term.isPaid 
                                ? 'bg-emerald-50/70 border-emerald-300 shadow-xs' 
                                : isCurrentDue
                                  ? 'bg-rose-50/70 border-rose-300 shadow-sm ring-1 ring-rose-200'
                                  : 'bg-gray-50/70 border-gray-200 shadow-xs'
                            }`}
                          >
                            <div className="flex items-center justify-between border-b border-gray-200/60 pb-2">
                              <div className="flex items-center gap-1.5">
                                <span className="font-black text-gray-900 text-xs">{term.title}:</span>
                                <span className="font-bold text-gray-700 text-xs">{term.period}</span>
                              </div>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                term.isPaid 
                                  ? 'bg-emerald-600 text-white' 
                                  : isCurrentDue 
                                    ? 'bg-rose-600 text-white' 
                                    : 'bg-blue-100 text-blue-800 border border-blue-200'
                              }`}>
                                {term.isPaid ? '✓ Paid' : isCurrentDue ? '❌ Term Due' : '🗓️ Upcoming'}
                              </span>
                            </div>

                            <div className="py-2.5 space-y-1">
                              <div className="text-[11px] text-gray-600 font-medium flex items-center justify-between">
                                <span>Covered Months:</span>
                                <span className="font-mono text-gray-900 font-bold">{term.months.map(m => m.split(' ')[0]).join(' + ')}</span>
                              </div>
                              <div className="text-[11px] text-gray-600 font-medium flex items-center justify-between">
                                <span>Term Fee:</span>
                                <span className="font-mono text-gray-900 font-black">₹{term.rate}</span>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-gray-200/60">
                              {term.isPaid ? (
                                <div className="py-1.5 text-center bg-emerald-100 text-emerald-800 rounded-xl font-black text-xs flex items-center justify-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Fully Cleared (₹{term.rate} Paid)</span>
                                </div>
                              ) : isCurrentDue ? (
                                <button
                                  type="button"
                                  onClick={() => handleSettleTerm(term)}
                                  className="w-full py-2 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Collect ₹{term.rate} & Settle {term.title}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSettleTerm(term)}
                                  className="w-full py-2 px-3 bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
                                >
                                  <span>Pay Advance (Due in {term.startMonthName})</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              // ----------------------------------------------------
              // B. REGULAR DOJO: STRICT 1-MONTH MONTHLY LEDGER (Month-End Due Rule)
              // ----------------------------------------------------
              const MONTH_NAMES_FULL = [
                'January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'
              ];
              const nowRef = new Date();
              const curYear = nowRef.getFullYear();
              const curMonthIdx = nowRef.getMonth();
              const curGlobalIdx = curYear * 12 + curMonthIdx;
              const joinGlobalIdx = startYear * 12 + joiningMonthIdx;
              const feeDueDayVal = parseInt(globalFeeSettings?.feeDueDay) || DEFAULT_FEE_DUE_DAY;

              // Include any trailing unpaid months from prior year (e.g. unpaid Dec 2026 shown in Jan 2027)
              const monthEntries = [];
              const carryStart = Math.max(joinGlobalIdx, curGlobalIdx - 12);
              for (let gIdx = carryStart; gIdx < curYear * 12; gIdx++) {
                const yr = Math.floor(gIdx / 12);
                const mIdx = gIdx % 12;
                const label = `${MONTH_NAMES_FULL[mIdx]} ${yr}`;
                const explicitlyPaid = matchesPaidMonthLabel(paidMonthsList, MONTH_NAMES_FULL[mIdx], yr);
                if (!explicitlyPaid) {
                  monthEntries.push({ yr, mIdx, label, isBeforeJoining: false, explicitlyPaid: false });
                }
              }
              MONTH_NAMES_FULL.forEach((mName, mIdx) => {
                const gIdx = curYear * 12 + mIdx;
                const isBeforeJoining = gIdx < joinGlobalIdx;
                const label = `${mName} ${curYear}`;
                const explicitlyPaid = matchesPaidMonthLabel(paidMonthsList, mName, curYear);
                monthEntries.push({ yr: curYear, mIdx, label, isBeforeJoining, explicitlyPaid });
              });

              const monthlyBreakdown = monthEntries.map((entry) => {
                const isPaid = entry.isBeforeJoining ? true : entry.explicitlyPaid;
                const isDueNow = !entry.isBeforeJoining && isBillingPeriodDue(entry.yr, entry.mIdx, nowRef, feeDueDayVal);
                const isFuture = !entry.isBeforeJoining && !isDueNow;
                const dueDayEff = getEffectiveDueDayForMonth(entry.yr, entry.mIdx, feeDueDayVal);
                const dueDateLabel = `${dueDayEff} ${MONTH_NAMES_FULL[entry.mIdx].slice(0, 3)}`;
                const isCurrentMonth = (entry.yr === curYear && entry.mIdx === curMonthIdx);
                const applicableRateForMonth = (isFuture && (std.scheduled_fee_amount || std.next_month_fee))
                  ? (parseInt(std.scheduled_fee_amount || std.next_month_fee) || monthlyRate)
                  : monthlyRate;

                return {
                  month: entry.label,
                  rate: applicableRateForMonth,
                  dueDateLabel,
                  isCurrentMonth,
                  isBeforeJoining: entry.isBeforeJoining,
                  isPaid,
                  isPastOrCurrent: isDueNow,
                  isFuture,
                  status: entry.isBeforeJoining ? 'Before Joining' : isPaid ? 'Paid' : isDueNow ? 'Overdue' : 'Upcoming'
                };
              });

              const unpaidDueMonths = monthlyBreakdown.filter(m => !m.isBeforeJoining && !m.isPaid && m.isPastOrCurrent);
              const unpaidFutureMonths = monthlyBreakdown.filter(m => !m.isBeforeJoining && !m.isPaid && m.isFuture);
              const allUnpaidMonths = monthlyBreakdown.filter(m => !m.isBeforeJoining && !m.isPaid);
              const selectedMonthsCost = selectedDuesMonths.length * monthlyRate;

              const toggleSelectMonth = (mName) => {
                if (selectedDuesMonths.includes(mName)) {
                  setSelectedDuesMonths(selectedDuesMonths.filter(m => m !== mName));
                } else {
                  setSelectedDuesMonths([...selectedDuesMonths, mName]);
                }
              };

              const selectOverdueMonths = () => {
                setSelectedDuesMonths(unpaidDueMonths.map(m => m.month));
              };

              const selectNextAdvanceMonth = () => {
                if (unpaidFutureMonths.length > 0) {
                  setSelectedDuesMonths([unpaidFutureMonths[0].month]);
                }
              };

              const selectAllUnpaid = () => {
                setSelectedDuesMonths(allUnpaidMonths.map(m => m.month));
              };

              const handleCollectSelectedMonths = async () => {
                if (selectedDuesMonths.length === 0) return;
                const newPaidMonths = Array.from(new Set([...paidMonthsList, ...selectedDuesMonths]));
                const newTotalPaid = totalPaidAmount + selectedMonthsCost;
                const isAllDuesCleared = unpaidDueMonths.filter(m => !selectedDuesMonths.includes(m.month)).length === 0;
                const newFeeStatus = isAllDuesCleared ? 'Paid' : 'Partial';
                const receiptNo = `REC-${std.admissionNo || 'BAMA'}-${Date.now().toString().slice(-4)}`;

                const updatedStudentObj = {
                  ...std,
                  paid_months: newPaidMonths,
                  paidMonths: newPaidMonths,
                  initialPaidAmount: newTotalPaid,
                  initial_paid_amount: newTotalPaid,
                  fee_status: newFeeStatus,
                  feeStatus: newFeeStatus,
                  pending_amount: isAllDuesCleared ? 0 : Math.max(0, monthlyRate),
                  pendingAmount: isAllDuesCleared ? 0 : Math.max(0, monthlyRate)
                };

                setDetailStudent(updatedStudentObj);

                const currentStudents = getStoredStudents();
                const updatedRoster = currentStudents.map(s => 
                  (s.id === std.id || s.admissionNo === std.admissionNo) ? updatedStudentObj : s
                );
                saveStoredStudents(updatedRoster);
                setStudents(updatedRoster);

                try {
                  await updateStudent(std.id, {
                    paid_months: newPaidMonths,
                    initial_paid_amount: newTotalPaid,
                    fee_status: newFeeStatus,
                    pending_amount: isAllDuesCleared ? 0 : Math.max(0, monthlyRate)
                  });
                } catch (e) {}

                try {
                  await saveFeePaymentBackend({
                    student: std.id,
                    month: selectedDuesMonths.join(', '),
                    year: 2026,
                    amount: selectedMonthsCost,
                    paid_amount: selectedMonthsCost,
                    pending_amount: isAllDuesCleared ? 0 : Math.max(0, monthlyRate),
                    status: newFeeStatus,
                    receipt_no: receiptNo
                  });
                } catch (e) {}

                window.dispatchEvent(new CustomEvent('bama_data_updated'));

                setSettleSuccessMsg(`✓ Successfully collected ₹${selectedMonthsCost} for ${selectedDuesMonths.length} month(s)!`);
                
                const receiptObj = {
                  receipt_no: receiptNo,
                  student_detail: std,
                  month: selectedDuesMonths.join(', '),
                  amount: selectedMonthsCost,
                  paid_amount: selectedMonthsCost,
                  payment_date: new Date().toLocaleDateString('en-GB'),
                  cleared_months: selectedDuesMonths,
                  parent_phone: cleanPhone || contactPhone,
                  parent_name: parentName,
                  shift: std.shift || 'Evening Batch',
                  branch: std.branch_name || std.branch || 'Head Office'
                };

                setStudentActiveReceipt(receiptObj);

                const receiptText = 
                  `🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n\n` +
                  `🧾 *OFFICIAL MONTHLY FEE PAYMENT RECEIPT / ഫീസ് രസീത്*\n` +
                  `Receipt No: *${receiptNo}*\n` +
                  `Cadet Name: *${std.name}* (${std.admissionNo || std.admission_no})\n` +
                  `Branch Dojo: *${std.branch_name || std.branch || 'Head Office'}*\n` +
                  `Billing Plan: *Regular Dojo (Monthly Plan)*\n` +
                  `Payment Date: *${new Date().toLocaleDateString('en-GB')}*\n\n` +
                  `📋 *CLEARED MONTHS:* \n` +
                  selectedDuesMonths.map(m => `• ${m}: *₹${monthlyRate}* [PAID]`).join('\n') + `\n\n` +
                  `💰 *TOTAL AMOUNT RECEIVED: ₹${selectedMonthsCost}*\n` +
                  `------------------------------------\n` +
                  `Dear Parent (${parentName}), fee payment for ${selectedDuesMonths.length} month(s) has been successfully recorded. Thank you! OSS 🥋`;

                setSelectedDuesMonths([]);
                openWhatsApp({
                  phone: cleanPhone || contactPhone,
                  message: receiptText
                });
              };

              return (
                <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-black text-gray-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-amber-600" /> Regular Dojo Month-by-Month Ledger
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                          🥋 Monthly Plan (₹{monthlyRate}/Month)
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 font-medium mt-0.5">
                        {unpaidDueMonths.length === 0 
                          ? `✓ All current dues are cleared (₹0 Due). Future months can be paid in advance.` 
                          : `⚠️ ${unpaidDueMonths.length} month(s) overdue from joining date.`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {unpaidDueMonths.length > 0 ? (
                        <button
                          type="button"
                          onClick={selectOverdueMonths}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black text-xs shadow-xs cursor-pointer flex items-center gap-1"
                        >
                          ⚡ Settle Overdue ({unpaidDueMonths.length} Due = ₹{unpaidDueMonths.length * monthlyRate})
                        </button>
                      ) : unpaidFutureMonths.length > 0 ? (
                        <button
                          type="button"
                          onClick={selectNextAdvanceMonth}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow-xs cursor-pointer flex items-center gap-1"
                        >
                          ⚡ Pay Advance ({unpaidFutureMonths[0].month.split(' ')[0]} - ₹{monthlyRate})
                        </button>
                      ) : null}

                      {selectedDuesMonths.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedDuesMonths([])}
                          className="px-2.5 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-xl font-bold text-xs cursor-pointer"
                        >
                          Clear Selection
                        </button>
                      )}
                    </div>
                  </div>

                  {settleSuccessMsg && (
                    <div className="p-2.5 bg-emerald-100 border border-emerald-300 rounded-xl text-emerald-900 font-black text-xs flex items-center justify-between">
                      <span>{settleSuccessMsg}</span>
                      <button onClick={() => setSettleSuccessMsg('')} className="text-emerald-700 hover:text-emerald-900 cursor-pointer"><X className="w-4 h-4" /></button>
                    </div>
                  )}

                  {/* Month Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {monthlyBreakdown.map((m, idx) => {
                      const isSelected = selectedDuesMonths.includes(m.month);
                      if (m.isBeforeJoining) {
                        return (
                          <div key={idx} className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 text-center text-xs text-gray-400 font-medium">
                            <span>{m.month}</span>
                            <span className="block text-[10px] text-gray-400">Before Join</span>
                          </div>
                        );
                      }

                      if (m.isPaid) {
                        return (
                          <div key={idx} className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center text-xs font-bold text-emerald-800 shadow-xs">
                            <span>{m.month}</span>
                            <span className="block text-[10px] font-black text-emerald-700 mt-0.5">✓ Paid (₹{m.rate})</span>
                          </div>
                        );
                      }

                      if (m.isPastOrCurrent) {
                        return (
                          <div 
                            key={idx} 
                            onClick={() => toggleSelectMonth(m.month)}
                            className={`p-2.5 rounded-xl border text-center text-xs font-bold cursor-pointer transition select-none shadow-xs ${
                              isSelected 
                                ? 'bg-amber-500 text-black border-amber-600 shadow-sm ring-2 ring-amber-400' 
                                : 'bg-rose-50/70 text-rose-700 border-rose-300 hover:border-amber-400 hover:bg-amber-50/50'
                            }`}
                          >
                            <div className="flex items-center justify-center gap-1">
                              <input 
                                type="checkbox" 
                                checked={isSelected} 
                                onChange={() => {}} 
                                className="w-3.5 h-3.5 rounded text-amber-600 cursor-pointer"
                              />
                              <span>{m.month}</span>
                            </div>
                            <span className={`block text-[10px] font-black mt-0.5 ${isSelected ? 'text-black' : 'text-rose-600'}`}>
                              ❌ Overdue: ₹{m.rate}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div 
                          key={idx} 
                          onClick={() => toggleSelectMonth(m.month)}
                          className={`p-2.5 rounded-xl border text-center text-xs font-bold cursor-pointer transition select-none shadow-xs ${
                            isSelected 
                              ? 'bg-amber-500 text-black border-amber-600 shadow-sm ring-2 ring-amber-400' 
                              : 'bg-white text-gray-600 border-gray-200 hover:border-blue-400 hover:bg-blue-50/50'
                          }`}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <input 
                              type="checkbox" 
                              checked={isSelected} 
                              onChange={() => {}} 
                              className="w-3.5 h-3.5 rounded text-amber-600 cursor-pointer"
                            />
                            <span>{m.month}</span>
                          </div>
                          <span className={`block text-[10px] font-semibold mt-0.5 ${isSelected ? 'text-black font-bold' : m.isCurrentMonth ? 'text-amber-700 font-bold' : 'text-gray-500'}`}>
                            {m.isCurrentMonth ? `🗓️ Due ${m.dueDateLabel} (₹${m.rate})` : `🗓️ Advance (₹${m.rate})`}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Action Bar when months are selected */}
                  {selectedDuesMonths.length > 0 && (
                    <div className="p-3.5 bg-gray-900 rounded-xl text-white flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
                      <div>
                        <span className="text-[10px] text-gray-300 font-bold uppercase tracking-wider block">Ready to Settle:</span>
                        <span className="font-black text-sm">
                          {selectedDuesMonths.length} Month(s) Selected • Total: ₹{selectedMonthsCost}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleCollectSelectedMonths}
                        className="w-full sm:w-auto px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs rounded-xl shadow transition cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-4 h-4 text-black" />
                        <span>Receive ₹{selectedMonthsCost} & Settle Dues</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {detailStudent ? (
        renderDetailView()
      ) : (
        <>
          {/* Sleek Compact Top Banner */}
          <div className="bg-white p-4 sm:px-5 sm:py-4 rounded-2xl border border-gray-200/90 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-3 sm:gap-4 hover:shadow-md transition-all duration-200 w-full">
            <div>
              <h1 className="text-base sm:text-lg font-black text-gray-900 tracking-tight leading-tight">Cadet Admissions & Profiles</h1>
              <p className="text-[11px] text-gray-500 font-medium mt-0.5">Manage cadet admissions, photos, training shifts, belts, and digital profile cards.</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <button
                type="button"
                onClick={() => { handleFeeBranchChange(selectedBranch !== 'ALL' ? selectedBranch : 'ALL'); setShowGlobalFeeModal(true); }}
                className="flex-1 sm:flex-initial px-3 sm:px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm"
              >
                <Settings className="w-4 h-4 text-amber-600 flex-shrink-0" /> <span className="whitespace-nowrap">Fee Settings</span>
              </button>

          {/* Share Online Admission Link Button */}
          <button
            type="button"
            title="രക്ഷിതാക്കൾക്ക് അയക്കാൻ ഓൺലൈൻ അഡ്മിഷൻ ഫോം ലിങ്ക് കോപ്പി ചെയ്യുക"
            onClick={() => {
              const curBranchObj = selectedBranch !== 'ALL' ? branchesList.find(b => b.id === selectedBranch || b.name === selectedBranch) : null;
              const curBranchName = curBranchObj ? curBranchObj.name : '';
              const isKick = curBranchName && curBranchName.toLowerCase().includes('kick');
              let url = window.location.origin + '/register';
              let branchTitle = 'B.A.M.A.';
              let feeDesc = '';
              if (curBranchName) {
                const bFee = getBranchFeeSettings(curBranchName, branchesList, isKick ? 'Kick Boxing' : '');
                url += `?branch=${encodeURIComponent(curBranchName)}&program=${encodeURIComponent(isKick ? 'Kick Boxing' : 'Karate (Shotokan)')}`;
                branchTitle = curBranchName.toUpperCase();
                feeDesc = `\n📌 Admission Fee: ₹${bFee.admissionFee}\n📌 Monthly Training Fee: ₹${bFee.monthlyFee} / Month\n`;
              }
              if (navigator.clipboard) {
                navigator.clipboard.writeText(url);
              }
              const msg = `🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n*ONLINE ADMISSION - ${branchTitle}*${feeDesc}\nപുതിയ ബാച്ചുകളിലേക്കുള്ള ഓൺലൈൻ അഡ്മിഷൻ ആരംഭിച്ചിരിക്കുന്നു! താഴെ കാണുന്ന ഒഫീഷ്യൽ ലിങ്ക് വഴി അഡ്മിഷൻ ഫോം പൂരിപ്പിക്കാവുന്നതാണ്:\n\n👉 ` + url;
              openWhatsApp({ phone: '', message: msg });
            }}
            className="flex-1 sm:flex-initial px-3 sm:px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
            <span>Share Admission Form</span>
          </button>

          <button
            type="button"
            onClick={() => setShowInquiriesModal(true)}
            className="flex-1 sm:flex-initial px-3 sm:px-4 py-2.5 bg-gradient-to-r from-amber-500 via-amber-600 to-red-600 hover:from-amber-400 hover:to-amber-500 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition transform hover:-translate-y-0.5 cursor-pointer relative"
          >
            <Sparkles className="w-3.5 h-3.5 text-yellow-200 flex-shrink-0" />
            <span className="whitespace-nowrap">Inquiries</span>
            <span className="px-1.5 py-0.2 bg-white text-red-700 font-black text-[10px] rounded-md shadow-xs">
              {inquiriesList.filter(i => i.status === 'PENDING').length}
            </span>
          </button>

          <button
            onClick={async () => {
              const currentGlobal = getGlobalFeeSettings();
              const activeBranchScope = (activeBranch && !activeBranch.toLowerCase().includes('all')) 
                ? activeBranch 
                : (selectedBranch && selectedBranch !== 'ALL' ? selectedBranch : (user?.branch || 'Pulikkal Branch (Head Office)'));

              const matchedB = branchesList.find(b => 
                b.name === activeBranchScope || 
                b.id === activeBranchScope ||
                (String(activeBranchScope).toLowerCase().includes('chungam') && String(b.name).toLowerCase().includes('chungam')) ||
                (String(activeBranchScope).toLowerCase().includes('mongam') && String(b.name).toLowerCase().includes('mongam')) ||
                (String(activeBranchScope).toLowerCase().includes('pulikkal') && String(b.name).toLowerCase().includes('pulikkal'))
              ) || branchesList[0] || INITIAL_BRANCHES[0];

              const defaultBranchId = matchedB?.id || matchedB?.name || 'branch-pulikkal';
              const defaultBranchName = matchedB?.name || 'Pulikkal Branch (Head Office)';

              const initialShifts = getDynamicShiftOptions(defaultBranchName, 'Karate (Shotokan)', branchesList);
              const defaultShift = initialShifts.length > 0 ? initialShifts[0] : 'Evening Batch (5:00 PM - 7:00 PM)';

              const branchFees = getBranchFeeSettings(defaultBranchName, branchesList);
              const isSchool = defaultBranchName.toLowerCase().includes('school') || defaultBranchName.toLowerCase().includes('amlp') || defaultBranchName.toLowerCase().includes('gmlp') || defaultBranchName.toLowerCase().includes('ansar');
              const bPlan = isSchool ? 'SCHOOL_BATCH' : 'REGULAR';
              const finalAdmFee = branchFees.admissionFee ?? 1000;
              const finalMonthlyFee = bPlan === 'SCHOOL_BATCH' ? (branchFees.schoolBatchFee || 500) : (branchFees.monthlyFee || 500);

              setFormData({
                name: '',
                photo: '',
                guardianName: '',
                occupation: '',
                phone: '',
                whatsapp: '',
                dob: '',
                age: 12,
                currentBelt: 'White Belt',
                branch: defaultBranchName,
                branch_id: defaultBranchId,
                branch_name: defaultBranchName,
                shift: defaultShift,
                joiningDate: new Date().toISOString().split('T')[0],
                admissionFee: finalAdmFee,
                admissionFeePaidAmount: finalAdmFee,
                feeAmount: finalMonthlyFee,
                initialPaidAmount: finalMonthlyFee,
                feeStatus: 'Paid',
                gender: 'Male',
                bloodGroup: 'O+',
                address: ''
              });
              setShowAddModal(true);
            }}
            className="w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-red-600 via-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition transform hover:-translate-y-0.5 cursor-pointer flex-shrink-0"
          >
            <Plus className="w-4 h-4" /> <span className="whitespace-nowrap">New Cadet Admission</span>
          </button>

          {/* Download Branch / Filtered Students Excel/CSV */}
          <button
            type="button"
            title="തിരഞ്ഞെടുത്ത ബ്രാഞ്ചിലെ കുട്ടികളുടെ ലിസ്റ്റ് Excel / CSV ആയി ഡൗൺലോഡ് ചെയ്യുക"
            onClick={handleExportCadetsCSV}
            className="px-3 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
            <span>Download CSV</span>
          </button>

          {/* Print / Save PDF Branch Roster */}
          <button
            type="button"
            title="ബ്രാഞ്ച് സ്റ്റുഡന്റ് ലിസ്റ്റ് പ്രിന്റ് ചെയ്യുക / PDF ആയി സേവ് ചെയ്യുക"
            onClick={handlePrintCadetsList}
            className="px-3 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
            <span>Print List</span>
          </button>

          {/* 1-Click Backup Export & Restore Sync Buttons */}
          <button
            type="button"
            title="ബാക്കപ്പ് ഫയൽ ഡൗൺലോഡ് ചെയ്യുക (Export Cadets Backup)"
            onClick={() => {
              const count = exportCadetsBackupJSON();
              alert(`✅ ബാക്കപ്പ് ഫയൽ ഡൗൺലോഡ് ആയി!\n\nആകെ ${count} കുട്ടികളുടെ വിവരങ്ങൾ സേവ് ചെയ്തിട്ടുണ്ട്.\nഈ ഫയൽ പെൻഡ്രൈവ് വഴിയോ വാട്സാപ്പ് വഴിയോ സെൻസിയുടെ ലാപ്ടോപ്പിലേക്ക് അയച്ചു കൊടുക്കുക.`);
            }}
            className="px-3 py-2.5 bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-gray-600 flex-shrink-0" />
            <span>Backup</span>
          </button>


          <button
            type="button"
            title="Sync live from central database"
            onClick={() => {
              invalidateStudentsCache();
              fetchStudents({ force: true }).then(data => {
                setStudents(data || []);
              });
            }}
            className="p-2.5 bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-xl transition cursor-pointer shadow-xs flex items-center justify-center"
          >
            <RefreshCw className="w-4 h-4 text-gray-600" />
          </button>
        </div>
      </div>

      {/* Quick Metrics KPI Summary Row (Clean 4 Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-center gap-3.5 hover:shadow-md hover:border-red-200 transition-all duration-200 group">
          <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 border border-red-200/80 flex items-center justify-center font-black text-lg shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">TOTAL CADETS</span>
            <strong className="text-xl font-black text-gray-900 leading-none block mt-0.5">{filteredStudents.length}</strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-center gap-3.5 hover:shadow-md hover:border-amber-200 transition-all duration-200 group">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center font-black text-lg shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">TRAINING SHIFTS</span>
            <strong className="text-xl font-black text-gray-900 leading-none block mt-0.5">
              {getDynamicShiftOptions(activeBranch !== 'ALL' ? activeBranch : null, selectedProgram !== 'ALL' ? selectedProgram : null, branchesList).length} Batches
            </strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-center gap-3.5 hover:shadow-md hover:border-emerald-200 transition-all duration-200 group">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center font-black text-lg shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">FEES PAID</span>
            <strong className="text-xl font-black text-emerald-600 leading-none block mt-0.5">
              {filteredStudents.filter(s => (s.feeStatus || s.fee_status) === 'Paid').length} Cadets
            </strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-center gap-3.5 hover:shadow-md hover:border-rose-200 transition-all duration-200 group">
          <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center font-black text-lg shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">MONTHLY DUES</span>
            <strong className="text-xl font-black text-rose-600 leading-none block mt-0.5">
              {filteredStudents.filter(s => (s.feeStatus || s.fee_status) !== 'Paid').length} Cadets
            </strong>
          </div>
        </div>
      </div>

      {/* Sleek Single-Line Search & Filter Toolbar */}
      <div className="bg-white p-3 sm:px-4 sm:py-2.5 rounded-2xl border border-gray-200 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 text-xs w-full">
        <div className="relative flex-1 w-full sm:max-w-xs">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search cadet by name, admission no, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-red-500 transition font-medium"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 font-bold text-gray-700 w-full sm:w-auto">
          {/* Course / Program Filter */}
          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial min-w-[125px]">
            <Award className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
            <span className="text-[11px] whitespace-nowrap">Course:</span>
            <select
              value={selectedProgram}
              onChange={(e) => setSelectedProgram(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5 text-xs text-gray-900 font-bold focus:bg-white focus:outline-none focus:border-red-500 cursor-pointer transition shadow-sm truncate"
            >
              <option value="ALL">All Disciplines</option>
              {PROGRAM_OPTIONS.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          {/* Shift Batch Filter */}
          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial min-w-[120px]">
            <Clock className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />
            <span className="text-[11px] whitespace-nowrap">Shift:</span>
            <select
              value={selectedShift}
              onChange={(e) => setSelectedShift(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5 text-xs text-gray-900 font-bold focus:bg-white focus:outline-none focus:border-red-500 cursor-pointer transition shadow-sm truncate"
            >
              <option value="ALL">All Shifts</option>
              {getDynamicShiftOptions(activeBranch !== 'ALL' ? activeBranch : null, selectedProgram !== 'ALL' ? selectedProgram : null, branchesList).map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Billing Plan Filter */}
          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial min-w-[125px]">
            <CreditCard className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
            <span className="text-[11px] whitespace-nowrap">Plan:</span>
            <select
              value={selectedBillingPlan}
              onChange={(e) => setSelectedBillingPlan(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5 text-xs text-gray-900 font-bold focus:bg-white focus:outline-none focus:border-red-500 cursor-pointer transition shadow-sm truncate"
            >
              <option value="ALL">All Plans</option>
              <option value="REGULAR">🥋 Regular Monthly</option>
              <option value="SCHOOL_BATCH">🏫 School Batch (3-Mos)</option>
            </select>
          </div>

          {/* Belt Filter */}
          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial min-w-[110px]">
            <Filter className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />
            <span className="text-[11px] whitespace-nowrap">Belt:</span>
            <select
              value={selectedBelt}
              onChange={(e) => setSelectedBelt(e.target.value)}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5 text-xs text-gray-900 font-bold focus:bg-white focus:outline-none focus:border-red-500 cursor-pointer transition shadow-sm truncate"
            >
              <option value="ALL">All Belts</option>
              {BELT_LEVELS.map(b => (
                <option key={b.name} value={b.name}>{b.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial min-w-[120px]">
              <span className="text-[11px] whitespace-nowrap">Branch:</span>
              <select
                value={selectedBranch}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedBranch(val);
                  setSearchParams(prev => {
                    const next = new URLSearchParams(prev);
                    if (val && val !== 'ALL') {
                      next.set('branch', val);
                    } else {
                      next.delete('branch');
                    }
                    return next;
                  }, { replace: true });
                }}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2 py-1.5 text-xs text-gray-900 font-bold focus:bg-white focus:outline-none focus:border-red-500 cursor-pointer transition shadow-sm truncate"
              >
                <option value="ALL">All Branches</option>
                {branchesList.map(b => (
                  <option key={b.id || b.name} value={b.name}>{b.name}</option>
                ))}
              </select>
            </div>

          <button
            type="button"
            onClick={() => setSelectedTab(prev => (prev === 'MissingInfo' ? 'All' : 'MissingInfo'))}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black border transition cursor-pointer whitespace-nowrap flex items-center gap-1 shadow-xs ${
              selectedTab === 'MissingInfo'
                ? 'bg-amber-500 text-black border-amber-600'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
            title="Show only cadets missing valid Date of Birth or Residential Address"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Needs DOB/Addr ({students.filter(s => needsProfileUpdate(s).needsAttention).length})</span>
          </button>
        </div>
      </div>

      {/* Cadets Roster Table Container */}
      <div className="bg-white rounded-3xl border border-gray-200/90 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-gray-100/90 text-gray-800 font-black text-[11px] uppercase tracking-wider border-b border-gray-200">
              <tr>
                <th className="py-4 px-5">Adm No</th>
                <th className="py-4 px-5">Cadet Name & Guardian</th>
                <th className="py-4 px-5">Belt Rank</th>
                <th className="py-4 px-5">Shift Batch</th>
                <th className="py-4 px-5">Branch Dojo</th>
                <th className="py-4 px-5">Monthly Amount</th>
                <th className="py-4 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {currentPaginatedStudents.map((std) => (
                <tr 
                  key={std.id} 
                  onClick={() => setDetailStudent(std)}
                  className="hover:bg-gradient-to-r hover:from-amber-50/50 hover:to-white transition-all duration-150 group cursor-pointer"
                >
                  <td className="py-4 px-5">
                    <span className="font-mono font-black text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-1 rounded-xl inline-block shadow-sm group-hover:border-red-400">
                      {std.admissionNo || std.admission_no}
                    </span>
                  </td>
                  <td className="py-4 px-5">
                    <div className="flex items-center gap-3.5">
                      {std.photo ? (
                        <img src={std.photo} alt={std.name} className="w-11 h-11 rounded-full object-cover border-2 border-red-500/30 shadow-md group-hover:scale-105 transition-transform" />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-gradient-to-br from-red-600 via-red-700 to-rose-800 text-white font-black text-sm flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                          {std.name ? std.name.charAt(0).toUpperCase() : 'C'}
                        </div>
                      )}
                      <div className="space-y-0.5">
                        <strong className="text-gray-900 font-black text-sm block leading-tight group-hover:text-red-600 transition-colors flex items-center gap-1.5 flex-wrap">
                          <span>{std.name}</span>
                          <span className="text-[9px] px-1.5 py-0.2 bg-gray-100 text-gray-500 rounded font-normal group-hover:bg-red-100 group-hover:text-red-700">360° Profile</span>
                          {(std.bloodGroup || std.blood_group) && (
                            <span className="text-[9px] px-1.5 py-0.2 bg-rose-50 text-rose-700 border border-rose-200 rounded font-black flex items-center gap-0.5 shadow-2xs">
                              🩸 {std.bloodGroup || std.blood_group}
                            </span>
                          )}
                          {(() => {
                            const ps = needsProfileUpdate(std);
                            if (!ps.needsAttention) return null;
                            const missingParts = [
                              ps.missingPhone && (ps.isAcademyPhone ? 'Real Parent Phone (Academy No. found)' : 'Phone'),
                              ps.missingGuardian && 'Parent Name',
                              ps.missingAddress && 'Address',
                              ps.missingDob && 'DOB',
                            ].filter(Boolean);
                            return (
                              <span
                                className="text-[9px] px-1.5 py-0.2 bg-amber-50 text-amber-800 border border-amber-300 rounded font-black flex items-center gap-0.5 shadow-2xs"
                                title={`Needs update: ${missingParts.join(', ')}`}
                              >
                                ⚠️ Needs Info
                              </span>
                            );
                          })()}
                        </strong>
                        <span className="text-[11px] text-gray-500 font-medium block">
                          Parent: {std.guardianName || std.guardian_name || 'Not Entered'} ({std.phone || 'Phone Missing'})
                          {(std.occupation || std.guardian_occupation) && (
                            <span className="text-red-600 font-bold ml-1.5">• {std.occupation || std.guardian_occupation}</span>
                          )}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-5">
                    {(() => {
                      const stdProg = resolveStudentProgram(std);
                      const isKarate = stdProg.toLowerCase().includes('karate');
                      const rawBelt = String(std.currentBelt || std.current_belt || '').trim();
                      const hasRealBelt = Boolean(rawBelt && !['no belt', 'no_belt', 'no-belt', 'n/a', 'none', 'null', 'undefined', ''].includes(rawBelt.toLowerCase()));
                      const canPromote = isKarate && hasRealBelt;
                      
                      if (canPromote) {
                        return (
                          <span className="px-3 py-1 rounded-full bg-gray-100/90 border border-gray-200 text-gray-800 font-bold text-xs inline-flex items-center gap-1 shadow-xs">
                            🥋 {rawBelt}
                          </span>
                        );
                      }
                      
                      return (
                        <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-800 border border-red-200 font-bold text-[11px] inline-flex items-center gap-1 shadow-xs">
                          {stdProg.toLowerCase().includes('boxing') && !stdProg.toLowerCase().includes('kick') ? '🥊 Boxing' :
                           stdProg.toLowerCase().includes('kick') ? '💥 Kick Boxing' :
                           stdProg.toLowerCase().includes('fitness') ? '🏋️ Fitness' :
                           stdProg.toLowerCase().includes('defense') ? '🛡️ Self Defense' :
                           stdProg.toLowerCase().includes('ladies') ? '🧕 Ladies Batch' :
                           stdProg.toLowerCase().includes('personal') ? '👑 Personal Training' :
                           stdProg}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="py-4 px-5">
                    <span className="px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-bold text-[11px] inline-block shadow-sm">
                      ⏰ {std.shift || 'Evening Batch'}
                    </span>
                  </td>
                  <td className="py-4 px-5 text-gray-700 font-bold text-xs">
                    {(() => {
                      const bVal = std.branch_name || std.branch_detail?.name || (typeof std.branch === 'object' ? std.branch?.name : std.branch) || std.branch_id || (std.shift ? String(std.shift).split('(')[0] : '');
                      return getStandardBranchName(bVal, branchesList);
                    })()}
                  </td>
                  <td className="py-4 px-5">
                    {(() => {
                      const feeSummary = buildCadetFeeSummary(std, globalFeeSettings);
                      const monthlyRate = feeSummary.feeRate;
                      const totalPending = feeSummary.totalPending;

                      return (
                        <div className="space-y-1">
                          <span className="px-2.5 py-0.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-300/80 text-[11px] font-black shadow-xs inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            ₹{monthlyRate}/mo
                          </span>
                          {std.scheduled_fee_amount && parseInt(std.scheduled_fee_amount) !== monthlyRate && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold block" title={`Effective ${std.scheduled_effective_month || 'Next Month'}`}>
                              Next: ₹{std.scheduled_fee_amount}/mo
                            </span>
                          )}
                          <div>
                            {totalPending > 0 ? (
                              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black inline-block">
                                Dues: ₹{totalPending}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold inline-block">
                                ✓ All Clear
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="py-4 px-5 text-right">
                    <div className="bg-gray-100/80 p-1 rounded-2xl border border-gray-200/80 inline-flex items-center gap-1 shadow-sm" onClick={(e) => e.stopPropagation()}>
                      {(() => {
                        const stdProg = resolveStudentProgram(std);
                        const isKarate = stdProg.toLowerCase().includes('karate');
                        const rawBelt = String(std.currentBelt || std.current_belt || '').trim();
                        const hasRealBelt = Boolean(rawBelt && !['no belt', 'no_belt', 'no-belt', 'n/a', 'none', 'null', 'undefined', ''].includes(rawBelt.toLowerCase()));
                        const canPromote = isKarate && hasRealBelt;
                        if (!canPromote) return null;
                        return (
                          <button
                            onClick={() => handleOpenPromoteModal(std)}
                            title="Promote Belt Rank & Generate Certificate"
                            className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white rounded-xl border border-emerald-200 transition shadow-xs cursor-pointer inline-flex items-center gap-1 text-[11px] font-black"
                          >
                            <Award className="w-3.5 h-3.5" />
                            <span>Promote</span>
                          </button>
                        );
                      })()}
                      <button
                        onClick={() => setDetailStudent(std)}
                        title="Inspect 360° Cadet Profile & Full Fee Breakdown"
                        className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white rounded-xl border border-indigo-200 transition shadow-xs cursor-pointer inline-flex items-center gap-1 text-[11px] font-black"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>360°</span>
                      </button>
                      <button
                        onClick={() => setActiveCardStudent(std)}
                        title="View Digital QR Profile Card"
                        className="p-1.5 bg-white text-amber-600 hover:bg-amber-500 hover:text-white rounded-xl border border-gray-200 transition shadow-xs cursor-pointer"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleOpenEditModal(std)}
                        title="Edit Cadet Details & Photo"
                        className="p-1.5 bg-white text-blue-600 hover:bg-blue-600 hover:text-white rounded-xl border border-gray-200 transition shadow-xs cursor-pointer"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeletingStudent(std)}
                        title="Remove Cadet from Academy"
                        className="p-1.5 bg-white text-red-600 hover:bg-red-600 hover:text-white rounded-xl border border-gray-200 transition shadow-xs cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Working Pagination Bar */}
        <div className="bg-gray-50/80 px-6 py-4 border-t border-gray-200/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-bold text-gray-700">
          <div className="flex items-center gap-3">
            <span>
              Showing {filteredStudents.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to {indexOfLastStudent} of {filteredStudents.length} cadets
            </span>
            <select
              value={itemsPerPage}
              onChange={(e) => {
                setItemsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold text-gray-800 focus:outline-none cursor-pointer shadow-sm"
            >
              <option value={5}>5 per page</option>
              <option value={10}>10 per page</option>
              <option value={20}>20 per page</option>
              <option value={50}>50 per page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 font-bold">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 transition cursor-pointer shadow-sm"
            >
              ‹ Prev
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
              <button
                key={page}
                onClick={() => setCurrentPage(page)}
                className={`w-8 h-8 rounded-xl font-black text-xs transition cursor-pointer shadow-sm ${
                  currentPage === page
                    ? 'bg-red-600 text-white shadow-red-500/30'
                    : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
                }`}
              >
                {page}
              </button>
            ))}

            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:opacity-40 transition cursor-pointer shadow-sm"
            >
              Next ›
            </button>
          </div>
        </div>
      </div>
    </>
  )}

      {/* MODAL: Automatic WhatsApp Welcome Dispatch Confirmation */}
      {welcomeDispatchModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-7 border border-emerald-200 text-center space-y-4 shadow-2xl">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 border border-emerald-300 rounded-full flex items-center justify-center mx-auto shadow-sm">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-black text-gray-900">Cadet Registered Successfully!</h3>
              <p className="text-xs text-gray-600">
                Admission No <strong className="text-red-600 font-mono">{welcomeDispatchModal.admNo}</strong> for <strong className="text-gray-900">{welcomeDispatchModal.studentName}</strong> has been saved.
              </p>
            </div>

            <div className="bg-emerald-50/80 p-3 rounded-2xl border border-emerald-200/80 space-y-2 text-left">
              <span className="text-[10px] font-black text-emerald-900 uppercase tracking-wider block">Choose WhatsApp Sender:</span>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    openWhatsApp({ phone: welcomeDispatchModal.phone, message: welcomeDispatchModal.rawMessage, channel: 'BUSINESS' });
                    setWelcomeDispatchModal(null);
                  }}
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <MessageSquare className="w-4 h-4" /> 🟢 Send via WhatsApp Business (Official)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openWhatsApp({ phone: welcomeDispatchModal.phone, message: welcomeDispatchModal.rawMessage, channel: 'REGULAR' });
                    setWelcomeDispatchModal(null);
                  }}
                  className="w-full py-2 px-4 bg-white hover:bg-gray-100 text-gray-800 border border-gray-300 rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <MessageSquare className="w-4 h-4 text-emerald-600" /> 💬 Send via Personal WhatsApp
                </button>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setWelcomeDispatchModal(null)}
                className="w-full py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition cursor-pointer"
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Cadet Printable Fee Receipt in Student Management */}
      {studentActiveReceipt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto bama-no-print">
          <div className="w-full max-w-lg bg-white text-gray-900 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative border border-gray-200">
            <button onClick={() => setStudentActiveReceipt(null)} className="absolute top-4 right-4 text-gray-400 hover:text-black cursor-pointer">
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-1 border-b border-gray-200 pb-4">
              <h2 className="text-xl font-black tracking-tight text-gray-900">{ACADEMY_INFO.name}</h2>
              <p className="text-xs text-gray-500 font-bold">{ACADEMY_INFO.headOffice.address}</p>
              <span className="inline-block px-3 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[11px] font-black uppercase tracking-wider mt-1.5 shadow-2xs">
                Official Fee Payment Receipt
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <span className="text-gray-500 font-medium">Receipt No:</span>
                <strong className="font-mono text-gray-900 font-black">{studentActiveReceipt.receipt_no}</strong>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <span className="text-gray-500 font-medium">Cadet Name:</span>
                <strong className="text-gray-900 font-black">{studentActiveReceipt.student_detail?.name}</strong>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <span className="text-gray-500 font-medium">Admission No:</span>
                <strong className="text-red-700 font-mono font-bold">{studentActiveReceipt.student_detail?.admissionNo || studentActiveReceipt.student_detail?.admission_no}</strong>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <span className="text-gray-500 font-medium">Branch Dojo:</span>
                <strong className="text-gray-800 font-bold">{studentActiveReceipt.branch}</strong>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <span className="text-gray-500 font-medium">Shift Batch:</span>
                <strong className="text-amber-800 font-bold">{studentActiveReceipt.shift}</strong>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <span className="text-gray-500 font-medium">Cleared Period / Month(s):</span>
                <strong className="text-gray-900 font-black">{studentActiveReceipt.month}</strong>
              </div>
              <div className="flex justify-between border-b border-gray-100 pb-2 bg-emerald-50/70 p-2.5 rounded-xl">
                <span className="text-emerald-800 font-bold">Total Paid:</span>
                <strong className="text-emerald-700 font-mono text-base font-black">₹{studentActiveReceipt.amount} (CLEARED)</strong>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={() => {
                  const recipient = resolveStudentWhatsAppRecipient({
                    name: studentActiveReceipt.student_detail?.name,
                    phone: studentActiveReceipt.parent_phone,
                    whatsapp: studentActiveReceipt.parent_phone
                  });
                  if (!recipient.ok) {
                    alert(recipient.message);
                    return;
                  }
                  const receiptMsg = 
                    `🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n\n` +
                    `🧾 *OFFICIAL FEE PAYMENT RECEIPT / ഫീസ് രസീത്*\n` +
                    `Receipt No: *${studentActiveReceipt.receipt_no}*\n` +
                    `Cadet Name: *${studentActiveReceipt.student_detail?.name}* (${studentActiveReceipt.student_detail?.admissionNo || ''})\n` +
                    `Branch Dojo: *${studentActiveReceipt.branch}*\n` +
                    `Shift: *${studentActiveReceipt.shift}*\n` +
                    `Cleared Month(s): *${studentActiveReceipt.month}*\n` +
                    `----------------------------------------\n` +
                    `Total Paid: *₹${studentActiveReceipt.amount}* (✅ FULLY PAID)\n` +
                    `Payment Status: *CLEARED / PAID*\n` +
                    `----------------------------------------\n\n` +
                    `Dear Parent (${studentActiveReceipt.parent_name}), we have successfully received and recorded your fee payment. Thank you! OSS 🥋`;
                  openWhatsApp({
                    phone: recipient.phone,
                    message: receiptMsg
                  });
                }}
                className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" /> Send Receipt on WhatsApp
              </button>

              <button
                type="button"
                onClick={() => triggerBamaPrint()}
                className="w-full sm:w-auto px-5 py-2.5 bg-gray-900 hover:bg-black text-white font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
            </div>
          </div>

          {/* Dedicated 1-Page BAMA Print Portal Engine */}
          <BamaPrintPortal>
            <CadetFeeReceiptPrint receipt={studentActiveReceipt} />
          </BamaPrintPortal>
        </div>
      )}

      {/* MODAL: New Cadet Admission Form */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                <Plus className="w-6 h-6 text-red-600" /> New Cadet Admission Form
              </h2>
              <button onClick={() => setShowAddModal(false)} className="p-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-full transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {/* Photo Upload & Inline Resizer Canvas Box */}
              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                <label className="text-gray-700 font-bold flex items-center gap-2">
                  <Camera className="w-4 h-4 text-red-600" /> Cadet Photo (Fixed {FIXED_AVATAR_DIM}x{FIXED_AVATAR_DIM} px HD Resizer)
                </label>

                <div className="flex items-start gap-4">
                  <div className="w-24 h-24 rounded-2xl bg-gray-100 border-2 border-red-500/30 flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm relative">
                    {addPhotoState.rawSrc ? (
                      <canvas ref={addCanvasRef} className="w-full h-full object-cover rounded-xl" />
                    ) : formData.photo ? (
                      <img src={formData.photo} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-gray-400">
                        <ImageIcon className="w-6 h-6" />
                        <span className="text-[9px]">No Photo</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 flex-grow">
                    <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-bold rounded-xl text-xs shadow-md transition">
                      <Upload className="w-4 h-4" /> Select Cadet Photo File
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAddPhotoPick}
                        className="hidden"
                      />
                    </label>

                    {/* Inline Zoom & Pan Controls Sliders */}
                    {addPhotoState.rawSrc && (
                      <div className="mt-2 p-3 bg-white rounded-xl border border-gray-200 space-y-2 shadow-sm">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="text-[9px] text-gray-500 font-bold block">Zoom ({addPhotoState.zoom.toFixed(1)}x)</label>
                            <input
                              type="range"
                              min="0.4"
                              max="3.0"
                              step="0.1"
                              value={addPhotoState.zoom}
                              onChange={(e) => setAddPhotoState({ ...addPhotoState, zoom: parseFloat(e.target.value) })}
                              className="w-full accent-red-600 cursor-pointer"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-gray-500 font-bold block">Move X ({addPhotoState.panX}px)</label>
                            <input
                              type="range"
                              min="-100"
                              max="100"
                              step="5"
                              value={addPhotoState.panX}
                              onChange={(e) => setAddPhotoState({ ...addPhotoState, panX: parseInt(e.target.value) })}
                              className="w-full accent-red-600 cursor-pointer"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-gray-500 font-bold block">Move Y ({addPhotoState.panY}px)</label>
                            <input
                              type="range"
                              min="-100"
                              max="100"
                              step="5"
                              value={addPhotoState.panY}
                              onChange={(e) => setAddPhotoState({ ...addPhotoState, panY: parseInt(e.target.value) })}
                              className="w-full accent-red-600 cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Form Fields Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Student Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Full cadet name..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-red-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Parent / Guardian Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.guardianName}
                    onChange={(e) => setFormData({ ...formData, guardianName: e.target.value })}
                    placeholder="Father / Mother name..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-red-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <Briefcase className="w-3.5 h-3.5 text-red-600" /> Occupation
                  </label>
                  <input
                    type="text"
                    value={formData.occupation}
                    onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                    placeholder="Student, Govt Job, Business..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-red-500 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value, whatsapp: formData.whatsapp || e.target.value })}
                    placeholder="+91 98460..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-red-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">WhatsApp Number *</label>
                  <input
                    type="tel"
                    required
                    value={formData.whatsapp}
                    onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                    placeholder="+91 98460..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-red-500 transition"
                  />
                </div>
              </div>

              {/* Row 3: Enrolled Course & Belt Level */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-red-600" /> Course / Discipline *
                  </label>
                  <select
                    value={formData.program || 'Karate (Shotokan)'}
                    onChange={(e) => {
                      const prog = e.target.value;
                      const isKarate = prog === 'Karate (Shotokan)';
                      const isKick = prog.toLowerCase().includes('kick');
                      const isFit = prog.toLowerCase().includes('fitness') || prog.toLowerCase().includes('ladies');
                      let targetBranchName = formData.branch_name || formData.branch;
                      let targetBranchId = formData.branch_id || formData.branch;
                      if (isKick) {
                        const kb = branchesList.find(b => String(b.name || '').toLowerCase().includes('kick'));
                        if (kb) { targetBranchName = kb.name; targetBranchId = kb.id; }
                      } else if (isFit && String(targetBranchName || '').toLowerCase().includes('pulikkal') && !String(targetBranchName || '').toLowerCase().includes('ledies')) {
                        const fb = branchesList.find(b => String(b.name || '').toLowerCase().includes('ledies') || String(b.name || '').toLowerCase().includes('ladies') || String(b.name || '').toLowerCase().includes('fittnaes'));
                        if (fb) { targetBranchName = fb.name; targetBranchId = fb.id; }
                      }
                      const shifts = getDynamicShiftOptions(targetBranchName, prog, branchesList);
                      const feeInfo = getBranchFeeSettings(targetBranchName, branchesList, prog);
                      const activeFee = feeInfo.billingMode === 'TERM_ONLY' ? (feeInfo.schoolBatchFee || 500) : (feeInfo.monthlyFee || (isKick ? 1000 : 500));
                      setFormData(prev => ({
                        ...prev,
                        program: prog,
                        branch: targetBranchName,
                        branch_name: targetBranchName,
                        branch_id: targetBranchId,
                        currentBelt: isKarate ? (prev.currentBelt === 'No Belt' ? 'White Belt' : prev.currentBelt) : 'No Belt',
                        shift: shifts.length > 0 ? shifts[0] : prev.shift,
                        ...(targetBranchName !== prev.branch_name ? {
                          admissionFee: feeInfo.admissionFee ?? (isKick ? 1500 : 1000),
                          admissionFeePaidAmount: feeInfo.admissionFee ?? (isKick ? 1500 : 1000),
                          feeAmount: activeFee,
                          initialPaidAmount: activeFee
                        } : {})
                      }));
                    }}
                    className="w-full bg-red-50/60 border border-red-200 rounded-xl px-3 py-2.5 text-gray-900 font-bold text-xs focus:bg-white focus:outline-none focus:border-red-500 cursor-pointer transition"
                  >
                    {PROGRAM_OPTIONS.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                {(!formData.program || formData.program === 'Karate (Shotokan)') ? (
                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Belt Level *</label>
                    <select
                      value={formData.currentBelt}
                      onChange={(e) => setFormData({ ...formData, currentBelt: e.target.value })}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 text-xs focus:bg-white focus:outline-none focus:border-red-500 cursor-pointer transition"
                    >
                      {BELT_LEVELS.map(b => (
                        <option key={b.name} value={b.name}>{b.name}</option>
                      ))}
                      {formData.currentBelt && !BELT_LEVELS.some(b => b.name === formData.currentBelt) && (
                        <option value={formData.currentBelt}>{formData.currentBelt}</option>
                      )}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-gray-400 font-bold mb-1">Belt Level</label>
                    <div className="w-full bg-gray-100 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-500 font-semibold text-xs flex items-center justify-between">
                      <span>No Belt Required</span>
                      <span className="text-[10px] bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded font-mono">N/A</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Row 3.2: Date of Birth, Age, Gender & Blood Group */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-red-600" /> Date of Birth *
                  </label>
                  <input
                    type="date"
                    required
                    min="1940-01-01"
                    max={getTodayISO()}
                    value={formData.dob || ''}
                    onChange={(e) => {
                      const dobVal = e.target.value;
                      const calculatedAge = calculateAgeFromDOB(dobVal);
                      setFormData({ ...formData, dob: dobVal, ...(calculatedAge !== null ? { age: calculatedAge } : {}) });
                    }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 font-bold text-xs focus:bg-white focus:outline-none focus:border-red-500 transition cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" /> Age (Auto) *
                  </label>
                  <input
                    type="number"
                    min="2"
                    max="90"
                    required
                    value={formData.age}
                    onChange={(e) => setFormData({ ...formData, age: e.target.value ? parseInt(e.target.value, 10) : '' })}
                    className="w-full bg-emerald-50/80 border border-emerald-300 rounded-xl px-3 py-2.5 text-emerald-900 font-black text-xs focus:bg-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-blue-600" /> Gender *
                  </label>
                  <select
                    value={formData.gender || 'Male'}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 font-bold text-xs focus:bg-white focus:outline-none focus:border-red-500 transition cursor-pointer"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5 text-rose-600" /> Blood Group *
                  </label>
                  <select
                    required
                    value={formData.bloodGroup || formData.blood_group || 'O+'}
                    onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value, blood_group: e.target.value })}
                    className="w-full bg-rose-50/70 border border-rose-300 rounded-xl px-3 py-2.5 text-rose-900 font-black text-xs focus:bg-white focus:outline-none focus:border-rose-500 transition cursor-pointer"
                  >
                    {BLOOD_GROUP_OPTIONS.map(bg => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 3.5: Branch Dojo Selector */}
              <div>
                <label className="block text-gray-700 font-bold mb-1 text-red-600 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-red-600" /> Branch Dojo *
                  </span>
                  <span className="text-[10px] text-gray-500 font-normal">Select branch to view shifts & fees</span>
                </label>
                <select
                  required
                  value={(() => {
                    const bVal = formData.branch_name || formData.branch;
                    const found = branchesList.find(b => b.name === bVal || b.id === bVal);
                    return found ? found.name : (bVal || '');
                  })()}
                  onChange={async (e) => {
                    const selVal = e.target.value;
                    const matchedB = branchesList.find(b => 
                      b.name === selVal || 
                      b.id === selVal ||
                      String(b.name).toLowerCase() === String(selVal).toLowerCase()
                    );
                    const bId = matchedB?.id || selVal;
                    const bName = matchedB?.name || selVal;
                    const bLow = String(bName || '').toLowerCase();
                    let nextProg = formData.program || 'Karate (Shotokan)';
                    let nextBelt = formData.currentBelt || 'White Belt';
                    if (bLow.includes('kick')) {
                      nextProg = 'Kick Boxing';
                      nextBelt = 'No Belt';
                    } else if (bLow.includes('ledies') || bLow.includes('ladies') || bLow.includes('fittnaes')) {
                      nextProg = 'Fitness Training';
                      nextBelt = 'No Belt';
                    } else if (nextProg === 'Kick Boxing' || nextProg === 'Fitness Training') {
                      nextProg = 'Karate (Shotokan)';
                      nextBelt = 'White Belt';
                    }
                    const branchShifts = getDynamicShiftOptions(bName, nextProg, branchesList);
                    const defaultShift = branchShifts.length > 0 ? branchShifts[0] : 'Evening Batch (5:00 PM - 7:00 PM)';
                    
                    const feeInfo = getBranchFeeSettings(bName, branchesList, nextProg);
                    const isSchool = feeInfo.billingMode === 'TERM_ONLY' || ['school', 'amlp', 'gmlp', 'ansar', 'btamup', 'btmamup', 'gmup', 'koonol', 'neerad', 'kanjiraparaba', 'pengad', 'chanda', 'ganapath'].some(k => bLow.includes(k));
                    const bPlan = isSchool ? 'SCHOOL_BATCH' : 'REGULAR';
                    const activeFee = bPlan === 'SCHOOL_BATCH' ? (feeInfo.schoolBatchFee || 500) : (feeInfo.monthlyFee || 500);

                    setFormData(prev => ({
                      ...prev,
                      branch: bName,
                      branch_id: bId,
                      branch_name: bName,
                      program: nextProg,
                      currentBelt: nextBelt,
                      shift: defaultShift,
                      billingPlan: bPlan,
                      billing_plan: bPlan,
                      feeFrequency: isSchool ? 'QUARTERLY' : 'MONTHLY',
                      fee_frequency: isSchool ? 'QUARTERLY' : 'MONTHLY',
                      feeCycleMonths: isSchool ? 3 : 1,
                      admissionFee: feeInfo.admissionFee ?? 1000,
                      admissionFeePaidAmount: feeInfo.admissionFee ?? 1000,
                      feeAmount: activeFee,
                      initialPaidAmount: activeFee
                    }));
                  }}
                  className="w-full bg-white border-2 border-red-300 rounded-xl px-3 py-2.5 text-gray-900 font-bold focus:bg-white focus:outline-none focus:border-red-600 cursor-pointer transition shadow-xs"
                >
                  <option value="">-- Select Dojo Branch * --</option>
                  {branchesList.map(b => (
                    <option key={b.id || b.name} value={b.name}>
                      {b.name} {b.code ? `(${b.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Training Shift Batch Selector Field */}
              <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-2xl space-y-2">
                <label className="text-amber-800 font-bold text-xs flex items-center gap-1.5 uppercase tracking-wider">
                  <Clock className="w-4 h-4 text-amber-600" /> Training Shift / Batch ({formData.program || 'Course'}) *
                </label>
                <select
                  value={formData.shift}
                  onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                  className="w-full bg-white border border-amber-300 rounded-xl px-3.5 py-2.5 text-gray-900 font-bold text-xs focus:outline-none focus:border-amber-500 cursor-pointer"
                >
                  {!formData.branch && !formData.branch_name ? (
                    <option value="">-- Select Dojo Branch First --</option>
                  ) : (
                    (() => {
                      const opts = getDynamicShiftOptions(formData.branch_name || formData.branch, formData.program, branchesList);
                      const finalOpts = (formData.shift && !opts.includes(formData.shift)) ? [formData.shift, ...opts] : opts;
                      return finalOpts.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ));
                    })()
                  )}
                </select>
              </div>

              {/* Full Residential Address Details Field */}
              <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-2xl space-y-1.5">
                <label className="text-gray-700 font-bold text-xs flex items-center gap-1.5 uppercase tracking-wider">
                  <MapPin className="w-4 h-4 text-red-600" /> Full Residential Address *
                </label>
                <textarea
                  rows={2}
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="House Name / House No, Street, Locality, Place, City, Pincode..."
                  className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-gray-900 text-xs placeholder-gray-400 focus:outline-none focus:border-red-500 transition"
                />
              </div>

              {/* One-Time Admission Fee (Total & Custom Amount Paid) */}
              <div className="p-4 bg-amber-50/80 border-2 border-amber-200/90 rounded-2xl space-y-3 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label className="text-amber-900 font-black text-xs flex items-center gap-1.5 uppercase tracking-wider">
                      <Award className="w-4 h-4 text-amber-600" /> One-Time Admission Fee (Total: ₹{formData.admissionFee}) *
                      {formData.admissionFee === 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider ml-1">
                          🎁 FREE / WAIVED
                        </span>
                      )}
                    </label>
                    <p className="text-[10px] text-amber-700/80">
                      {formData.admissionFee === 0 
                        ? 'Admission Fee is waived (₹0 Free). Cadet will not have admission fee pending dues.' 
                        : 'Enter exact admission fee collected from parent now.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-gray-600 font-bold">Total:</span>
                      <input
                        type="number"
                        value={formData.admissionFee}
                        onChange={(e) => {
                          const val = e.target.value;
                          const total = val === '' ? '' : Math.max(0, parseInt(val) || 0);
                          const prevTotal = formData.admissionFee;
                          const wasFullPaid = formData.admissionFeePaidAmount === prevTotal || formData.admissionFeePaidAmount === 0;
                          setFormData({
                            ...formData,
                            admissionFee: total,
                            admissionFeePaidAmount: total === 0 ? 0 : (wasFullPaid && formData.admissionFeePaidAmount !== 0 ? total : (formData.admissionFeePaidAmount > total ? total : formData.admissionFeePaidAmount))
                          });
                        }}
                        className={`w-24 bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-amber-900 font-black text-xs font-mono text-right focus:outline-none focus:border-amber-500 `}
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-emerald-700 font-bold">Amount Paid Now:</span>
                      <input
                        type="number"
                        disabled={formData.admissionFee === 0}
                        value={formData.admissionFee === 0 ? 0 : formData.admissionFeePaidAmount}
                        onChange={(e) => setFormData({ ...formData, admissionFeePaidAmount: parseInt(e.target.value) || 0 })}
                        className={`w-28 bg-white border-2 border-emerald-500 rounded-xl px-2.5 py-1.5 text-emerald-700 font-black text-sm font-mono text-right focus:outline-none focus:border-emerald-600 shadow-sm ${formData.admissionFee === 0 ? 'opacity-60 cursor-not-allowed bg-gray-100' : ''}`}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/60">
                  <span className="text-[10px] text-gray-600 font-bold">Quick Presets:</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, admissionFee: 0, admissionFeePaidAmount: 0 })}
                      className={`px-3 py-1 rounded-lg text-xs font-black transition cursor-pointer flex items-center gap-1 ${
                        formData.admissionFee === 0
                          ? 'bg-emerald-700 text-white shadow ring-2 ring-emerald-500'
                          : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300'
                      }`}
                    >
                      🎁 Free / Waived (₹0)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const baseTotal = formData.admissionFee === 0 ? 1000 : formData.admissionFee;
                        setFormData({ ...formData, admissionFee: baseTotal, admissionFeePaidAmount: baseTotal });
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        formData.admissionFee > 0 && formData.admissionFeePaidAmount === formData.admissionFee
                          ? 'bg-emerald-600 text-white shadow'
                          : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                      }`}
                    >
                      ✓ Full Paid (₹{formData.admissionFee === 0 ? 1000 : formData.admissionFee})
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const baseTotal = formData.admissionFee === 0 ? 1000 : formData.admissionFee;
                        setFormData({ ...formData, admissionFee: baseTotal, admissionFeePaidAmount: Math.floor(baseTotal / 2) });
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        formData.admissionFee > 0 && formData.admissionFeePaidAmount === Math.floor(formData.admissionFee / 2)
                          ? 'bg-amber-600 text-white shadow'
                          : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                      }`}
                    >
                      Half Paid (₹{Math.floor((formData.admissionFee === 0 ? 1000 : formData.admissionFee) / 2)})
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const baseTotal = formData.admissionFee === 0 ? 1000 : formData.admissionFee;
                        setFormData({ ...formData, admissionFee: baseTotal, admissionFeePaidAmount: 0 });
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        formData.admissionFee > 0 && formData.admissionFeePaidAmount === 0
                          ? 'bg-red-100 text-red-700 border border-red-300 shadow'
                          : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                      }`}
                    >
                      ❌ ₹0 (Pending ₹{formData.admissionFee === 0 ? 1000 : formData.admissionFee})
                    </button>
                  </div>
                </div>
              </div>

              {/* Fee Billing Frequency Field */}
              <div className="p-4 bg-blue-50/80 border-2 border-blue-200/90 rounded-2xl space-y-3 shadow-sm">
                <div>
                  <label className="text-blue-900 font-black text-xs flex items-center gap-1.5 uppercase tracking-wider">
                    <Clock className="w-4 h-4 text-blue-600" /> Fee Billing Frequency Plan *
                  </label>
                  <p className="text-[10px] text-blue-700/80 mt-0.5">Select whether cadet pays once in 3 months (School Batch) or every month (Regular Dojo).</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div 
                    onClick={() => {
                      const curB = formData.branch || formData.branch_name;
                      const fInfo = getBranchFeeSettings(curB, branchesList);
                      const targetFee = fInfo.monthlyFee || 500;
                      setFormData({ 
                        ...formData, 
                        feeFrequency: 'MONTHLY',
                        fee_frequency: 'MONTHLY',
                        billingPlan: 'REGULAR',
                        billing_plan: 'REGULAR',
                        feeCycleMonths: 1,
                        feeAmount: targetFee,
                        initialPaidAmount: targetFee
                      });
                    }}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition flex items-center gap-2.5 ${
                      (formData.feeFrequency || 'MONTHLY') === 'MONTHLY'
                        ? 'bg-blue-600 text-white border-blue-700 shadow-sm ring-2 ring-blue-300'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      (formData.feeFrequency || 'MONTHLY') === 'MONTHLY' ? 'border-white bg-white' : 'border-gray-400'
                    }`}>
                      {(formData.feeFrequency || 'MONTHLY') === 'MONTHLY' && <div className="w-2 h-2 rounded-full bg-blue-600" />}
                    </div>
                    <div>
                      <span className="font-black text-xs block">🥋 Regular Dojo</span>
                      <span className={`text-[10px] block ${ (formData.feeFrequency || 'MONTHLY') === 'MONTHLY' ? 'text-blue-100' : 'text-gray-500' }`}>Monthly (₹{formData.feeAmount}/Month)</span>
                    </div>
                  </div>

                  <div 
                    onClick={() => {
                      const curB = formData.branch || formData.branch_name;
                      const fInfo = getBranchFeeSettings(curB, branchesList);
                      const targetFee = fInfo.schoolBatchFee || 500;
                      setFormData({ 
                        ...formData, 
                        feeFrequency: 'QUARTERLY',
                        fee_frequency: 'QUARTERLY',
                        billingPlan: 'SCHOOL_BATCH',
                        billing_plan: 'SCHOOL_BATCH',
                        feeCycleMonths: 3,
                        feeAmount: targetFee,
                        initialPaidAmount: targetFee
                      });
                    }}
                    className={`p-3 rounded-xl border-2 cursor-pointer transition flex items-center gap-2.5 ${
                      formData.feeFrequency === 'QUARTERLY'
                        ? 'bg-blue-600 text-white border-blue-700 shadow-sm ring-2 ring-blue-300'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      formData.feeFrequency === 'QUARTERLY' ? 'border-white bg-white' : 'border-gray-400'
                    }`}>
                      {formData.feeFrequency === 'QUARTERLY' && <div className="w-2 h-2 rounded-full bg-blue-600" />}
                    </div>
                    <div>
                      <span className="font-black text-xs block">🏫 School Batch</span>
                      <span className={`text-[10px] block ${ formData.feeFrequency === 'QUARTERLY' ? 'text-blue-100' : 'text-gray-500' }`}>Every 3 Months (₹{formData.feeAmount} for 3 Mos)</span>
                    </div>
                  </div>
                </div>

                {/* Live Multi-Month Coverage Notice */}
                {(() => {
                  const freq = formData.feeFrequency || 'MONTHLY';
                  const covered = getCoveredMonthsFromDate(formData.joiningDate, freq);
                  return (
                    <div className="px-3 py-2 bg-white/90 border border-blue-200 rounded-xl text-[11px] text-blue-900 font-semibold flex items-center justify-between gap-2 flex-wrap">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        <span>Covered Period upon Paying <strong>₹{formData.feeAmount}</strong>:</span>
                      </span>
                      <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-md text-[10px]">
                        {covered.join(' + ')} ({covered.length === 1 ? '1 Month Cleared' : `${covered.length} Months Term Cleared`})
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Monthly/Term Tuition Fee & Custom Amount Paid Field */}
              <div className="p-4 bg-emerald-50/80 border-2 border-emerald-200/90 rounded-2xl space-y-3 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label className="text-emerald-900 font-black text-xs flex items-center gap-1.5 uppercase tracking-wider">
                      <CreditCard className="w-4 h-4 text-emerald-600" /> Tuition Fee (Rate: ₹{formData.feeAmount} / {formData.feeFrequency === 'QUARTERLY' ? '3 Months' : formData.feeFrequency === 'MONTHLY' ? 'Month' : 'Cycle'}) *
                    </label>
                    <p className="text-[10px] text-emerald-700/80">Enter tuition fee collected from parent now.</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-gray-600 font-bold">Monthly Fee:</span>
                      <input
                        type="number"
                        value={formData.feeAmount}
                        onChange={(e) => {
                          const amt = parseInt(e.target.value) || 0;
                          const prevAmt = formData.feeAmount;
                          const wasFullPaid = formData.initialPaidAmount === prevAmt || formData.initialPaidAmount === 0;
                          setFormData({
                            ...formData,
                            feeAmount: amt,
                            initialPaidAmount: wasFullPaid && formData.initialPaidAmount !== 0 ? amt : (formData.initialPaidAmount > amt ? amt : formData.initialPaidAmount)
                          });
                        }}
                        className={`w-24 bg-white border border-emerald-300 rounded-xl px-2.5 py-1.5 text-amber-900 font-black text-xs font-mono text-right focus:outline-none focus:border-emerald-500 `}
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-emerald-700 font-bold">Amount Paid Now:</span>
                      <input
                        type="number"
                        value={formData.initialPaidAmount}
                        onChange={(e) => setFormData({ ...formData, initialPaidAmount: parseInt(e.target.value) || 0 })}
                        className="w-28 bg-white border-2 border-emerald-500 rounded-xl px-2.5 py-1.5 text-emerald-700 font-black text-sm font-mono text-right focus:outline-none focus:border-emerald-600 shadow-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-200/60">
                  <span className="text-[10px] text-gray-600 font-bold">Quick Presets:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, initialPaidAmount: formData.feeAmount })}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        formData.initialPaidAmount === formData.feeAmount
                          ? 'bg-emerald-600 text-white shadow'
                          : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                      }`}
                    >
                      ✓ Full Paid (₹{formData.feeAmount})
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, initialPaidAmount: 0 })}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        formData.initialPaidAmount === 0
                          ? 'bg-red-100 text-red-700 border border-red-300 shadow'
                          : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                      }`}
                    >
                      ❌ ₹0 (Pending)
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Payment Balance Summary Box */}
              <div className="p-4 bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 text-white rounded-2xl border border-gray-700 flex items-center justify-between text-xs font-bold shadow-xl">
                <div className="space-y-0.5">
                  <span className="text-gray-300 block text-[10px] uppercase font-bold tracking-wider">TOTAL COLLECTED NOW AT ADMISSION</span>
                  <span className="text-emerald-400 font-black text-lg font-mono">
                    ₹{(parseInt(formData.admissionFeePaidAmount) || 0) + (parseInt(formData.initialPaidAmount) || 0)} Paid
                  </span>
                </div>

                <div className="text-right space-y-0.5">
                  <span className="text-gray-300 block text-[10px] uppercase font-bold tracking-wider">REMAINING PENDING DUES</span>
                  <span className={`font-black text-lg font-mono ${
                    Math.max(0, ((parseInt(formData.admissionFee) || 0) + (parseInt(formData.feeAmount) || 0)) - ((parseInt(formData.admissionFeePaidAmount) || 0) + (parseInt(formData.initialPaidAmount) || 0))) === 0
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }`}>
                    ₹{Math.max(0, ((parseInt(formData.admissionFee) || 0) + (parseInt(formData.feeAmount) || 0)) - ((parseInt(formData.admissionFeePaidAmount) || 0) + (parseInt(formData.initialPaidAmount) || 0)))} Dues
                  </span>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-black text-xs shadow-lg shadow-red-500/25 flex items-center gap-2 transform hover:-translate-y-0.5 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Admit New Cadet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Cadet Profile - FULL PRO MAX ALL PERSONAL DETAILS EDITABLE */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
                <Edit className="w-6 h-6 text-blue-600" /> Edit Cadet Profile Details
              </h2>
              <button onClick={() => setEditingStudent(null)} className="p-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-full transition">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdate} className="space-y-4 text-xs">
              {/* Photo Upload & Resizer Box */}
              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                <label className="text-gray-700 font-bold flex items-center gap-2">
                  <Camera className="w-4 h-4 text-blue-600" /> Cadet Photo (Fixed {FIXED_AVATAR_DIM}x{FIXED_AVATAR_DIM} px HD)
                </label>

                <div className="flex items-start gap-4">
                  <div className="w-24 h-24 rounded-2xl bg-gray-100 border-2 border-blue-500/30 flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm relative">
                    {editPhotoState.rawSrc ? (
                      <canvas ref={editCanvasRef} className="w-full h-full object-cover rounded-xl" />
                    ) : editingStudent.photo ? (
                      <img src={editingStudent.photo} alt="Preview" className="w-full h-full object-cover rounded-xl" />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-gray-400">
                        <ImageIcon className="w-6 h-6" />
                        <span className="text-[9px]">No Photo</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 flex-grow">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md transition">
                        <Upload className="w-4 h-4" /> Select / Change Photo File
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleEditPhotoPick}
                          className="hidden"
                        />
                      </label>

                      {(editingStudent.photo || editPhotoState.rawSrc) && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStudent({ ...editingStudent, photo: '' });
                            setEditPhotoState({ rawSrc: '', zoom: 1.0, panX: 0, panY: 0 });
                          }}
                          className="px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove Pic
                        </button>
                      )}
                    </div>

                    {editPhotoState.rawSrc && (
                      <div className="mt-2 p-3 bg-white rounded-xl border border-gray-200 space-y-2 shadow-sm">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="text-[9px] text-gray-500 font-bold block">Zoom ({editPhotoState.zoom.toFixed(1)}x)</label>
                            <input
                              type="range"
                              min="0.4"
                              max="3.0"
                              step="0.1"
                              value={editPhotoState.zoom}
                              onChange={(e) => setEditPhotoState({ ...editPhotoState, zoom: parseFloat(e.target.value) })}
                              className="w-full accent-blue-600 cursor-pointer"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-gray-500 font-bold block">Move X ({editPhotoState.panX}px)</label>
                            <input
                              type="range"
                              min="-100"
                              max="100"
                              step="5"
                              value={editPhotoState.panX}
                              onChange={(e) => setEditPhotoState({ ...editPhotoState, panX: parseInt(e.target.value) })}
                              className="w-full accent-blue-600 cursor-pointer"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-gray-500 font-bold block">Move Y ({editPhotoState.panY}px)</label>
                            <input
                              type="range"
                              min="-100"
                              max="100"
                              step="5"
                              value={editPhotoState.panY}
                              onChange={(e) => setEditPhotoState({ ...editPhotoState, panY: parseInt(e.target.value) })}
                              className="w-full accent-blue-600 cursor-pointer"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 1: Student Name, Parent Name & Occupation */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Student Name *</label>
                  <input
                    type="text"
                    required
                    value={editingStudent.name || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, name: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 focus:bg-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Parent / Guardian Name</label>
                  <input
                    type="text"
                    placeholder="Father / Mother / Guardian name..."
                    value={editingStudent.guardianName || editingStudent.guardian_name || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, guardianName: e.target.value, guardian_name: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 focus:bg-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <Briefcase className="w-3.5 h-3.5 text-blue-600" /> Occupation
                  </label>
                  <input
                    type="text"
                    value={editingStudent.occupation || editingStudent.guardian_occupation || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, occupation: e.target.value, guardian_occupation: e.target.value })}
                    placeholder="Student, Govt Job, Business..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
              </div>

              {/* Row 2: Phone & WhatsApp Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={editingStudent.phone || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, phone: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 focus:bg-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-gray-700 font-bold mb-1">WhatsApp Number *</label>
                  <input
                    type="tel"
                    required
                    value={editingStudent.whatsapp || editingStudent.phone || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, whatsapp: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 focus:bg-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
              </div>

              {/* Row 3: Course, Belt Level, DOB & Age */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-blue-600" /> Course / Discipline *
                  </label>
                  <select
                    value={editingStudent.program || editingStudent.course || 'Karate (Shotokan)'}
                    onChange={(e) => {
                      const prog = e.target.value;
                      const isKarate = prog === 'Karate (Shotokan)';
                      const shifts = getDynamicShiftOptions(editingStudent.branch || editingStudent.branch_name, prog, branchesList);
                      setEditingStudent({
                        ...editingStudent,
                        program: prog,
                        course: prog,
                        currentBelt: isKarate ? (editingStudent.currentBelt === 'No Belt' ? 'White Belt' : editingStudent.currentBelt) : 'No Belt',
                        current_belt: isKarate ? (editingStudent.current_belt === 'No Belt' ? 'White Belt' : editingStudent.current_belt) : 'No Belt',
                        shift: shifts.length > 0 ? shifts[0] : editingStudent.shift
                      });
                    }}
                    className="w-full bg-blue-50/60 border border-blue-200 rounded-xl px-3 py-2.5 text-gray-900 font-bold text-xs focus:bg-white focus:outline-none focus:border-blue-500 cursor-pointer transition"
                  >
                    {PROGRAM_OPTIONS.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                {(!editingStudent.program || editingStudent.program === 'Karate (Shotokan)') ? (
                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Belt Level *</label>
                    <select
                      value={editingStudent.currentBelt || editingStudent.current_belt || 'White Belt'}
                      onChange={(e) => setEditingStudent({ ...editingStudent, currentBelt: e.target.value, current_belt: e.target.value })}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 text-xs focus:bg-white focus:outline-none focus:border-blue-500 cursor-pointer transition"
                    >
                      {BELT_LEVELS.map(b => (
                        <option key={b.name} value={b.name}>{b.name}</option>
                      ))}
                      {editingStudent.currentBelt && !BELT_LEVELS.some(b => b.name === editingStudent.currentBelt) && (
                        <option value={editingStudent.currentBelt}>{editingStudent.currentBelt}</option>
                      )}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-gray-400 font-bold mb-1">Belt Level</label>
                    <div className="w-full bg-gray-100 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-500 font-semibold text-xs flex items-center justify-between">
                      <span>No Belt Required</span>
                      <span className="text-[10px] bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded font-mono">N/A</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Row 3.2: Date of Birth, Age, Gender & Blood Group */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" /> Date of Birth
                  </label>
                  <input
                    type="date"
                    min="1940-01-01"
                    max={getTodayISO()}
                    value={editingStudent.dob || ''}
                    onChange={(e) => {
                      const dobVal = e.target.value;
                      const calculatedAge = calculateAgeFromDOB(dobVal);
                      setEditingStudent({
                        ...editingStudent,
                        dob: dobVal,
                        ...(dobVal ? (calculatedAge !== null ? { age: calculatedAge } : {}) : {})
                      });
                    }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 font-bold text-xs focus:bg-white focus:outline-none focus:border-blue-500 transition cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" /> Age (Auto)
                  </label>
                  <input
                    type="number"
                    min="2"
                    max="90"
                    value={editingStudent.age ?? ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, age: e.target.value ? parseInt(e.target.value, 10) : '' })}
                    className="w-full bg-emerald-50/80 border border-emerald-300 rounded-xl px-3 py-2.5 text-emerald-900 font-black text-xs focus:bg-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-blue-600" /> Gender *
                  </label>
                  <select
                    value={editingStudent.gender || 'Male'}
                    onChange={(e) => setEditingStudent({ ...editingStudent, gender: e.target.value })}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 font-bold text-xs focus:bg-white focus:outline-none focus:border-blue-500 transition cursor-pointer"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1 flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5 text-rose-600" /> Blood Group *
                  </label>
                  <select
                    required
                    value={editingStudent.bloodGroup || editingStudent.blood_group || 'O+'}
                    onChange={(e) => setEditingStudent({ ...editingStudent, bloodGroup: e.target.value, blood_group: e.target.value })}
                    className="w-full bg-rose-50/70 border border-rose-300 rounded-xl px-3 py-2.5 text-rose-900 font-black text-xs focus:bg-white focus:outline-none focus:border-blue-500 transition cursor-pointer"
                  >
                    {BLOOD_GROUP_OPTIONS.map(bg => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 3.5: Branch Dojo (Select & Transfer Branch) */}
              <div>
                <label className="block text-gray-700 font-bold mb-1 truncate flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-700">Branch Dojo *</span>
                  <span className="text-[9px] text-emerald-800 font-black bg-emerald-100/80 px-1.5 py-0.5 rounded border border-emerald-300 ml-1">✓ Change Branch</span>
                </label>
                <select
                  value={editingStudent.branch_name || editingStudent.branch || ''}
                  onChange={(e) => {
                    const selectedName = e.target.value;
                    const matchedB = branchesList.find(b => 
                      String(b.name).toLowerCase() === String(selectedName).toLowerCase() ||
                      String(b.id) === String(selectedName) ||
                      String(b.code).toLowerCase() === String(selectedName).toLowerCase()
                    );
                    const bName = matchedB ? matchedB.name : selectedName;
                    const bId = matchedB ? matchedB.id : selectedName;
                    const bNameLow = String(bName || '').toLowerCase();
                    let nextProg = editingStudent.program || 'Karate (Shotokan)';
                    let nextBelt = editingStudent.currentBelt || editingStudent.current_belt || 'White Belt';
                    if (bNameLow.includes('kick')) {
                      nextProg = 'Kick Boxing';
                      nextBelt = 'Kick Boxing';
                    } else if (bNameLow.includes('ledies') || bNameLow.includes('ladies') || bNameLow.includes('fittnaes')) {
                      nextProg = 'Fitness Training';
                      nextBelt = 'Fitness Training';
                    }
                    const bShifts = getDynamicShiftOptions(bName, nextProg, branchesList);
                    setEditingStudent(prev => ({
                      ...prev,
                      branch: bName,
                      branch_id: bId,
                      branch_name: bName,
                      branchName: bName,
                      dojo_branch: bName,
                      program: nextProg,
                      course: nextProg,
                      currentBelt: nextBelt,
                      current_belt: nextBelt,
                      shift: bShifts.length > 0 ? bShifts[0] : prev.shift
                    }));
                  }}
                  className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2.5 text-gray-900 font-bold text-xs focus:outline-none focus:border-red-500 cursor-pointer shadow-sm"
                >
                  {branchesList.map(b => (
                    <option key={b.id || b.name} value={b.name}>
                      {b.name} ({b.code || 'DOJO'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 4: Training Shift Batch Field */}
              <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-2xl space-y-2">
                <label className="text-amber-800 font-bold text-xs flex items-center gap-1.5 uppercase tracking-wider">
                  <Clock className="w-4 h-4 text-amber-600" /> Training Shift / Batch ({editingStudent.program || editingStudent.course || 'Course'}) *
                </label>
                <select
                  value={editingStudent.shift || ''}
                  onChange={(e) => setEditingStudent({ ...editingStudent, shift: e.target.value })}
                  className="w-full bg-white border border-amber-300 rounded-xl px-3.5 py-2.5 text-gray-900 font-bold text-xs focus:outline-none focus:border-amber-500 cursor-pointer shadow-sm"
                >
                  {(() => {
                    const bTarget = editingStudent.branch || editingStudent.branch_name || 'Pulikkal Branch (Head Office)';
                    const pTarget = editingStudent.program || editingStudent.course || 'Karate (Shotokan)';
                    const shiftList = getDynamicShiftOptions(bTarget, pTarget, branchesList);
                    if (editingStudent.shift && !shiftList.includes(editingStudent.shift)) {
                      shiftList.unshift(editingStudent.shift);
                    }
                    return shiftList.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ));
                  })()}
                </select>
              </div>

              {/* Row 4.5: Fee Billing Frequency Selector */}
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2.5">
                <label className="text-blue-900 font-bold text-xs flex items-center gap-1.5 uppercase tracking-wider">
                  <Clock className="w-4 h-4 text-blue-600" /> Fee Billing Plan *
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div 
                    onClick={() => setEditingStudent({
                      ...editingStudent,
                      feeFrequency: 'MONTHLY',
                      fee_frequency: 'MONTHLY',
                      feeCycleMonths: 1
                    })}
                    className={`p-2.5 rounded-xl border-2 cursor-pointer transition flex items-center gap-2 ${
                      (editingStudent.fee_frequency || editingStudent.feeFrequency || 'MONTHLY') === 'MONTHLY'
                        ? 'bg-blue-600 text-white border-blue-700 shadow-sm ring-2 ring-blue-300'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                      (editingStudent.fee_frequency || editingStudent.feeFrequency || 'MONTHLY') === 'MONTHLY' ? 'border-white bg-white' : 'border-gray-400'
                    }`}>
                      {(editingStudent.fee_frequency || editingStudent.feeFrequency || 'MONTHLY') === 'MONTHLY' && <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                    </div>
                    <div>
                      <span className="font-bold text-xs block">🥋 Regular Dojo</span>
                      <span className={`text-[10px] block ${ (editingStudent.fee_frequency || editingStudent.feeFrequency || 'MONTHLY') === 'MONTHLY' ? 'text-blue-100' : 'text-gray-500' }`}>Monthly (₹{editingStudent.fee_amount ?? editingStudent.feeAmount ?? 500}/Month)</span>
                    </div>
                  </div>

                  <div 
                    onClick={() => setEditingStudent({
                      ...editingStudent,
                      feeFrequency: 'QUARTERLY',
                      fee_frequency: 'QUARTERLY',
                      feeCycleMonths: 3
                    })}
                    className={`p-2.5 rounded-xl border-2 cursor-pointer transition flex items-center gap-2 ${
                      (editingStudent.fee_frequency || editingStudent.feeFrequency) === 'QUARTERLY'
                        ? 'bg-blue-600 text-white border-blue-700 shadow-sm ring-2 ring-blue-300'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300'
                    }`}
                  >
                    <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                      (editingStudent.fee_frequency || editingStudent.feeFrequency) === 'QUARTERLY' ? 'border-white bg-white' : 'border-gray-400'
                    }`}>
                      {(editingStudent.fee_frequency || editingStudent.feeFrequency) === 'QUARTERLY' && <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                    </div>
                    <div>
                      <span className="font-bold text-xs block">🏫 School Batch</span>
                      <span className={`text-[10px] block ${ (editingStudent.fee_frequency || editingStudent.feeFrequency) === 'QUARTERLY' ? 'text-blue-100' : 'text-gray-500' }`}>Every 3 Mos (₹{editingStudent.fee_amount ?? editingStudent.feeAmount ?? 500} for 3 Mos)</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 5: Monthly Fee & Admission Fee Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-3.5 bg-emerald-50/80 border-2 border-emerald-200/90 rounded-2xl space-y-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-emerald-900 font-black text-xs flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-emerald-600" /> Tuition Fee Rate (₹)
                    </label>
                    <input
                      type="number"
                      value={editingStudent.fee_amount ?? editingStudent.feeAmount ?? 500}
                      onChange={(e) => setEditingStudent({ ...editingStudent, feeAmount: parseInt(e.target.value) || 0, fee_amount: parseInt(e.target.value) || 0 })}
                      className="w-28 bg-white border border-emerald-300 rounded-xl px-3 py-1.5 text-emerald-900 font-black text-sm font-mono focus:outline-none focus:border-blue-500 text-right"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-emerald-200/60">
                    <span className="text-[10px] text-gray-600 font-bold">Presets:</span>
                    {[500, 600, 700, 800, 1000, 1200, 1500, 2000].map(amt => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setEditingStudent({ ...editingStudent, feeAmount: amt, fee_amount: amt })}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold transition cursor-pointer ${
                          (editingStudent.feeAmount ?? editingStudent.fee_amount ?? 500) === amt
                            ? 'bg-blue-600 text-white shadow-md'
                            : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                        }`}
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* One-Time Admission Fee Control */}
                <div className="p-3.5 bg-amber-50/80 border-2 border-amber-200/90 rounded-2xl space-y-2 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-amber-950 font-black text-xs flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-amber-600" /> Admission Fee (₹)
                    </label>
                    <input
                      type="number"
                      value={editingStudent.admissionFee ?? editingStudent.admission_fee ?? 1000}
                      onChange={(e) => {
                        const v = Math.max(0, parseInt(e.target.value, 10) || 0);
                        setEditingStudent({
                          ...editingStudent,
                          admissionFee: v,
                          admission_fee: v,
                          admissionFeePaid: v === 0 ? true : editingStudent.admissionFeePaid,
                          admission_fee_paid: v === 0 ? true : editingStudent.admission_fee_paid
                        });
                      }}
                      className="w-28 bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-amber-950 font-black text-sm font-mono focus:outline-none focus:border-blue-500 text-right"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200/60 text-xs">
                    <span className="text-[10px] text-amber-900 font-bold">Admission Status:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingStudent({
                          ...editingStudent,
                          admissionFeePaid: true,
                          admission_fee_paid: true,
                          admissionFeePaidAmount: editingStudent.admissionFee ?? editingStudent.admission_fee ?? 1000,
                          admission_fee_paid_amount: editingStudent.admissionFee ?? editingStudent.admission_fee ?? 1000
                        })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                          (editingStudent.admissionFeePaid ?? editingStudent.admission_fee_paid ?? true)
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-white text-gray-600 border border-gray-200'
                        }`}
                      >
                        ✓ Paid
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingStudent({
                          ...editingStudent,
                          admissionFeePaid: false,
                          admission_fee_paid: false,
                          admissionFeePaidAmount: 0,
                          admission_fee_paid_amount: 0
                        })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                          !(editingStudent.admissionFeePaid ?? editingStudent.admission_fee_paid ?? true)
                            ? 'bg-rose-600 text-white shadow-sm'
                            : 'bg-white text-gray-600 border border-gray-200'
                        }`}
                      >
                        ⏳ Pending
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 6: Address & Medical Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-2xl space-y-1">
                  <label className="text-gray-700 font-bold text-xs flex items-center gap-1.5 uppercase tracking-wider">
                    <MapPin className="w-3.5 h-3.5 text-red-600" /> Full Address
                  </label>
                  <textarea
                    rows={2}
                    value={editingStudent.address || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, address: e.target.value })}
                    placeholder="Full residential address..."
                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-gray-900 text-xs focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-2xl space-y-1">
                  <label className="text-gray-700 font-bold text-xs flex items-center gap-1.5 uppercase tracking-wider">
                    <Shield className="w-3.5 h-3.5 text-blue-600" /> Medical Notes / Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={editingStudent.medicalNotes || editingStudent.medical_notes || ''}
                    onChange={(e) => setEditingStudent({ ...editingStudent, medicalNotes: e.target.value, medical_notes: e.target.value })}
                    placeholder="Any medical conditions or notes..."
                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-gray-900 text-xs focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCadet}
                  className="px-7 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-black text-xs shadow-md shadow-blue-500/25 flex items-center gap-2 transform hover:-translate-y-0.5 transition cursor-pointer"
                >
                  {isSavingCadet ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-white" />
                      <span>Save Updated Details</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Delete Cadet */}
      {deletingStudent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md glass-card rounded-3xl p-6 border border-red-500/50 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 bg-red-950/80 text-red-500 border border-red-500/50 rounded-full flex items-center justify-center mx-auto shadow-lg">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-black text-white">Remove Cadet Record?</h3>
              <p className="text-xs text-gray-300">
                Are you sure you want to delete <strong className="text-red-400">{deletingStudent.name}</strong> ({deletingStudent.admissionNo || 'BAMA Cadet'}) from the roster? This action cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setDeletingStudent(null)}
                className="px-5 py-2.5 rounded-xl bg-gray-800 text-gray-300 hover:text-white text-xs font-bold"
              >
                Cancel Keep Cadet
              </button>
              <button
                onClick={handleDeleteConfirm}
                className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black shadow-lg shadow-red-900/50 flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" /> Remove Permanently
              </button>
            </div>
          </div>
        </div>
      )}



      {/* MODAL: Official Cadet Digital Profile & ID Card - EXECUTIVE LIGHT WHITE PRO MAX */}
      {activeCardStudent && (
        <div className="print-modal-overlay fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-start sm:justify-center p-2 sm:p-4 overflow-y-auto py-4 sm:py-8">
          {/* Print Style Rule: Guarantees Exactly 1 Clean Page on Mobile & Laptop */}
          <style>{`
            @media print {
              @page {
                size: portrait;
                margin: 10mm !important;
              }
              html, body {
                background: #ffffff !important;
                color: #000000 !important;
                margin: 0 !important;
                padding: 0 !important;
                height: auto !important;
                min-height: 0 !important;
                width: 100% !important;
                overflow: visible !important;
              }
              /* Hide all background layout and UI elements */
              header, aside, nav, .no-print,
              main > div > div:not(.print-modal-overlay),
              form, button:not(.print-modal-overlay button), input {
                display: none !important;
              }
              /* Reset wrapper */
              div, main {
                background: transparent !important;
                padding: 0 !important;
                margin: 0 !important;
                height: auto !important;
                min-height: 0 !important;
                max-height: none !important;
                overflow: visible !important;
                border: none !important;
                box-shadow: none !important;
              }
              .print-modal-overlay {
                position: static !important;
                left: auto !important;
                top: auto !important;
                width: 100% !important;
                height: auto !important;
                min-height: 0 !important;
                background: #ffffff !important;
                padding: 0 !important;
                margin: 0 !important;
                z-index: 999999 !important;
                display: block !important;
              }
              /* ID Card Print: Prominent, centered on single page */
              .bama-print-id-card {
                position: relative !important;
                display: block !important;
                width: 90mm !important;
                max-width: 90mm !important;
                height: auto !important;
                min-height: 0 !important;
                margin: 10mm auto !important;
                padding: 16px 18px !important;
                border: 2px solid #d97706 !important;
                border-radius: 20px !important;
                box-shadow: none !important;
                background-color: #ffffff !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                page-break-after: avoid !important;
                page-break-before: avoid !important;
                overflow: hidden !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                box-sizing: border-box !important;
              }
              .bama-print-id-card * {
                visibility: visible !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }
            }
          `}</style>

          <div 
            ref={idCardRef}
            id="bama-cadet-id-card"
            className="bama-print-id-card w-full max-w-[370px] sm:max-w-[395px] bg-white border-2 border-amber-500 rounded-3xl p-5 sm:p-6 relative shadow-2xl space-y-3.5 text-gray-900 font-sans mx-auto"
          >
            {/* Close Button */}
            <button
              onClick={() => setActiveCardStudent(null)}
              className="no-print absolute top-3.5 right-3.5 text-gray-400 hover:text-gray-900 bg-gray-100 p-1.5 rounded-full border border-gray-200 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Academy Header with Logo */}
            <div className="flex items-center gap-3 border-b-2 border-amber-500/40 pb-3">
              <img
                src={BAMA_LOGO_BASE64}
                alt="B.A.M.A. Logo"
                className="w-13 h-13 rounded-2xl object-cover border-2 border-amber-500 shadow-md flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-black text-sm sm:text-base text-gray-950 tracking-wider uppercase leading-snug">
                  BRAVE ACADEMY OF MARTIAL ARTS
                </h3>
                <p className="text-[10px] text-amber-800 font-black uppercase tracking-widest mt-1 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" /> OFFICIAL CADET ID CARD
                </p>
              </div>
            </div>

            {/* Profile Avatar & Primary Credentials */}
            <div style={{ textAlign: 'center', width: '100%', margin: '4px 0 2px 0' }}>
              <div 
                style={{ 
                  display: 'inline-block',
                  width: '106px', 
                  height: '106px', 
                  borderRadius: '24px', 
                  overflow: 'hidden', 
                  border: '3px solid #d97706',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.12)',
                  background: 'linear-gradient(135deg, #f59e0b, #dc2626)',
                  verticalAlign: 'middle'
                }}
              >
                {activeCardStudent.photo ? (
                  <img 
                    src={activeCardStudent.photo} 
                    alt={activeCardStudent.name} 
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontWeight: 900, fontSize: '32px' }}>
                    {activeCardStudent.name ? activeCardStudent.name.charAt(0).toUpperCase() : 'C'}
                  </div>
                )}
              </div>

              <div style={{ marginTop: '10px' }} className="space-y-1.5">
                <h4 className="text-xl sm:text-2xl font-black text-gray-950 uppercase tracking-wide leading-tight">
                  {activeCardStudent.name}
                </h4>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="px-3 py-1 bg-red-50 text-red-700 font-mono font-black text-xs rounded-xl border border-red-200 shadow-2xs">
                    ID: {activeCardStudent.admissionNo || activeCardStudent.admission_no}
                  </span>
                  <span className="px-3 py-1 bg-gradient-to-r from-amber-500 to-amber-600 text-gray-950 font-black text-xs rounded-full uppercase shadow-2xs">
                    🥋 {activeCardStudent.currentBelt || activeCardStudent.current_belt || 'White Belt'}
                  </span>
                </div>
              </div>
            </div>

            {/* Essential Personal Data Card */}
            <div className="bg-slate-50/95 rounded-2xl border border-slate-200/90 overflow-hidden text-xs shadow-2xs divide-y divide-slate-200">
              <div className="flex justify-between items-center px-3.5 py-2">
                <span className="text-gray-600 font-bold flex items-center gap-1.5 text-xs">
                  <MapPin className="w-3.5 h-3.5 text-red-600 flex-shrink-0" /> Branch Dojo:
                </span>
                <span className="text-gray-950 font-black text-xs text-right max-w-[190px] truncate">
                  {activeCardStudent.branch_name || activeCardStudent.branch_detail?.name || (typeof activeCardStudent.branch === 'object' ? activeCardStudent.branch?.name : (String(activeCardStudent.branch || '').length > 20 ? 'Pulikkal Branch' : activeCardStudent.branch)) || 'Pulikkal Branch'}
                </span>
              </div>

              <div className="flex justify-between items-center px-3.5 py-2">
                <span className="text-gray-600 font-bold flex items-center gap-1.5 text-xs">
                  <Users className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" /> Parent / Guardian:
                </span>
                <span className="text-gray-950 font-black text-xs text-right truncate max-w-[190px]">
                  {activeCardStudent.guardianName || activeCardStudent.guardian_name || 'N/A'}
                  {(activeCardStudent.occupation || activeCardStudent.guardian_occupation) && (
                    <span className="text-[10px] text-amber-800 font-medium ml-1">
                      ({activeCardStudent.occupation || activeCardStudent.guardian_occupation})
                    </span>
                  )}
                </span>
              </div>

              <div className="flex justify-between items-center px-3.5 py-2">
                <span className="text-gray-600 font-bold flex items-center gap-1.5 text-xs">
                  <Phone className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" /> Contact Phone:
                </span>
                <span className="text-emerald-800 font-mono font-black text-xs text-right">
                  {activeCardStudent.phone || 'N/A'}
                </span>
              </div>

              <div className="flex justify-between items-center px-3.5 py-2">
                <span className="text-gray-600 font-bold flex items-center gap-1.5 text-xs">
                  <UserCheck className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" /> Age & Gender:
                </span>
                <span className="text-gray-950 font-black text-xs text-right">
                  {activeCardStudent.age || 10} Yrs &bull; {activeCardStudent.gender || 'Male'}
                </span>
              </div>

              {(activeCardStudent.bloodGroup || activeCardStudent.blood_group) && (
                <div className="flex justify-between items-center px-3.5 py-2">
                  <span className="text-gray-600 font-bold flex items-center gap-1.5 text-xs">
                    <Heart className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" /> Blood Group:
                  </span>
                  <span className="inline-block text-rose-700 font-black text-xs bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-right">
                    🩸 {activeCardStudent.bloodGroup || activeCardStudent.blood_group}
                  </span>
                </div>
              )}
            </div>

            {/* Card Footer Bar */}
            <div className="text-center pt-2 border-t border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              Brave Academy of Martial Arts &bull; Kerala State
            </div>

            {/* Action Buttons: WhatsApp, Download PDF, Print */}
            <div className="no-print flex flex-col sm:flex-row items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => openWhatsApp({ 
                  phone: activeCardStudent.phone, 
                  message: `OSS Cadet ${activeCardStudent.name} (Admission No: ${activeCardStudent.admissionNo || activeCardStudent.admission_no}) - Welcome to B.A.M.A Karate Academy!` 
                })}
                className="w-full py-2.5 px-3 bg-gradient-to-r from-emerald-600 via-emerald-600 to-green-700 hover:from-emerald-500 hover:to-green-600 text-white rounded-xl font-black text-xs text-center flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 transition transform hover:-translate-y-0.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
              </button>

              <button
                type="button"
                onClick={handleDownloadIdCard}
                disabled={isDownloadingCard}
                className="w-full py-2.5 px-3 bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-500 hover:to-indigo-600 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition transform hover:-translate-y-0.5 cursor-pointer disabled:opacity-50"
              >
                {isDownloadingCard ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="w-full py-2.5 px-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-gray-950 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition transform hover:-translate-y-0.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Academy Fee & Tariff Configuration Modal */}
      {showGlobalFeeModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[150] flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-gray-200 overflow-hidden max-h-[92vh] flex flex-col animate-in fade-in zoom-in duration-200">
            <div className="bg-gradient-to-r from-gray-900 via-gray-900 to-red-950 p-4 text-white flex items-center justify-between flex-shrink-0">
              <div>
                <span className="text-[9px] font-black tracking-widest text-red-400 uppercase">Academy Administration</span>
                <h2 className="text-sm sm:text-base font-black flex items-center gap-1.5 mt-0.5">
                  <Settings className="w-4 h-4 text-red-500" /> Branch & Academy Fee Settings
                </h2>
              </div>
              <button
                onClick={() => setShowGlobalFeeModal(false)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
              <p className="text-[11px] text-gray-500 font-medium">
                Configure separate admission and training fees for each branch, or set academy-wide defaults.
              </p>

              {/* Branch Selector: Choose which branch to configure */}
              <div className="p-3 bg-red-50/80 border border-red-200 rounded-xl space-y-1.5 shadow-xs">
                <label className="text-red-950 font-black text-xs flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-red-600" /> Select Branch Dojo to Configure *
                  </span>
                  {selectedFeeBranch !== 'ALL' && (
                    <span className="text-[10px] bg-red-600 text-white font-black px-2 py-0.5 rounded-full uppercase">
                      Branch Specific
                    </span>
                  )}
                </label>
                <select
                  value={selectedFeeBranch}
                  onChange={(e) => handleFeeBranchChange(e.target.value)}
                  className="w-full bg-white border-2 border-red-300 rounded-lg px-3 py-2 text-gray-900 font-bold text-xs focus:outline-none focus:border-red-600 cursor-pointer shadow-sm"
                >
                  <option value="ALL">🌐 All Branches (Academy Default Fallback)</option>
                  {branchesList.map(b => (
                    <option key={b.id || b.name} value={b.id || b.name}>
                      🏬 {b.name}
                    </option>
                  ))}
                </select>
                {(() => {
                  const bNameStr = selectedFeeBranch === 'ALL' ? '' : (branchesList.find(b => b.id === selectedFeeBranch || b.name === selectedFeeBranch)?.name || selectedFeeBranch);
                  const isSchool = bNameStr && (bNameStr.toLowerCase().includes('school') || bNameStr.toLowerCase().includes('amlp') || bNameStr.toLowerCase().includes('gmlp') || bNameStr.toLowerCase().includes('ansar') || bNameStr.toLowerCase().includes('btamup'));
                  
                  if (selectedFeeBranch === 'ALL') {
                    return (
                      <div className="p-2 bg-gray-100 rounded-lg text-[10px] text-gray-700 font-semibold flex items-center gap-1.5 mt-1">
                        <span>🌐</span>
                        <span><strong>Academy Fallback Rates:</strong> Default rates used for branches without custom rates.</span>
                      </div>
                    );
                  }
                  if (isSchool) {
                    return (
                      <div className="p-2 bg-blue-50 text-blue-900 border border-blue-200 rounded-lg text-[10px] font-bold flex items-center gap-1.5 mt-1">
                        <span>🏫</span>
                        <span><strong>School Batch Dojo ({bNameStr}):</strong> Billed once every 3 months. Set the <strong>School Batch Term Fee (₹ / 3 Months)</strong> below.</span>
                      </div>
                    );
                  }
                  return (
                    <div className="p-2 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg text-[10px] font-bold flex items-center gap-1.5 mt-1">
                      <span>🥋</span>
                      <span><strong>Regular Dojo ({bNameStr}):</strong> Billed monthly. Set the <strong>Regular Dojo Monthly Fee (₹ / Month)</strong> below.</span>
                    </div>
                  );
                })()}
              </div>

              {/* One-Time Admission Fee */}
              <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2 shadow-xs">
                <label className="text-amber-950 font-black text-xs flex items-center justify-between">
                  <span className="flex items-center gap-1"><Award className="w-3.5 h-3.5 text-amber-600" /> One-Time Admission Fee (₹)</span>
                  <span className="text-amber-800 font-mono text-sm font-black">₹{branchFeeData.admissionFee}</span>
                </label>
                <input
                  type="number"
                  value={branchFeeData.admissionFee}
                  onChange={(e) => setBranchFeeData({ ...branchFeeData, admissionFee: parseInt(e.target.value) || 0 })}
                  className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-gray-900 font-black text-xs font-mono focus:outline-none focus:border-amber-500"
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {[0, 500, 1000, 1500, 2000, 2500, 3000].map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setBranchFeeData({ ...branchFeeData, admissionFee: amt })}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold transition cursor-pointer ${
                        branchFeeData.admissionFee === amt
                          ? 'bg-amber-600 text-white shadow'
                          : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                      }`}
                    >
                      {amt === 0 ? '🎁 Free' : `₹${amt}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Branch Billing Mode Toggle: Strict 1 Month vs 3 Months Selection */}
              {(() => {
                const bNameStr = selectedFeeBranch === 'ALL' ? '' : (branchesList.find(b => b.id === selectedFeeBranch || b.name === selectedFeeBranch)?.name || selectedFeeBranch);
                const isSchool = bNameStr && (bNameStr.toLowerCase().includes('school') || bNameStr.toLowerCase().includes('amlp') || bNameStr.toLowerCase().includes('gmlp') || bNameStr.toLowerCase().includes('ansar') || bNameStr.toLowerCase().includes('btamup'));
                const currentMode = (branchFeeData.billingMode === 'MONTHLY_ONLY' || branchFeeData.billingMode === 'TERM_ONLY') 
                  ? branchFeeData.billingMode 
                  : (isSchool ? 'TERM_ONLY' : 'MONTHLY_ONLY');

                return (
                  <div className="p-3.5 bg-gradient-to-r from-red-50/50 via-amber-50/30 to-blue-50/50 border-2 border-red-200 rounded-2xl space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <label className="text-red-950 font-black text-xs flex items-center gap-1.5 uppercase tracking-wider">
                        <Clock className="w-4 h-4 text-red-600" /> Active Fee Plan for {selectedFeeBranch === 'ALL' ? 'Academy Branches' : bNameStr} *
                      </label>
                      <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full shadow-xs ${
                        currentMode === 'MONTHLY_ONLY' 
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                          : 'bg-blue-100 text-blue-800 border border-blue-300'
                      }`}>
                        {currentMode === 'MONTHLY_ONLY' ? '🥋 1 Month (Monthly)' : '🏫 3 Months (School Term)'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-600 font-medium">
                      Select fee collection schedule for this branch. Cadets will be billed and receipts issued accordingly.
                    </p>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setBranchFeeData({ ...branchFeeData, billingMode: 'MONTHLY_ONLY' })}
                        className={`p-3 rounded-2xl border-2 font-black text-xs transition cursor-pointer flex flex-col items-center justify-center gap-1 text-center shadow-xs ${
                          currentMode === 'MONTHLY_ONLY'
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-300'
                            : 'bg-white text-gray-700 border-gray-200 hover:bg-emerald-50 hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-base">🥋</span>
                          <span className="text-xs font-black">1 Month (Monthly)</span>
                        </div>
                        <span className={`text-[10px] font-bold ${currentMode === 'MONTHLY_ONLY' ? 'text-emerald-100' : 'text-gray-400'}`}>
                          Regular Dojo (Pulikkal, Chungam, Feroke, etc.)
                        </span>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded-full mt-0.5 ${currentMode === 'MONTHLY_ONLY' ? 'bg-emerald-700 text-emerald-100' : 'bg-gray-100 text-gray-500'}`}>
                          {currentMode === 'MONTHLY_ONLY' ? '✓ ACTIVE PLAN' : '3-Month Term OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBranchFeeData({ ...branchFeeData, billingMode: 'TERM_ONLY' })}
                        className={`p-3 rounded-2xl border-2 font-black text-xs transition cursor-pointer flex flex-col items-center justify-center gap-1 text-center shadow-xs ${
                          currentMode === 'TERM_ONLY'
                            ? 'bg-blue-600 text-white border-blue-700 shadow-md ring-2 ring-blue-300'
                            : 'bg-white text-gray-700 border-gray-200 hover:bg-blue-50 hover:border-blue-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-base">🏫</span>
                          <span className="text-xs font-black">3 Months (School Term)</span>
                        </div>
                        <span className={`text-[10px] font-bold ${currentMode === 'TERM_ONLY' ? 'text-blue-100' : 'text-gray-400'}`}>
                          School Batches (AMLP, GMUP, Ansar, etc.)
                        </span>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded-full mt-0.5 ${currentMode === 'TERM_ONLY' ? 'bg-blue-700 text-blue-100' : 'bg-gray-100 text-gray-500'}`}>
                          {currentMode === 'TERM_ONLY' ? '✓ ACTIVE PLAN' : 'Monthly Fee OFF'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Monthly Cadet Fee (Regular Dojo) - Only shown when Monthly is active or configuring All Branches */}
              {(() => {
                const bNameStr = selectedFeeBranch === 'ALL' ? '' : (branchesList.find(b => b.id === selectedFeeBranch || b.name === selectedFeeBranch)?.name || selectedFeeBranch);
                const isSchool = bNameStr && (bNameStr.toLowerCase().includes('school') || bNameStr.toLowerCase().includes('amlp') || bNameStr.toLowerCase().includes('gmlp') || bNameStr.toLowerCase().includes('ansar') || bNameStr.toLowerCase().includes('btamup'));
                const currentMode = (branchFeeData.billingMode === 'MONTHLY_ONLY' || branchFeeData.billingMode === 'TERM_ONLY') 
                  ? branchFeeData.billingMode 
                  : (isSchool ? 'TERM_ONLY' : 'MONTHLY_ONLY');

                if (selectedFeeBranch !== 'ALL' && currentMode === 'TERM_ONLY') {
                  return (
                    <div className="p-3 bg-gray-50 border border-dashed border-gray-300 rounded-xl flex items-center justify-between text-xs text-gray-500">
                      <span className="flex items-center gap-1.5 font-bold">
                        <CreditCard className="w-4 h-4 text-gray-400" />
                        <span>Regular Dojo Monthly Fee:</span>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-gray-200 text-gray-700 font-black text-[10px] uppercase">
                        🔴 TURNED OFF (3-Month School Term Active)
                      </span>
                    </div>
                  );
                }

                return (
                  <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2 shadow-xs">
                    <label className="text-emerald-950 font-black text-xs flex items-center justify-between">
                      <span className="flex items-center gap-1"><CreditCard className="w-3.5 h-3.5 text-emerald-600" /> Regular Dojo Monthly Fee (₹ / Month)</span>
                      <span className="text-emerald-800 font-mono text-sm font-black">₹{branchFeeData.monthlyFee || 500} / Month</span>
                    </label>
                    <input
                      type="number"
                      value={branchFeeData.monthlyFee || 500}
                      onChange={(e) => setBranchFeeData({ ...branchFeeData, monthlyFee: parseInt(e.target.value) || 0 })}
                      className="w-full bg-white border border-emerald-300 rounded-lg px-3 py-1.5 text-gray-900 font-black text-xs font-mono focus:outline-none focus:border-emerald-500"
                    />
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {[500, 600, 700, 800, 1000, 1200, 1500].map(amt => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setBranchFeeData({ ...branchFeeData, monthlyFee: amt })}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold transition cursor-pointer ${
                            (branchFeeData.monthlyFee || 500) === amt
                              ? 'bg-emerald-600 text-white shadow'
                              : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                          }`}
                        >
                          ₹{amt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* School Batch 3-Month Term Fee - Only shown when Term is active or configuring All Branches */}
              {(() => {
                const bNameStr = selectedFeeBranch === 'ALL' ? '' : (branchesList.find(b => b.id === selectedFeeBranch || b.name === selectedFeeBranch)?.name || selectedFeeBranch);
                const isSchool = bNameStr && (bNameStr.toLowerCase().includes('school') || bNameStr.toLowerCase().includes('amlp') || bNameStr.toLowerCase().includes('gmlp') || bNameStr.toLowerCase().includes('ansar') || bNameStr.toLowerCase().includes('btamup'));
                const currentMode = (branchFeeData.billingMode === 'MONTHLY_ONLY' || branchFeeData.billingMode === 'TERM_ONLY') 
                  ? branchFeeData.billingMode 
                  : (isSchool ? 'TERM_ONLY' : 'MONTHLY_ONLY');

                if (selectedFeeBranch !== 'ALL' && currentMode === 'MONTHLY_ONLY') {
                  return (
                    <div className="p-3 bg-gray-50 border border-dashed border-gray-300 rounded-xl flex items-center justify-between text-xs text-gray-500">
                      <span className="flex items-center gap-1.5 font-bold">
                        <Clock className="w-4 h-4 text-gray-400" />
                        <span>School Batch Term Fee (3 Months):</span>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-gray-200 text-gray-700 font-black text-[10px] uppercase">
                        🔴 TURNED OFF (1-Month Monthly Plan Active)
                      </span>
                    </div>
                  );
                }

                return (
                  <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl space-y-2 shadow-xs">
                    <label className="text-blue-950 font-black text-xs flex items-center justify-between">
                      <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-blue-600" /> School Batch Term Fee (₹ / 3 Months)</span>
                      <span className="text-blue-800 font-mono text-sm font-black">₹{branchFeeData.schoolBatchFee || 500} / 3 Mos</span>
                    </label>
                    <input
                      type="number"
                      value={branchFeeData.schoolBatchFee || 500}
                      onChange={(e) => setBranchFeeData({ ...branchFeeData, schoolBatchFee: parseInt(e.target.value) || 0 })}
                      className="w-full bg-white border border-blue-300 rounded-lg px-3 py-1.5 text-gray-900 font-black text-xs font-mono focus:outline-none focus:border-blue-500"
                    />
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {[500, 600, 750, 900, 1200, 1500].map(amt => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setBranchFeeData({ ...branchFeeData, schoolBatchFee: amt })}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold transition cursor-pointer ${
                            (branchFeeData.schoolBatchFee || 500) === amt
                              ? 'bg-blue-600 text-white shadow'
                              : 'bg-white text-gray-700 hover:text-gray-900 border border-gray-200'
                          }`}
                        >
                          ₹{amt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Effective Timing & Cadets Scope Configuration */}
              {(() => {
                const today = new Date();
                const currentDay = today.getDate();
                const monthNames = [
                  'January', 'February', 'March', 'April', 'May', 'June',
                  'July', 'August', 'September', 'October', 'November', 'December'
                ];
                const currentMonthName = monthNames[today.getMonth()];
                const currentYear = today.getFullYear();
                const nextMonthDate = new Date(today.getFullYear(), today.getMonth() + 1, 1);
                const nextMonthName = monthNames[nextMonthDate.getMonth()];
                const nextMonthYear = nextMonthDate.getFullYear();

                return (
                  <div className="p-3.5 bg-gradient-to-br from-gray-50 to-slate-50 border border-gray-200 rounded-2xl space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <label className="text-gray-900 font-black text-xs flex items-center gap-1.5 uppercase tracking-wider">
                        <Calendar className="w-4 h-4 text-amber-600" />
                        <span>ഫീസ് പ്രാബല്യത്തിൽ വരുന്ന സമയം (Effective Timing)</span>
                      </label>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        currentDay <= 10 ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-blue-100 text-blue-800 border border-blue-300'
                      }`}>
                        {currentDay <= 10 ? 'മാസത്തിന്റെ തുടക്കം' : 'മാസാവസാനം'} ({currentDay} {currentMonthName})
                      </span>
                    </div>

                    {/* Two clear radio cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Option 1: Month Beginning / This Month */}
                      <div
                        onClick={() => setFeeEffectiveTiming('CURRENT_MONTH')}
                        className={`p-3 rounded-xl border-2 transition cursor-pointer flex flex-col justify-between ${
                          feeEffectiveTiming === 'CURRENT_MONTH'
                            ? 'bg-emerald-50/80 border-emerald-500 shadow-xs'
                            : 'bg-white border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-black text-xs text-emerald-950 flex items-center gap-1.5">
                            <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${feeEffectiveTiming === 'CURRENT_MONTH' ? 'border-emerald-600 bg-emerald-600' : 'border-gray-400'}`}>
                              {feeEffectiveTiming === 'CURRENT_MONTH' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </span>
                            ഈ മാസം മുതൽ തന്നെ
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-emerald-200/80 text-emerald-900 rounded">
                            {currentMonthName} {currentYear}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-gray-600 font-medium mt-1.5 leading-snug">
                          <strong>മാസത്തിന്റെ തുടക്കത്തിൽ:</strong> നിലവിലുള്ള കുട്ടികളുടെ ഈ മാസത്തെ ഫീസിൽ തന്നെ പുതിയ നിരക്ക് അപ്ഡേറ്റാകും.
                        </p>
                      </div>

                      {/* Option 2: Month End / Next Month */}
                      <div
                        onClick={() => setFeeEffectiveTiming('NEXT_MONTH')}
                        className={`p-3 rounded-xl border-2 transition cursor-pointer flex flex-col justify-between ${
                          feeEffectiveTiming === 'NEXT_MONTH'
                            ? 'bg-blue-50/80 border-blue-500 shadow-xs'
                            : 'bg-white border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-black text-xs text-blue-950 flex items-center gap-1.5">
                            <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${feeEffectiveTiming === 'NEXT_MONTH' ? 'border-blue-600 bg-blue-600' : 'border-gray-400'}`}>
                              {feeEffectiveTiming === 'NEXT_MONTH' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </span>
                            അടുത്ത മാസം മുതൽ മാത്രം
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-blue-200/80 text-blue-900 rounded">
                            {nextMonthName} {nextMonthYear}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-gray-600 font-medium mt-1.5 leading-snug">
                          <strong>മാസാവസാനം:</strong> നിലവിലെ കുട്ടികളുടെ ഈ മാസത്തെ ഫീസ് മാറില്ല. ഈ മാസം കഴിഞ്ഞ് അടുത്ത മാസം മുതൽ പുതിയ ഫീസ് വരും.
                        </p>
                      </div>
                    </div>

                    {/* Clear rule summary for New Admissions */}
                    <div className="p-2.5 bg-amber-50/80 border border-amber-200/90 rounded-xl space-y-1 text-[11px]">
                      <div className="flex items-center gap-1.5 font-black text-amber-950">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                        <span>പുതിയ കുട്ടികൾക്ക് (New Admissions):</span>
                      </div>
                      <p className="text-amber-900 font-medium leading-tight pl-5">
                        ഇപ്പോൾ നൽകുന്ന ഏറ്റവും പുതിയ ഫീസ് (Admission: ₹{branchFeeData.admissionFee || 1000}, Monthly: ₹{branchFeeData.monthlyFee || 500}) പുതിയതായി ചേരുന്ന എല്ലാ കുട്ടികൾക്കും <strong>ഉടൻ തന്നെ ബാധകമായിരിക്കും</strong>.
                      </p>
                    </div>

                    {/* Monthly Fee Due Day Setting (Month-End Cutoff) */}
                    <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <label className="font-black text-indigo-950 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                          <span>പ്രതിമാസ ഫീസ് ഡ്യൂ തീയതി (Monthly Fee Due Day)</span>
                        </label>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white font-black text-[10px] font-mono">
                          {formatOrdinalDay(globalFeeSettings.feeDueDay ?? DEFAULT_FEE_DUE_DAY)} of Month
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[25, 28, 29, 30, 1, 5, 10].map(dayVal => {
                          const activeDue = parseInt(globalFeeSettings.feeDueDay) || DEFAULT_FEE_DUE_DAY;
                          return (
                            <button
                              key={dayVal}
                              type="button"
                              onClick={() => setGlobalFeeSettings({ ...globalFeeSettings, feeDueDay: dayVal })}
                              className={`px-2.5 py-1 rounded-lg font-mono font-black text-[11px] transition cursor-pointer ${
                                activeDue === dayVal
                                  ? 'bg-indigo-600 text-white shadow-sm'
                                  : 'bg-white text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
                              }`}
                            >
                              {dayVal}{dayVal === 28 ? ' (Default)' : ''}
                            </button>
                          );
                        })}
                        <input
                          type="number"
                          min="1"
                          max="31"
                          value={globalFeeSettings.feeDueDay ?? DEFAULT_FEE_DUE_DAY}
                          onChange={(e) => {
                            const v = Math.min(31, Math.max(1, parseInt(e.target.value, 10) || DEFAULT_FEE_DUE_DAY));
                            setGlobalFeeSettings({ ...globalFeeSettings, feeDueDay: v });
                          }}
                          className="w-16 bg-white border border-indigo-300 rounded-lg px-2 py-1 text-center font-mono font-black text-xs text-indigo-950"
                        />
                      </div>
                      <p className="text-[10.5px] text-indigo-900/90 leading-snug">
                        മാസത്തിലെ <strong>{globalFeeSettings.feeDueDay ?? DEFAULT_FEE_DUE_DAY}-ാം തീയതി</strong> മുതൽ മാത്രമേ ആ മാസത്തെ ഫീസ് Parent/Student Portal-ൽ Due / Pending ആയി കാണിക്കുകയുള്ളൂ (അതുവരെ 'Due {globalFeeSettings.feeDueDay ?? DEFAULT_FEE_DUE_DAY}th' എന്നായിരിക്കും).
                      </p>
                    </div>

                    {/* Checkbox for applying to existing roster cadets */}
                    <div className="flex items-center gap-2 pt-1 border-t border-gray-200">
                      <input
                        type="checkbox"
                        id="updateExistingCadetsCheckbox"
                        checked={globalFeeSettings.updateExistingStudents ?? true}
                        onChange={(e) => setGlobalFeeSettings({ ...globalFeeSettings, updateExistingStudents: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                      />
                      <label htmlFor="updateExistingCadetsCheckbox" className="text-[11px] text-gray-800 font-bold cursor-pointer select-none">
                        നിലവിലുള്ള രജിസ്റ്റർ ചെയ്ത കുട്ടികൾക്കും ബാധകമാക്കുക ({feeEffectiveTiming === 'CURRENT_MONTH' ? `${currentMonthName} മുതൽ` : `${nextMonthName} മുതൽ`})
                      </label>
                    </div>
                  </div>
                );
              })()}

              {/* Direct Online Admission Link for this Branch */}
              {(() => {
                const activeBName = selectedFeeBranch === 'ALL'
                  ? 'Pulikkal Branch (Head Office)'
                  : (branchesList.find(b => b.id === selectedFeeBranch || b.name === selectedFeeBranch)?.name || selectedFeeBranch);
                const isKick = activeBName.toLowerCase().includes('kick');
                const directLink = `${window.location.origin}/register?branch=${encodeURIComponent(activeBName)}&program=${encodeURIComponent(isKick ? 'Kick Boxing' : 'Karate (Shotokan)')}`;
                const currentAdmFee = branchFeeData.admissionFee || 1000;
                const currentMonFee = branchFeeData.monthlyFee || 500;

                return (
                  <div className="p-3 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-300 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-black text-amber-900">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-600" />
                        <span>Direct Admission Link ({activeBName})</span>
                      </span>
                      <span className="text-[10px] px-2 py-0.5 bg-amber-200/80 text-amber-950 font-bold rounded-md">
                        ₹${currentAdmFee} Adm + ₹${currentMonFee}/mo
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={directLink}
                        className="flex-1 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-gray-700 select-all"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (navigator.clipboard) {
                            navigator.clipboard.writeText(directLink);
                          }
                          alert(`Direct Link Copied for ${activeBName}:\n\n${directLink}`);
                        }}
                        className="px-3 py-1.5 bg-white hover:bg-gray-50 border border-gray-300 text-gray-800 font-bold rounded-lg text-xs transition cursor-pointer flex items-center gap-1 flex-shrink-0 shadow-xs"
                      >
                        <Copy className="w-3.5 h-3.5 text-gray-600" />
                        <span>Copy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const waMsg = `🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A.)*\n*ONLINE ADMISSION - ${activeBName.toUpperCase()}*\n\n📌 Admission Fee: ₹${currentAdmFee}\n📌 Monthly Training Fee: ₹${currentMonFee} / Month\n\n👉 താഴെ കാണുന്ന ഒഫീഷ്യൽ ലിങ്ക് വഴി അഡ്മിഷൻ ഫോം പൂരിപ്പിക്കാവുന്നതാണ്:\n${directLink}`;
                          openWhatsApp({ phone: '', message: waMsg });
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition cursor-pointer flex items-center gap-1 flex-shrink-0 shadow-xs"
                      >
                        <Send className="w-3.5 h-3.5 text-white" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                    <p className="text-[10px] text-gray-500 italic">
                      രക്ഷിതാക്കൾക്ക് ഈ ലിങ്ക് അയച്ചു നൽകിയാൽ ${activeBName} ഫീസുകൾ (₹${currentAdmFee} + ₹${currentMonFee}) ഫോമിൽ ഓട്ടോമാറ്റിക്കായി സെറ്റാകും.
                    </p>
                  </div>
                );
              })()}
            </div>

            <div className="p-3.5 sm:px-5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2 flex-shrink-0">
              <button
                type="button"
                disabled={isSavingFeeSettings}
                onClick={() => setShowGlobalFeeModal(false)}
                className="px-3.5 py-2 bg-gray-200 hover:bg-gray-300 disabled:opacity-50 text-gray-700 rounded-xl font-bold text-xs transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingFeeSettings}
                onClick={handleSaveGlobalFeeSettings}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white rounded-xl font-black text-xs transition shadow-md cursor-pointer flex items-center gap-2"
              >
                {isSavingFeeSettings ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white flex-shrink-0" />
                    <span>സേവ് ചെയ്യുന്നു (Saving to Cloud)...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    <span>Save {selectedFeeBranch !== 'ALL' ? 'Branch' : 'Academy'} Fee Settings</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 6: WEB ADMISSION INQUIRIES & LEADS REGISTER */}
      {showInquiriesModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button onClick={() => setShowInquiriesModal(false)} className="absolute top-5 right-5 text-gray-400 hover:text-gray-900 cursor-pointer">
              <X className="w-5 h-5" />
            </button>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-red-600 text-white font-black flex items-center justify-center text-lg shadow-md">
                  <Sparkles className="w-5 h-5 text-yellow-200" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900 leading-tight">Web Admission Inquiries & Leads Register</h3>
                  <p className="text-xs text-gray-500 font-medium">Real-time incoming prospective student inquiries submitted via public website.</p>
                </div>
              </div>

              <span className="px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-xs font-black font-mono">
                {inquiriesList.filter(i => i.status === 'PENDING').length} Pending Leads
              </span>
            </div>

            {/* Inquiries Roster Grid / Cards */}
            <div className="space-y-3">
              {inquiriesList.length === 0 ? (
                <div className="p-10 text-center text-gray-400 font-bold italic">
                  No public admission inquiries submitted yet.
                </div>
              ) : (
                inquiriesList.map((inquiry) => {
                  const isOnline = inquiry.type === 'ONLINE_ADMISSION' || !!inquiry.gender || !!inquiry.dob || !!inquiry.shift;
                  const bFees = getBranchFeeSettings(inquiry.branch, branchesList);
                  const isSchool = (inquiry.branch || '').toLowerCase().includes('school');
                  const dispMonthly = isSchool ? (bFees.schoolBatchFee || 500) : (bFees.monthlyFee || 500);

                  return (
                    <div
                      key={inquiry.id}
                      className="p-4 bg-gray-50/90 hover:bg-amber-50/40 rounded-2xl border border-gray-200/90 shadow-2xs space-y-3 transition"
                    >
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-gray-200/60 pb-2">
                        <div className="flex items-center gap-2.5">
                          {inquiry.photo ? (
                            <img src={inquiry.photo} alt={inquiry.name} className="w-9 h-9 rounded-xl object-cover border border-amber-500/40 shadow-xs" />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-red-600 text-white font-black flex items-center justify-center text-xs shadow-xs">
                              {inquiry.name ? inquiry.name.charAt(0).toUpperCase() : 'C'}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-black text-sm text-gray-900">{inquiry.name}</span>
                              <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                                inquiry.status === 'PENDING' ? 'bg-amber-100 text-amber-800' :
                                inquiry.status === 'ADMITTED' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                              }`}>
                                {inquiry.status === 'PENDING' ? 'Pending Approval' : inquiry.status}
                              </span>
                            </div>
                            {isOnline && (
                              <span className="text-[10px] text-amber-700 font-bold flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-amber-500" /> Online Admission Application
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] text-gray-400 font-mono font-bold">{inquiry.date} {inquiry.time || ''}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div>
                          <span className="text-[10px] text-gray-400 font-bold uppercase block">Phone / Mobile (User ID):</span>
                          <strong className="text-gray-900 font-mono font-bold">{inquiry.phone}</strong>
                          {inquiry.guardian_name && (
                            <span className="text-[10px] text-gray-500 block">Parent: {inquiry.guardian_name} ({inquiry.relationship || 'Guardian'})</span>
                          )}
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 font-bold uppercase block">Selected Dojo Branch:</span>
                          <strong className="text-amber-800 font-bold">{inquiry.branch}</strong>
                          {inquiry.shift && (
                            <span className="text-[10px] text-gray-600 block truncate font-medium">Batch: {inquiry.shift}</span>
                          )}
                        </div>
                        <div>
                          <span className="text-[10px] text-gray-400 font-bold uppercase block">Program & Cadet Info:</span>
                          <strong className="text-red-700 font-bold">{inquiry.program || 'Karate (Shotokan)'}</strong>
                          {inquiry.dob && (
                            <span className="text-[10px] text-gray-500 block">DOB: {inquiry.dob} ({inquiry.age || 10} yrs) • {inquiry.gender || 'Male'} • {inquiry.blood_group || 'O+'}</span>
                          )}
                        </div>
                      </div>

                      {/* Fee Structure Summary for this Branch */}
                      <div className="p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] font-bold text-amber-900">
                          Official Branch Fees: Admission: <strong>₹{bFees.admissionFee || 1000}</strong> • Monthly: <strong>₹{dispMonthly}</strong>
                        </span>
                        <span className="text-[10px] text-amber-700 font-medium italic">
                          ℹ️ Fee to be confirmed by Sensei below
                        </span>
                      </div>

                      {inquiry.message && (
                        <div className="bg-white p-2 rounded-xl border border-gray-200/70 text-xs text-gray-600 italic">
                          💬 "{inquiry.message}"
                        </div>
                      )}

                      {/* Action Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          {inquiry.status === 'PENDING' ? (
                            <button
                              type="button"
                              onClick={() => {
                                handleStartApproval(inquiry);
                              }}
                              className="px-3.5 py-1.5 bg-gradient-to-r from-red-600 via-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md transition transform hover:-translate-y-0.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-yellow-200" />
                              <span>🥋 Review & Approve Cadet Admission</span>
                            </button>
                          ) : (
                            <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Admitted ({inquiry.admittedCadetNo || 'Active'})
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => openWhatsApp({ 
                              phone: inquiry.phone, 
                              message: 'Hello ' + (inquiry.guardian_name || inquiry.name) + ', greeting from Sensei Shafi, B.A.M.A Karate Academy. Regarding your online cadet admission application for ' + inquiry.name + ' at ' + inquiry.branch + '...' 
                            })}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" /> WhatsApp Parent
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const updated = inquiriesList.filter(i => i.id !== inquiry.id);
                            setInquiriesList(updated);
                            localStorage.setItem('bama_admission_inquiries', JSON.stringify(updated));
                            saveAdmissionInquiriesListBackend(updated).catch(() => {});
                          }}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Lead
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowInquiriesModal(false)}
                className="px-5 py-2 bg-gray-900 text-white font-bold text-xs rounded-xl hover:bg-gray-800 cursor-pointer"
              >
                Close Inquiries Register
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: SENSEI CADET ADMISSION & FEE VERIFICATION APPROVAL MODAL */}
      {approvingInquiry && approvalData && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <button
              onClick={() => setApprovingInquiry(null)}
              className="absolute top-5 right-5 text-gray-400 hover:text-gray-900 cursor-pointer p-1"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-600 to-amber-600 text-white flex items-center justify-center shadow-md">
                <CheckCircle2 className="w-6 h-6 text-yellow-200" />
              </div>
              <div>
                <h3 className="text-xl font-black text-gray-900 leading-tight">
                  Sensei Admission & Fee Approval
                </h3>
                <p className="text-xs text-gray-500 font-medium">
                  Verify cadet details and set whether Admission Fee and Monthly Fee were received in Cash / GPay before activating.
                </p>
              </div>
            </div>

            {/* Cadet Summary Banner */}
            <div className="p-4 bg-gray-50 border border-gray-200/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {approvalData.photo ? (
                  <img
                    src={approvalData.photo}
                    alt={approvalData.cadetName}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-amber-500/40 shadow-sm"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-red-600 to-amber-600 text-white font-black flex items-center justify-center text-xl shadow-sm">
                    {approvalData.cadetName ? approvalData.cadetName.charAt(0).toUpperCase() : 'C'}
                  </div>
                )}
                <div>
                  <h4 className="text-base font-black text-gray-900">{approvalData.cadetName}</h4>
                  <p className="text-xs text-gray-500 font-medium">
                    {approvalData.gender} • Age: {approvalData.age} • Blood Group: {approvalData.bloodGroup}
                  </p>
                  <p className="text-xs text-amber-700 font-bold">
                    🏬 {approvalData.branch}
                  </p>
                  <p className="text-[11px] text-gray-600">
                    ⏰ {approvalData.shift}
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right text-xs space-y-1 bg-white p-3 rounded-xl border border-gray-200/80 w-full sm:w-auto">
                <span className="text-[10px] text-gray-400 font-bold uppercase block">Parent / Guardian:</span>
                <strong className="text-gray-900 block">{approvalData.guardianName} ({approvalData.relationship})</strong>
                <span className="text-blue-600 font-mono font-bold block">📞 {approvalData.phone}</span>
              </div>
            </div>

            {/* Admission Number & Joining Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Official Admission No *</label>
                <input
                  type="text"
                  required
                  value={approvalData.admissionNo}
                  onChange={(e) => setApprovalData({ ...approvalData, admissionNo: e.target.value })}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 font-mono font-bold focus:border-red-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">Official Joining Date *</label>
                <input
                  type="date"
                  required
                  value={approvalData.joiningDate}
                  onChange={(e) => setApprovalData({ ...approvalData, joiningDate: e.target.value })}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 font-bold focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>

            {/* SENSEI FEE VERIFICATION SECTION (കാശ് തന്നോ ഇല്ലേ എന്ന് സെറ്റ് ചെയ്യുക) */}
            <div className="p-4 bg-amber-50/60 border-2 border-amber-400/60 rounded-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-amber-200/80 pb-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-amber-600" />
                  <h4 className="text-xs font-black uppercase text-amber-900 tracking-wider">
                    Sensei Fee Collection & Verification (കാശ് തന്നോ ഇല്ലേ?)
                  </h4>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-200 text-amber-900 rounded-md">
                  Sensei Verification
                </span>
              </div>

              {/* 1. Admission Fee Decision */}
              <div className="bg-white p-3.5 rounded-xl border border-amber-200 space-y-2.5 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="text-xs font-black text-gray-900 block">
                      🏷️ One-Time Admission Fee (Official: ₹{approvalData.admissionFee})
                    </span>
                    <span className="text-[11px] text-gray-500">Did the cadet pay the admission fee in cash / UPI?</span>
                  </div>

                  {/* Yes / No Toggle Buttons */}
                  <div className="inline-flex rounded-xl p-1 bg-gray-100 border border-gray-200 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setApprovalData(prev => ({
                        ...prev,
                        admissionFeePaid: true,
                        admissionFeePaidAmount: prev.admissionFee
                      }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                        approvalData.admissionFeePaid
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" /> കാശ് തന്നു (Paid)
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalData(prev => ({
                        ...prev,
                        admissionFeePaid: false,
                        admissionFeePaidAmount: 0
                      }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                        !approvalData.admissionFeePaid
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" /> കാശ് തന്നിട്ടില്ല (Due)
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <span className="text-[11px] text-gray-600 font-bold">Collected Amount:</span>
                  <div className="relative w-36">
                    <span className="absolute left-2.5 top-2 text-xs font-bold text-gray-400">₹</span>
                    <input
                      type="number"
                      value={approvalData.admissionFeePaidAmount}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        setApprovalData(prev => ({
                          ...prev,
                          admissionFeePaidAmount: val,
                          admissionFeePaid: val > 0
                        }));
                      }}
                      className="w-full pl-6 pr-3 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-xs font-bold font-mono focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <span className="text-[11px] text-gray-500 italic">
                    {approvalData.admissionFeePaidAmount >= approvalData.admissionFee ? 'Full Admission Cleared' : approvalData.admissionFeePaidAmount > 0 ? 'Partial Admission Fee' : 'Pending'}
                  </span>
                </div>
              </div>

              {/* 2. Monthly Training Fee Decision */}
              <div className="bg-white p-3.5 rounded-xl border border-amber-200 space-y-2.5 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="text-xs font-black text-gray-900 block">
                      🥋 First Month Training Fee (Official: ₹{approvalData.monthlyFee})
                    </span>
                    <span className="text-[11px] text-gray-500">Did the cadet pay the first month fee?</span>
                  </div>

                  {/* Yes / No Toggle Buttons */}
                  <div className="inline-flex rounded-xl p-1 bg-gray-100 border border-gray-200 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setApprovalData(prev => ({
                        ...prev,
                        monthlyFeePaid: true,
                        monthlyFeePaidAmount: prev.monthlyFee
                      }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                        approvalData.monthlyFeePaid
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" /> കാശ് തന്നു (Paid)
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalData(prev => ({
                        ...prev,
                        monthlyFeePaid: false,
                        monthlyFeePaidAmount: 0
                      }))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                        !approvalData.monthlyFeePaid
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" /> കാശ് തന്നിട്ടില്ല (Due)
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <span className="text-[11px] text-gray-600 font-bold">Collected Amount:</span>
                  <div className="relative w-36">
                    <span className="absolute left-2.5 top-2 text-xs font-bold text-gray-400">₹</span>
                    <input
                      type="number"
                      value={approvalData.monthlyFeePaidAmount}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        setApprovalData(prev => ({
                          ...prev,
                          monthlyFeePaidAmount: val,
                          monthlyFeePaid: val > 0
                        }));
                      }}
                      className="w-full pl-6 pr-3 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-xs font-bold font-mono focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <span className="text-[11px] text-gray-500 italic">
                    {approvalData.monthlyFeePaidAmount >= approvalData.monthlyFee ? 'First Month Covered' : approvalData.monthlyFeePaidAmount > 0 ? 'Partial Fee' : 'Pending'}
                  </span>
                </div>
              </div>

              {/* 3. Payment Mode Selection */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-amber-200/60">
                <span className="text-xs font-bold text-gray-700">Payment Collection Method:</span>
                <div className="flex items-center gap-2">
                  {['Cash', 'GPay / UPI', 'Bank Transfer'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setApprovalData({ ...approvalData, paymentMode: mode })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        approvalData.paymentMode === mode
                          ? 'bg-gray-900 text-white border-gray-900 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      {mode === 'Cash' ? '💵 Cash' : mode.includes('UPI') ? '📱 UPI / GPay' : '🏦 Bank'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Real-time Dues Calculation Banner */}
              {(() => {
                const totalReq = (parseInt(approvalData.admissionFee) || 0) + (parseInt(approvalData.monthlyFee) || 0);
                const totalCol = (parseInt(approvalData.admissionFeePaidAmount) || 0) + (parseInt(approvalData.monthlyFeePaidAmount) || 0);
                const bal = Math.max(0, totalReq - totalCol);
                const st = bal === 0 ? 'Paid' : totalCol > 0 ? 'Partial' : 'Pending';

                return (
                  <div className="p-3 bg-white rounded-xl border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <div>
                      <span className="text-gray-500">Total Required:</span>
                      <strong className="text-gray-900 ml-1">₹{totalReq}</strong>
                    </div>
                    <div>
                      <span className="text-gray-500">Collected by Sensei:</span>
                      <strong className="text-emerald-700 ml-1">₹{totalCol}</strong>
                    </div>
                    <div>
                      <span className="text-gray-500">Balance Due:</span>
                      <strong className="text-red-700 ml-1">₹{bal}</strong>
                    </div>
                    <div>
                      <span className={`px-2.5 py-1 rounded-md text-[11px] font-black uppercase ${
                        st === 'Paid' ? 'bg-emerald-100 text-emerald-800' :
                        st === 'Partial' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        Ledger Status: {st}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setApprovingInquiry(null)}
                className="px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmApproval}
                className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-black text-xs shadow-lg flex items-center gap-2 transform hover:-translate-y-0.5 transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm Admission & Activate Cadet</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 8: SENSEI APPROVAL SUCCESS & WHATSAPP CONFIRMATION */}
      {approvedSuccessData && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 border border-emerald-500/40 text-center space-y-5 shadow-2xl relative animate-in fade-in zoom-in-95 duration-150">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 border border-emerald-300 flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-black text-gray-900">Cadet Successfully Admitted!</h3>
              <p className="text-xs text-emerald-700 font-medium">
                {approvedSuccessData.cadet.name} is now an Active Cadet in {approvedSuccessData.cadet.branch_name}.
              </p>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 text-left text-xs font-mono space-y-2">
              <div className="flex justify-between border-b border-gray-200 pb-1.5">
                <span className="text-gray-500">Admission No:</span>
                <strong className="text-red-700">{approvedSuccessData.cadet.admissionNo}</strong>
              </div>
              <div className="flex justify-between border-b border-gray-200 pb-1.5">
                <span className="text-gray-500">Cadet Name:</span>
                <strong className="text-gray-900">{approvedSuccessData.cadet.name}</strong>
              </div>
              <div className="flex justify-between border-b border-gray-200 pb-1.5">
                <span className="text-gray-500">Cash Collected:</span>
                <strong className="text-emerald-700">₹{approvedSuccessData.totalCollected} ({approvedSuccessData.paymentMode})</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Fee Status:</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                  approvedSuccessData.feeStatus === 'Paid' ? 'bg-emerald-100 text-emerald-800' :
                  approvedSuccessData.feeStatus === 'Partial' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {approvedSuccessData.feeStatus}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  const c = approvedSuccessData.cadet;
                  const recipient = resolveStudentWhatsAppRecipient(c);
                  if (!recipient.ok) {
                    alert(recipient.message);
                    return;
                  }
                  const text = 
                    '🥋 *BRAVE ACADEMY OF MARTIAL ARTS (B.A.M.A)* 🥋\n\n' +
                    'Dear Parent (' + (c.guardianName || 'Parent') + '),\n\n' +
                    'We are pleased to inform you that the cadet admission for *' + c.name + '* has been APPROVED by Sensei!\n\n' +
                    '📋 *Official Admission Details:*\n' +
                    '• Admission No: *' + c.admissionNo + '*\n' +
                    '• Dojo Branch: *' + c.branch_name + '*\n' +
                    '• Batch Timing: *' + (c.shift || 'Regular Batch') + '*\n' +
                    '• Admission Fee: *₹' + c.admissionFee + '* (' + (approvedSuccessData.admFeePaid >= c.admissionFee ? 'PAID' : 'DUE PENDING') + ')\n' +
                    '• Monthly Fee: *₹' + c.feeAmount + '* (' + (approvedSuccessData.monFeePaid >= c.feeAmount ? 'PAID' : 'DUE PENDING') + ')\n' +
                    '• Amount Collected Now: *₹' + approvedSuccessData.totalCollected + '*\n\n' +
                    '🥋 OSS! Welcome to the B.A.M.A Dojo family. We look forward to seeing the cadet on the tatami.';
                  
                  openWhatsApp({ phone: recipient.phone, message: text });
                }}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Send WhatsApp Welcome & Receipt to Parent</span>
              </button>

              <button
                type="button"
                onClick={() => setApprovedSuccessData(null)}
                className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Promote Cadet Belt Rank & Issue Certificate */}
      {renderPromoteModal()}
    </div>
  );
}

