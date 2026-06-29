import { useState, useEffect } from 'react';

// ─── Constants ────────────────────────────────────────────────────────────────

const SHIFTS = ['AM', 'PM', 'NOC'];

const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

const JS_DAY_TO_ABBR = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

function todayAbbr() {
  return JS_DAY_TO_ABBR[new Date().getDay()];
}

function todayLocalDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function addDaysToDate(dateStr, days) {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function dateStripDays() {
  const today = todayLocalDate();
  return Array.from({ length: 7 }, (_, i) => addDaysToDate(today, i));
}

function draftKey(floorId, shift, date) {
  return `${floorId}-${shift}-${date}`;
}

function cnaIdsFromProposal(p) {
  if (!p) return [];
  return [
    ...p.assignments.map(a => a.cna.id),
    ...p.floatCnas.map(f => f.cna.id),
  ];
}

function getWorkingProposal(workingProposals, key) {
  return workingProposals[key] ?? null;
}

function setWorkingProposal(workingProposals, key, proposal) {
  if (proposal == null) {
    if (!workingProposals[key]) return workingProposals;
    const next = { ...workingProposals };
    delete next[key];
    return next;
  }
  return { ...workingProposals, [key]: proposal };
}

// Returns true if this resident is scheduled for a shower on today's day during the given shift
function isShowerToday(resident, shift) {
  if (!resident.showerSchedule) return false;
  const { days = [], shift: scheduledShift } = resident.showerSchedule;
  return scheduledShift === shift && days.includes(todayAbbr());
}

const TRANSFER_TYPES = {
  independent:    { label: 'Independent', twoP: false },
  walker:         { label: 'Walker-assist (1-person)', twoP: false },
  non_mechanical: { label: 'Non-mechanical / gait belt (1-person)', twoP: false },
  sit_to_stand:   { label: 'Sit-to-stand lift (1-person)', twoP: false },
  total_lift:     { label: 'Total body lift / Hoyer (2-person)', twoP: true },
};

const CONTINENCE_LEVELS = {
  continent:  { label: 'Continent' },
  prompted:   { label: 'Prompted' },
  scheduled:  { label: 'Scheduled rounds' },
  full:       { label: 'Full care' },
};

const MEAL_LEVELS = {
  tray:  { label: 'Tray delivery' },
  setup: { label: 'Setup / cut' },
  feed:  { label: 'Full feed' },
};

const DIET_TEXTURES = {
  regular:   { label: 'Regular' },
  mech_soft: { label: 'Mechanical soft' },
  minced:    { label: 'Minced & moist' },
  puree:     { label: 'Pureed' },
  liquid:    { label: 'Liquid only' },
};

const FLUID_CONSISTENCY = {
  thin:        { label: 'Thin (regular)' },
  nectar:      { label: 'Nectar-thick' },
  honey:       { label: 'Honey-thick' },
  pudding:     { label: 'Pudding-thick' },
  no_restrict: { label: 'No restriction' },
};

const SUPERVISION_LEVELS = {
  none:          { label: 'None', points: 0 },
  line_of_sight: { label: 'Line-of-sight', points: 1 },
  q15:           { label: 'Q15 checks', points: 2 },
  one_to_one:    { label: '1:1 sitter', points: 4 },
};

const DEFAULT_WEIGHTS = {
  day: {
    independent: 0, walker: 1, non_mechanical: 2, sit_to_stand: 2, total_lift: 4,
    continent: 0, prompted: 1, scheduled: 2, full: 3,
    tray: 0, setup: 1, feed: 2,
    shower: 2,
    supervision_line_of_sight: 1, supervision_q15: 2, supervision_one_to_one: 4,
    pairsInCares: 3,
    reposition_none: 0, reposition_q2: 1, reposition_q1: 2,
  },
  noc: {
    independent: 0, walker: 0, non_mechanical: 1, sit_to_stand: 1, total_lift: 2,
    continent: 0, prompted: 2, scheduled: 3, full: 4,
    tray: 0, setup: 0, feed: 0,
    shower: 0,
    supervision_line_of_sight: 1, supervision_q15: 3, supervision_one_to_one: 4,
    pairsInCares: 2,
    reposition_none: 0, reposition_q2: 3, reposition_q1: 5,
  },
};

const REPOSITION_LEVELS = {
  none: 'Not required',
  q2:   'Every 2 hours',
  q1:   'Every 1 hour',
};

const REPOSITION_SHORT = {
  none: '—',
  q2:   'Q2',
  q1:   'Q1',
};

const CNA_GENDER_LABELS = {
  female: 'Female',
  male: 'Male',
  unspecified: 'Not specified',
};

const TIER_STYLES = {
  1: { label: 'Low',      chip: 'bg-emerald-100 text-emerald-800 border-emerald-300', dot: 'bg-emerald-300', bar: 'bg-emerald-400' },
  2: { label: 'Moderate', chip: 'bg-teal-100 text-teal-800 border-teal-300',          dot: 'bg-teal-300',    bar: 'bg-teal-400'    },
  3: { label: 'High',     chip: 'bg-amber-100 text-amber-800 border-amber-300',       dot: 'bg-amber-300',   bar: 'bg-amber-400'   },
  4: { label: 'Heavy',    chip: 'bg-orange-100 text-orange-800 border-orange-300',    dot: 'bg-orange-300',  bar: 'bg-orange-400'  },
  5: { label: 'Critical', chip: 'bg-rose-100 text-rose-800 border-rose-300',          dot: 'bg-rose-300',    bar: 'bg-rose-400'    },
};

const SCORE_TIER_MAX = [4, 8, 12, 16];
const IMBALANCE_THRESHOLD = 0.25;
const STORAGE_KEY = 'acuity-rotation-v4';
const DRAFTS_STORAGE_KEY = 'acuity-rotation-drafts';

// ─── Pure helpers ─────────────────────────────────────────────────────────────

function tierForScore(score) {
  for (let i = 0; i < SCORE_TIER_MAX.length; i++) {
    if (score <= SCORE_TIER_MAX[i]) return i + 1;
  }
  return 5;
}

function supervisionPoints(r, w) {
  if (!r.supervision || r.supervision === 'none') return 0;
  return w[`supervision_${r.supervision}`] ?? SUPERVISION_LEVELS[r.supervision]?.points ?? 0;
}

function normalizeWeights(stored) {
  if (!stored) return DEFAULT_WEIGHTS;
  if (stored.day && stored.noc) {
    return {
      day: { ...DEFAULT_WEIGHTS.day, ...stored.day },
      noc: { ...DEFAULT_WEIGHTS.noc, ...stored.noc },
    };
  }
  return {
    day: { ...DEFAULT_WEIGHTS.day, ...stored },
    noc: DEFAULT_WEIGHTS.noc,
  };
}

function residentScore(r, weights, shift) {
  const w = shift === 'NOC' ? weights.noc : weights.day;
  const mealPts  = w[r.meal] ?? 0;
  const shower   = isShowerToday(r, shift) ? (w.shower ?? 0) : 0;
  return (w[r.transferType]  ?? 0)
       + (w[r.continence]    ?? 0)
       + mealPts
       + shower
       + supervisionPoints(r, w)
       + (r.pairsInCares ? (w.pairsInCares ?? 0) : 0)
       + (w['reposition_' + (r.repositioning || 'none')] ?? 0);
}

function needsPairingAssist(r) {
  return TRANSFER_TYPES[r.transferType]?.twoP || !!r.pairsInCares;
}

function hallsForLayout(floor, shift, weights) {
  const layout = floor.layouts.find(l => l.shift === shift);
  if (!layout) return [];
  return layout.halls.map(hallName => {
    const residents  = floor.residents.filter(r => r.active !== false && (r.hallAssignments||{})[shift] === hallName);
    const score      = residents.reduce((s, r) => s + residentScore(r, weights, shift), 0);
    const hoyerCount = residents.filter(r => TRANSFER_TYPES[r.transferType]?.twoP).length;
    const highAcuity = residents.filter(r => residentScore(r, weights, shift) >= SCORE_TIER_MAX[2]).length;
    const showerCount= residents.filter(r => isShowerToday(r, shift)).length;
    return { name: hallName, residents, score, hoyerCount, highAcuity, showerCount };
  });
}

function pillClass(active) {
  return "px-3 py-1.5 rounded-full text-sm border transition " +
    (active
      ? "bg-stone-800 text-white border-stone-800"
      : "bg-stone-50 text-stone-600 border-stone-300 hover:border-stone-400");
}

function defaultLayouts() {
  return SHIFTS.map(shift => ({ id: crypto.randomUUID(), shift, halls: shift === 'NOC' ? ['NOC 1','NOC 2'] : ['Hall A','Hall B','Hall C','Hall D'] }));
}

function defaultFloors() {
  const make = name => ({
    id: crypto.randomUUID(), name, residents: [],
    layouts: defaultLayouts(),
    pendingReview: false,
  });
  return [make('Floor 1'), make('Floor 2')];
}

function blankResident(label, transferType, floor) {
  const hallAssignments = {};
  SHIFTS.forEach(shift => {
    const layout = floor.layouts.find(l => l.shift === shift);
    hallAssignments[shift] = layout?.halls[0] || '';
  });
  return {
    id: crypto.randomUUID(), label,
    transferType, continence: 'continent', meal: 'tray',
    dietTexture: 'regular', fluidConsistency: 'no_restrict',
    supervision: 'none',
    showerSchedule: { days: [], shift: 'AM' },
    notes: '',
    pairsInCares: false,
    femaleOnly: false,
    repositioning: 'none',
    hallAssignments,
    addedDate: todayLocalDate(),
    active: true,
  };
}

// ─── Migration ────────────────────────────────────────────────────────────────

function migrateOld(data) {
  const floors = defaultFloors();
  const floor  = floors[0];

  // v3 shape: floors array with layouts keyed by id, not shift
  if (data.floors) {
    // already v3 but missing shift-keyed layouts — rebuild
    data.floors.forEach((oldFloor, fi) => {
      if (!floors[fi]) return;
      floors[fi].residents = (oldFloor.residents || []).map(r => {
        const ha = {};
        SHIFTS.forEach(shift => {
          // try to salvage from old layoutId-keyed assignments
          const layout = (oldFloor.layouts||[]).find(l => l.name?.includes(shift === 'AM' ? 'Day' : shift));
          const oldKey = layout?.id;
          ha[shift] = oldKey ? (r.hallAssignments?.[oldKey] || '') : '';
        });
        return {
          ...r,
          showerSchedule: r.showerSchedule || { days: [], shift: 'AM' },
          notes: r.notes || '',
          supervision: typeof r.supervision === 'boolean' ? (r.supervision ? 'line_of_sight' : 'none') : (r.supervision || 'none'),
          dietTexture: r.dietTexture || 'regular',
          fluidConsistency: r.fluidConsistency || 'no_restrict',
          pairsInCares: !!r.pairsInCares,
          femaleOnly: !!r.femaleOnly,
          repositioning: r.repositioning || 'none',
          hallAssignments: ha,
        };
      });
    });
    const history = (data.history || []).map(h => ({
      ...h,
      shift: h.layoutName?.includes('NOC') ? 'NOC' : h.layoutName?.includes('PM') ? 'PM' : 'AM',
    }));
    return { floors, history };
  }

  // v1/v2 shape: groups array
  const groups  = data.groups || [];
  const amLayout = floor.layouts.find(l => l.shift === 'AM');
  const nocLayout= floor.layouts.find(l => l.shift === 'NOC');
  if (groups.length) amLayout.halls = groups.map(g => g.name);

  floor.residents = groups.flatMap(g =>
    (g.residents || []).map(r => ({
      id: r.id, label: r.label,
      transferType: r.transferType || 'independent',
      continence: 'continent', meal: 'tray',
      dietTexture: 'regular', fluidConsistency: 'no_restrict',
      supervision: 'none',
      showerSchedule: { days: [], shift: 'AM' },
      notes: '',
      pairsInCares: false,
      femaleOnly: false,
      repositioning: 'none',
      hallAssignments: { AM: g.name, PM: '', NOC: nocLayout.halls[0] || '' },
      addedDate: todayLocalDate(), active: true,
    }))
  );

  const history = (data.history || []).map(h => ({
    date: h.date, cnaId: h.cnaId, cnaName: h.cnaName,
    floorId: floor.id, floorName: floor.name,
    shift: 'AM',
    hallNames: h.hallNames || (h.groupName ? [h.groupName] : []),
    score: h.score ?? h.difficulty ?? 0,
    hoyerCount: h.hoyerCount ?? 0, isFloat: false,
  }));

  return { floors, history };
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export default function AcuityRotation() {
  const [cnas,             setCnas]            = useState([]);
  const [floors,           setFloors]          = useState([]);
  const [history,          setHistory]         = useState([]);
  const [weights,          setWeights]         = useState(DEFAULT_WEIGHTS);
  const [selectedFloorId,  setSelectedFloorId] = useState(null);
  const [selectedShift,    setSelectedShift]   = useState('AM');
  const [selected,         setSelected]        = useState([]);
  // Keyed by floor+shift+date so switching context never destroys in-progress work.
  const [workingProposals, setWorkingProposals]  = useState({});
  const [tab,              setTab]             = useState('today');
  const [loading,          setLoading]         = useState(true);
  const [newCna,           setNewCna]          = useState('');
  const [drafts,           setDrafts]          = useState({});

  useEffect(() => {
    let data = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) data = JSON.parse(raw);
    } catch(e) {}

    try {
      const rawDrafts = localStorage.getItem(DRAFTS_STORAGE_KEY);
      if (rawDrafts) setDrafts(JSON.parse(rawDrafts));
    } catch(e) {}

    if (!data) {
      setFloors(defaultFloors());
    } else if (data.floors && data.floors[0]?.layouts?.[0]?.shift) {
      setCnas((data.cnas || []).map(c => ({ ...c, gender: c.gender || 'unspecified' })));
      setFloors(data.floors.map(f => ({
        ...f,
        residents: (f.residents || []).map(r => ({
          ...r,
          pairsInCares: !!r.pairsInCares,
          femaleOnly: !!r.femaleOnly,
          repositioning: r.repositioning || 'none',
        })),
      })));
      setHistory(data.history || []);
      setWeights(normalizeWeights(data.weights));
    } else {
      const m = migrateOld(data);
      const w = normalizeWeights(data.weights);
      setCnas((data.cnas || []).map(c => ({ ...c, gender: c.gender || 'unspecified' })));
      setFloors(m.floors);
      setHistory(m.history);
      setWeights(w);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          cnas: data.cnas || [], floors: m.floors,
          history: m.history, weights: w,
        }));
      } catch(e) {}
    }
    setLoading(false);
  }, []);

  function saveDraft(proposalData) {
    const key = draftKey(proposalData.floorId, proposalData.shift, proposalData.date);
    setDrafts(prev => {
      const next = { ...prev, [key]: { ...proposalData, savedAt: new Date().toISOString() } };
      try { localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next)); } catch(e) {}
      return next;
    });
  }

  function removeDraft(floorId, shift, date) {
    const key = draftKey(floorId, shift, date);
    setDrafts(prev => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      try { localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(next)); } catch(e) {}
      return next;
    });
  }

  useEffect(() => {
    if (loading || !floors.length) return;
    const valid = selectedFloorId && floors.some(f => f.id === selectedFloorId);
    if (!valid) setSelectedFloorId(floors[0].id);
  }, [loading, floors, selectedFloorId]);

  function persist(updates) {
    const next = { cnas, floors, history, weights, ...updates };
    setCnas(next.cnas); setFloors(next.floors);
    setHistory(next.history); setWeights(next.weights);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch(e) {
      console.error('[AcuityRotation] Storage write failed:', e);
    }
  }

  function resetAllData() {
    const fresh = defaultFloors();
    setCnas([]); setFloors(fresh); setHistory([]);
    setWeights(DEFAULT_WEIGHTS);
    setSelected([]); setWorkingProposals({}); setSelectedFloorId(null);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        cnas: [], floors: fresh, history: [], weights: DEFAULT_WEIGHTS,
      }));
    } catch(e) {}
  }

  function updateWeights(key, value, shiftContext) {
    const num = Number(value);
    if (!Number.isNaN(num)) {
      persist({
        weights: {
          ...weights,
          [shiftContext]: { ...weights[shiftContext], [key]: num },
        },
      });
    }
  }

  function addCna(name, gender = 'unspecified') {
    const trimmed = (name ?? newCna).trim(); if (!trimmed) return;
    persist({ cnas: [...cnas, { id: crypto.randomUUID(), name: trimmed, gender: gender || 'unspecified' }] });
    setNewCna('');
  }
  function updateCna(id, updates) {
    persist({ cnas: cnas.map(c => c.id !== id ? c : { ...c, ...updates }) });
  }
  function removeCna(id) { persist({ cnas: cnas.filter(c => c.id !== id) }); setSelected(s => s.filter(x => x !== id)); }

  function addFloor() {
    persist({ floors: [...floors, { id: crypto.randomUUID(), name: `Floor ${floors.length+1}`, residents: [], layouts: defaultLayouts(), pendingReview: false }] });
  }
  function removeFloor(id) { persist({ floors: floors.filter(f => f.id !== id) }); if (selectedFloorId === id) setSelectedFloorId(null); }

  function addHall(floorId, shift, name) {
    const trimmed = name.trim(); if (!trimmed) return;
    persist({ floors: floors.map(f => f.id !== floorId ? f : {
      ...f, layouts: f.layouts.map(l => l.shift !== shift ? l : { ...l, halls: [...l.halls, trimmed] })
    })});
  }
  function removeHall(floorId, shift, hallName) {
    persist({ floors: floors.map(f => f.id !== floorId ? f : {
      ...f,
      layouts: f.layouts.map(l => l.shift !== shift ? l : { ...l, halls: l.halls.filter(h => h !== hallName) }),
      residents: f.residents.map(r => {
        if ((r.hallAssignments||{})[shift] !== hallName) return r;
        const a = { ...(r.hallAssignments||{}) }; a[shift] = '';
        return { ...r, hallAssignments: a };
      }),
    })});
  }

  function addResident(floorId, label, transferType) {
    const trimmed = label.trim(); if (!trimmed) return;
    const floor = floors.find(f => f.id === floorId);
    const r = blankResident(trimmed, transferType, floor);
    persist({ floors: floors.map(f => f.id !== floorId ? f : { ...f, residents: [...f.residents, r], pendingReview: true }) });
  }
  function dischargeResident(floorId, residentId) {
    persist({ floors: floors.map(f => f.id !== floorId ? f : {
      ...f,
      residents: f.residents.map(r => r.id !== residentId ? r : { ...r, active: false, dischargedDate: todayLocalDate() }),
      pendingReview: true,
    })});
  }
  function updateResident(floorId, residentId, updates) {
    persist({ floors: floors.map(f => f.id !== floorId ? f : {
      ...f, residents: f.residents.map(r => r.id !== residentId ? r : { ...r, ...updates })
    })});
  }
  function setResidentHall(floorId, residentId, shift, hallName) {
    persist({ floors: floors.map(f => f.id !== floorId ? f : {
      ...f, residents: f.residents.map(r => r.id !== residentId ? r : {
        ...r, hallAssignments: { ...(r.hallAssignments||{}), [shift]: hallName }
      })
    })});
  }
  function clearReview(floorId) { persist({ floors: floors.map(f => f.id !== floorId ? f : { ...f, pendingReview: false }) }); }

  function toggleSelected(id) { setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]); }

  function setWorkingProposalAtKey(key, proposal) {
    setWorkingProposals(prev => setWorkingProposal(prev, key, proposal));
  }

  function generate(floorId, shift, shortStaffed = false, shortReason = '', date = todayLocalDate()) {
    const floor   = floors.find(f => f.id === floorId);
    const halls   = hallsForLayout(floor, shift, weights);
    const working = cnas.filter(c => selected.includes(c.id));
    if (!working.length) return;

    const globalAvg = history.length
      ? history.reduce((s,e) => s+e.score, 0) / history.length
      : (halls.length ? halls.reduce((s,h) => s+h.score, 0)/halls.length : 0);

    function avgFor(cnaId) {
      const e = history.filter(h => h.cnaId === cnaId);
      return e.length ? e.reduce((s,x) => s+x.score, 0)/e.length : globalAvg;
    }

    // CNAs sorted lightest history first (they get heavier load today)
    const sortedCnas  = [...working].sort((a,b) => avgFor(a.id) - avgFor(b.id));
    const sortedHalls = [...halls].sort((a,b) => b.score - a.score);
    const isShort     = working.length < halls.length;

    let assignments;

    if (!isShort) {
      // Fully staffed: one hall per CNA, extras float
      assignments = sortedCnas.slice(0, sortedHalls.length).map((cna, i) => ({
        cna, cnaAvg: avgFor(cna.id),
        hallNames:  [sortedHalls[i].name],
        residents:  sortedHalls[i].residents,
        score:      sortedHalls[i].score,
        hoyerCount: sortedHalls[i].hoyerCount,
        highAcuity: sortedHalls[i].highAcuity,
        showerCount:sortedHalls[i].showerCount,
        shortStaffed: false,
      }));
    } else {
      // Short-staffed: flatten all residents, snake-draft into N buckets
      const allResidents = sortedHalls.flatMap(h => h.residents)
        .sort((a,b) => residentScore(b, weights, shift) - residentScore(a, weights, shift));

      const n = sortedCnas.length;
      const buckets = sortedCnas.map((cna, i) => ({
        cna, cnaAvg: avgFor(cna.id),
        residents:   [],
        hallNames:   [],
        score:       0,
        hoyerCount:  0,
        highAcuity:  0,
        showerCount: 0,
        shortStaffed: true,
      }));

      // Snake draft: 0,1,2,...,n-1, n-1,...,1,0, 0,1,... balances total score
      allResidents.forEach((r, idx) => {
        const cycle    = Math.floor(idx / n);
        const posInRun = idx % n;
        const bucketIdx = cycle % 2 === 0 ? posInRun : (n - 1 - posInRun);
        const b = buckets[bucketIdx];
        const rs = residentScore(r, weights, shift);
        b.residents.push(r);
        b.score       += rs;
        b.hoyerCount  += TRANSFER_TYPES[r.transferType]?.twoP ? 1 : 0;
        b.highAcuity  += rs >= SCORE_TIER_MAX[2] ? 1 : 0;
        b.showerCount += isShowerToday(r, shift) ? 1 : 0;
        // Track which halls this CNA's residents live in
        const hallName = (r.hallAssignments||{})[shift];
        if (hallName && !b.hallNames.includes(hallName)) b.hallNames.push(hallName);
      });

      // Warn if any Hoyer residents are distributed across multiple CNAs
      const hoyerTotal = allResidents.filter(r => TRANSFER_TYPES[r.transferType]?.twoP).length;
      assignments = buckets;
      assignments._hoyerWarning = hoyerTotal > 0;
    }

    const floatCnas = isShort
      ? []
      : sortedCnas.slice(sortedHalls.length).map(cna => ({ cna, cnaAvg: avgFor(cna.id) }));

    const requiresFemaleOnShift = floor.residents.some(r => r.active !== false && r.femaleOnly);

    setWorkingProposals(prev => setWorkingProposal(prev, draftKey(floorId, shift, date), {
      floorId, floorName: floor.name, shift,
      assignments, floatCnas,
      isShort: shortStaffed || working.length < halls.length,
      shortReason,
      hoyerWarning: halls.some(h => h.hoyerCount > 0),
      hoyerPairings: {},
      requiresFemaleOnShift,
      date,
    }));
  }

  function swapAssignments(key, idA, idB) {
    setWorkingProposals(prev => {
      const cur = getWorkingProposal(prev, key);
      if (!cur) return prev;
      const pairs = cur.assignments.map(a => ({...a}));
      const a = pairs.find(x => x.cna.id === idA), b = pairs.find(x => x.cna.id === idB);
      if (!a || !b) return prev;
      [a.hallNames,   b.hallNames]   = [b.hallNames,   a.hallNames];
      [a.residents,   b.residents]   = [b.residents,   a.residents];
      [a.score,       b.score]       = [b.score,       a.score];
      [a.hoyerCount,  b.hoyerCount]  = [b.hoyerCount,  a.hoyerCount];
      [a.highAcuity,  b.highAcuity]  = [b.highAcuity,  a.highAcuity];
      [a.showerCount, b.showerCount] = [b.showerCount, a.showerCount];
      return setWorkingProposal(prev, key, { ...cur, assignments: pairs });
    });
  }

  function confirmAssignment(key) {
    const proposal = getWorkingProposal(workingProposals, key);
    if (!proposal) return;
    const entries = [
      ...proposal.assignments.map(a => ({
        date: proposal.date, cnaId: a.cna.id, cnaName: a.cna.name,
        floorId: proposal.floorId, floorName: proposal.floorName,
        shift: proposal.shift,
        hallNames: a.hallNames,
        residentCount: a.residents?.length,
        score: a.score, hoyerCount: a.hoyerCount,
        isFloat: false,
        shortStaffed: !!proposal.isShort,
        shortReason: proposal.shortReason || '',
        hoyerPairings: proposal.hoyerPairings || {},
      })),
      ...proposal.floatCnas.map(f => ({
        date: proposal.date, cnaId: f.cna.id, cnaName: f.cna.name,
        floorId: proposal.floorId, floorName: proposal.floorName,
        shift: proposal.shift, hallNames: [], score: 0, hoyerCount: 0,
        isFloat: true, shortStaffed: false, shortReason: '',
      })),
    ];
    persist({ history: [...history, ...entries] });
    setWorkingProposals(prev => setWorkingProposal(prev, key, null));
    removeDraft(proposal.floorId, proposal.shift, proposal.date);
  }

  if (loading) return <div className="min-h-screen bg-stone-50 flex items-center justify-center text-stone-400 text-sm">Loading…</div>;

  const reviewCount = floors.filter(f => f.pendingReview).length;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-800 font-sans">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <header className="mb-6">
          <h1 className="font-serif text-3xl tracking-tight text-stone-900">Acuity Rotation</h1>
          <p className="text-sm text-stone-500 mt-1">Assigns CNAs to halls by resident acuity across AM, PM, and NOC — shower schedules included automatically.</p>
        </header>

        <nav className="flex gap-1 border-b border-stone-300 flex-wrap">
          {[
            { id: 'today',   label: 'Today' },
            { id: 'groups',  label: reviewCount > 0 ? `Groups (${reviewCount})` : 'Groups' },
            { id: 'sheet',   label: 'Group Sheet' },
            { id: 'handoff', label: 'Handoff' },
            { id: 'setup',   label: 'Setup' },
            { id: 'history', label: 'History' },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={"px-4 py-2 rounded-t-lg text-sm font-medium border border-transparent -mb-px " +
                (tab === t.id ? "bg-white border-stone-300 border-b-white text-stone-900"
                  : t.id === 'groups' && reviewCount > 0 ? "text-amber-700 hover:text-amber-800"
                  : "text-stone-500 hover:text-stone-700")}>
              {t.label}
            </button>
          ))}
        </nav>

        <main className="bg-white border border-stone-300 rounded-b-lg rounded-tr-lg p-5 sm:p-6 -mt-px shadow-sm">
          {tab === 'today'   && <TodayTab cnas={cnas} floors={floors} weights={weights} history={history} drafts={drafts} saveDraft={saveDraft} removeDraft={removeDraft} workingProposals={workingProposals} setWorkingProposalAtKey={setWorkingProposalAtKey} setWorkingProposals={setWorkingProposals} selectedFloorId={selectedFloorId} setSelectedFloorId={setSelectedFloorId} selectedShift={selectedShift} setSelectedShift={setSelectedShift} selected={selected} setSelected={setSelected} toggleSelected={toggleSelected} generate={generate} confirmAssignment={confirmAssignment} swapAssignments={swapAssignments} />}
          {tab === 'groups'  && <GroupsTab floors={floors} weights={weights} setResidentHall={setResidentHall} clearReview={clearReview} />}
          {tab === 'sheet'   && <SheetTab floors={floors} weights={weights} />}
          {tab === 'handoff' && <HandoffTab floors={floors} history={history} cnas={cnas} weights={weights} />}
          {tab === 'setup'   && <SetupTab cnas={cnas} floors={floors} weights={weights} newCna={newCna} setNewCna={setNewCna} addCna={addCna} updateCna={updateCna} removeCna={removeCna} updateWeights={updateWeights} addFloor={addFloor} removeFloor={removeFloor} addResident={addResident} dischargeResident={dischargeResident} updateResident={updateResident} setResidentHall={setResidentHall} addHall={addHall} removeHall={removeHall} resetAllData={resetAllData} />}
          {tab === 'history' && <HistoryTab cnas={cnas} history={history} />}
        </main>
      </div>
    </div>
  );
}

// ─── Today Tab ────────────────────────────────────────────────────────────────

const SHORT_REASONS = ['Call-out', 'No-show', 'Low census', 'Other'];

function TodayTab({ cnas, floors, weights, history, drafts, saveDraft, removeDraft, workingProposals, setWorkingProposalAtKey, setWorkingProposals, selectedFloorId, setSelectedFloorId, selectedShift, setSelectedShift, selected, setSelected, toggleSelected, generate, confirmAssignment, swapAssignments }) {
  const [swapSel,       setSwapSel]       = useState(null);
  const [shortMode,     setShortMode]     = useState(false);
  const [shortArmed,    setShortArmed]    = useState(false);
  const [shortReason,   setShortReason]   = useState('');
  const [step,          setStep]          = useState('assign');
  const [now,           setNow]           = useState(new Date());
  const [selectedDate,  setSelectedDate]  = useState(() => todayLocalDate());
  const [draftSaved,    setDraftSaved]    = useState(false);

  const today = todayLocalDate();
  const isPlanning = selectedDate !== today;
  const contextKey = selectedFloorId ? draftKey(selectedFloorId, selectedShift, selectedDate) : null;
  const proposal = contextKey ? getWorkingProposal(workingProposals, contextKey) : null;
  const currentDraft = contextKey ? drafts[contextKey] : null;

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedFloorId) return;
    const key = draftKey(selectedFloorId, selectedShift, selectedDate);
    setSwapSel(null);
    setStep('assign');

    const working = getWorkingProposal(workingProposals, key);
    if (working) {
      setSelected(cnaIdsFromProposal(working));
      return;
    }

    if (selectedDate === today && drafts[key]) {
      const { savedAt, ...proposalData } = drafts[key];
      setWorkingProposalAtKey(key, proposalData);
      setSelected(cnaIdsFromProposal(proposalData));
    }
  }, [selectedFloorId, selectedShift, selectedDate]);

  const fullDate = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const selectedDateLabel = new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  const floor = floors.find(f => f.id === selectedFloorId);
  if (!floors.length) return <p className="text-sm text-stone-500">Add a floor in <strong>Setup</strong>.</p>;
  if (!floor) return <p className="text-sm text-stone-400">Loading floor…</p>;

  const halls      = hallsForLayout(floor, selectedShift, weights);
  const unassigned = floor.residents.filter(r => r.active !== false && !(r.hallAssignments||{})[selectedShift]).length;

  function dateDotStatus(date) {
    const hasConfirmed = history.some(h =>
      h.floorId === floor.id && h.shift === selectedShift && h.date === date && !h.isFloat
    );
    if (hasConfirmed) return 'confirmed';
    if (drafts[draftKey(floor.id, selectedShift, date)]) return 'draft';
    return 'none';
  }

  function loadDraftIntoProposal() {
    if (!currentDraft || !contextKey) return;
    const { savedAt, ...proposalData } = currentDraft;
    setWorkingProposalAtKey(contextKey, proposalData);
    setSelected(cnaIdsFromProposal(proposalData));
    setStep('assign');
    setSwapSel(null);
  }

  // Residents needing a named assist: two-person transfers or pairs in cares
  const hoyerResidents = proposal
    ? proposal.assignments.flatMap(a =>
        (a.residents || a.hallNames.flatMap(h => {
          const hall = halls.find(x => x.name === h);
          return hall ? hall.residents : [];
        }))
        .filter(r => needsPairingAssist(r))
        .map(r => ({ resident: r, primaryCna: a.cna }))
      )
    : [];

  const requiresFemaleOnShift = proposal?.requiresFemaleOnShift
    ?? floor.residents.some(r => r.active !== false && r.femaleOnly);
  const hasFemaleCnaAssigned = proposal
    ? proposal.assignments.some(a => {
        const cna = cnas.find(c => c.id === a.cna.id) || a.cna;
        return cna.gender === 'female';
      })
    : false;
  const femaleOnlyBlocked = requiresFemaleOnShift && !hasFemaleCnaAssigned;

  function toggleShortMode() {
    if (shortMode) {
      setShortMode(false); setShortArmed(false); setShortReason('');
    } else if (shortArmed) {
      setShortMode(true); setShortArmed(false);
    } else {
      setShortArmed(true);
      setTimeout(() => setShortArmed(false), 4000);
    }
  }

  function handleGenerate() {
    setSwapSel(null);
    setStep('assign');
    generate(floor.id, selectedShift, shortMode, shortReason, selectedDate);
  }

  function handleRegenerate() {
    removeDraft(floor.id, selectedShift, selectedDate);
    if (contextKey) setWorkingProposalAtKey(contextKey, null);
    setSwapSel(null);
    setStep('assign');
    generate(floor.id, selectedShift, shortMode, shortReason, selectedDate);
  }

  function handleSaveDraft() {
    if (!proposal) return;
    saveDraft({ ...proposal, date: selectedDate, floorId: floor.id, shift: selectedShift });
    setDraftSaved(true);
    setTimeout(() => setDraftSaved(false), 2000);
  }

  function handleSwap(id) {
    if (swapSel === null) setSwapSel(id);
    else if (swapSel === id) setSwapSel(null);
    else { swapAssignments(contextKey, swapSel, id); setSwapSel(null); }
  }

  function setPairing(residentId, assistCnaId) {
    if (!contextKey) return;
    setWorkingProposals(prev => {
      const cur = getWorkingProposal(prev, contextKey);
      if (!cur) return prev;
      return setWorkingProposal(prev, contextKey, {
        ...cur,
        hoyerPairings: { ...(cur.hoyerPairings || {}), [residentId]: assistCnaId },
      });
    });
  }

  function proceedToHoyer() {
    if (hoyerResidents.length > 0) setStep('hoyer');
    else setStep('confirm');
  }

  function hoyerComplete() {
    // All Hoyer residents must have a named assist before proceeding
    return hoyerResidents.every(({ resident }) =>
      (proposal?.hoyerPairings || {})[resident.id]
    );
  }

  const draftSavedLabel = currentDraft?.savedAt
    ? new Date(currentDraft.savedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '';

  const showRegenerate = !!currentDraft && !!proposal;

  return (
    <div className="space-y-6">

      {/* Date strip */}
      <div className="overflow-x-auto -mx-1 px-1">
        <div className="flex flex-nowrap gap-2 min-w-min">
          {dateStripDays().map(date => {
            const { dayName, dayNum } = (() => {
              const d = new Date(date + 'T12:00:00');
              return { dayName: d.toLocaleDateString('en-US', { weekday: 'short' }), dayNum: d.getDate() };
            })();
            const isToday = date === today;
            const isSelected = date === selectedDate;
            const dot = dateDotStatus(date);
            return (
              <button key={date} onClick={() => setSelectedDate(date)}
                className={"flex flex-col items-center px-3 py-1.5 rounded-full text-sm border transition flex-shrink-0 min-w-[3.25rem] " +
                  (isSelected
                    ? "bg-stone-800 text-white border-stone-800"
                    : isToday
                      ? "bg-stone-50 text-stone-600 border-teal-600 hover:border-teal-700"
                      : "bg-stone-50 text-stone-600 border-stone-300 hover:border-stone-400")}>
                <span className="text-xs leading-tight">{dayName}</span>
                <span className="font-medium leading-tight">{dayNum}</span>
                <span className={"w-1.5 h-1.5 rounded-full mt-0.5 " +
                  (dot === 'confirmed' ? "bg-teal-500" : dot === 'draft' ? "bg-stone-400" : "bg-transparent")} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Planning mode / day-of draft banners */}
      {isPlanning && currentDraft && (
        <div className="bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-teal-800">
            Draft saved for {selectedDateLabel} · {selectedShift} — generated {draftSavedLabel}. Confirm day-of to lock it in.
          </p>
          <button onClick={loadDraftIntoProposal}
            className="text-xs px-3 py-1.5 rounded border border-teal-300 bg-white text-teal-800 hover:bg-teal-100 transition font-medium whitespace-nowrap">
            View draft
          </button>
        </div>
      )}
      {isPlanning && !currentDraft && (
        <p className="text-xs text-stone-500 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2">
          No draft yet for this date — select who's working and generate to plan ahead.
        </p>
      )}
      {!isPlanning && currentDraft && (
        <div className="bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
          <p className="text-xs text-teal-800 font-medium">Draft ready for today — review and confirm when ready.</p>
        </div>
      )}

      {/* Date + short-staffed toggle */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-stone-500 uppercase tracking-wide">{isPlanning ? 'Planning' : 'Today'}</span>
          <span className="text-sm font-medium text-stone-800">{isPlanning ? selectedDateLabel : fullDate}</span>
        </div>
        <div className="flex items-center gap-2">
          {shortMode && shortReason && (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-300 rounded px-2 py-1">{shortReason}</span>
          )}
          <button
            onClick={toggleShortMode}
            className={"text-xs px-3 py-1.5 rounded-full border font-medium transition " +
              (shortMode
                ? "bg-amber-500 text-white border-amber-500 hover:bg-amber-600"
                : shortArmed
                  ? "bg-amber-100 text-amber-800 border-amber-400"
                  : "bg-stone-50 text-stone-600 border-stone-300 hover:border-amber-400 hover:text-amber-700")}>
            {shortMode ? '⚠ Working short — tap to clear' : shortArmed ? 'Tap again to confirm short shift' : 'Working short?'}
          </button>
        </div>
      </div>

      {/* Short-staffed reason picker after activation */}
      {shortMode && !shortReason && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          <p className="text-xs text-amber-800 font-medium mb-1.5">Select reason for short staffing:</p>
          <div className="flex flex-wrap gap-1.5">
            {SHORT_REASONS.map(r => (
              <button key={r} onClick={() => setShortReason(r)}
                className="text-xs px-3 py-1.5 rounded border border-amber-300 bg-white text-amber-800 hover:bg-amber-100 transition">
                {r}
              </button>
            ))}
          </div>
        </div>
      )}

      <Row label="Floor">
        {floors.map(f => (
          <button key={f.id} onClick={() => setSelectedFloorId(f.id)} className={pillClass(f.id === floor.id)}>{f.name}</button>
        ))}
      </Row>

      <Row label="Shift">
        {SHIFTS.map(s => (
          <button key={s} onClick={() => setSelectedShift(s)} className={pillClass(s === selectedShift)}>{s}</button>
        ))}
      </Row>

      <div>
        <p className="text-xs font-medium text-stone-500 uppercase tracking-wide mb-2">Hall acuity — {floor.name} · {selectedShift}</p>
        <div className="flex flex-wrap gap-2">
          {halls.map(h => {
            const tier = tierForScore(h.score);
            return (
              <span key={h.name} className={"px-2 py-0.5 rounded border text-xs " + TIER_STYLES[tier].chip}>
                {h.name} · {h.score}
                {h.showerCount > 0 && <span className="ml-1 opacity-70">· {h.showerCount} showers</span>}
                {h.hoyerCount  > 0 && <span className="ml-1 opacity-70">· {h.hoyerCount}× 2-person</span>}
              </span>
            );
          })}
          {!halls.length && <span className="text-xs text-stone-400">No halls defined for this shift — check Setup.</span>}
        </div>
        {unassigned > 0 && (
          <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
            {unassigned} resident{unassigned > 1 ? 's' : ''} not assigned to a {selectedShift} hall — their acuity isn't counted. Check Groups.
          </p>
        )}
      </div>

      <Row label="Who's working?">
        {cnas.map(c => (
          <button key={c.id} onClick={() => toggleSelected(c.id)} className={pillClass(selected.includes(c.id))}>{c.name}</button>
        ))}
        {!cnas.length && <span className="text-xs text-stone-400">Add CNAs in Setup.</span>}
      </Row>

      <button onClick={handleGenerate}
        disabled={!selected.length}
        className={"px-4 py-2 rounded-md text-white text-sm font-medium disabled:opacity-40 transition " +
          (shortMode ? "bg-amber-600 hover:bg-amber-700" : "bg-teal-700 hover:bg-teal-800")}>
        {shortMode ? '⚠ Generate short-staffed assignment' : isPlanning ? 'Generate draft assignment' : 'Generate assignment'}
      </button>

      {showRegenerate && (
        <button onClick={handleRegenerate}
          className="text-xs text-stone-500 hover:text-stone-700 border border-stone-300 rounded px-3 py-1.5">
          Regenerate
        </button>
      )}

      {/* ── Step 1: Assignment proposal ── */}
      {proposal && step === 'assign' && (
        <div className={"border rounded-lg p-4 space-y-3 " + (proposal.isShort ? "border-amber-300 bg-amber-50" : "border-stone-200 bg-stone-50")}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-serif text-base text-stone-900">{proposal.floorName} · {proposal.shift} — {proposal.date}</h3>
            <div className="flex items-center gap-2 flex-wrap">
              {proposal.isShort && (
                <span className="text-xs px-2 py-0.5 rounded border border-amber-400 bg-white text-amber-700 font-medium">
                  ⚠ Short staffed{proposal.shortReason ? ` · ${proposal.shortReason}` : ''}
                </span>
              )}
              {hoyerResidents.length > 0 && (
                <span className="text-xs px-2 py-0.5 rounded border border-rose-300 bg-white text-rose-700 font-medium">
                  {hoyerResidents.length} assist pairing{hoyerResidents.length > 1 ? 's' : ''} needed
                </span>
              )}
            </div>
          </div>
          <p className="text-xs text-stone-500">Tap "swap" on two rows to trade their assignments.</p>
          <ul className="space-y-2">
            {proposal.assignments.map(a => {
              const tier      = tierForScore(a.score);
              const isSwap    = swapSel === a.cna.id;
              const hallLabel = proposal.isShort
                ? `${a.residents?.length ?? 0} residents · ${a.hallNames.length > 0 ? a.hallNames.join(', ') : 'various halls'}`
                : a.hallNames.join(' + ');
              return (
                <li key={a.cna.id} className={"flex items-center justify-between text-sm gap-2 rounded px-2 py-1.5 -mx-2 " + (isSwap ? "bg-teal-50 ring-1 ring-teal-300" : "")}>
                  <span className="font-medium">{a.cna.name}</span>
                  <span className="flex items-center gap-1.5 flex-wrap justify-end">
                    <span className={"px-2 py-0.5 rounded border text-xs " + TIER_STYLES[tier].chip}>{hallLabel} · {a.score} pts</span>
                    {a.showerCount > 0 && <span className="px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-xs text-blue-700">{a.showerCount} showers</span>}
                    {a.hoyerCount  > 0 && <span className="px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 text-xs text-rose-700">{a.hoyerCount}× 2-person</span>}
                    {a.highAcuity  > 0 && <span className="px-1.5 py-0.5 rounded border border-stone-300 bg-stone-100 text-xs text-stone-600">{a.highAcuity} high-acuity</span>}
                    <span className="text-stone-400 font-mono text-xs">avg {a.cnaAvg.toFixed(1)}</span>
                    <button onClick={() => handleSwap(a.cna.id)}
                      className={"text-xs px-2 py-0.5 rounded border " + (isSwap ? "bg-teal-600 text-white border-teal-600" : "border-stone-300 text-stone-500 hover:border-stone-400")}>
                      {isSwap ? 'cancel' : 'swap'}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          {proposal.floatCnas.length > 0 && (
            <p className="text-xs text-stone-500">Float (logged, light shift): {proposal.floatCnas.map(f => f.cna.name).join(', ')}</p>
          )}
          {femaleOnlyBlocked && (
            <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded px-3 py-2">
              This floor has female-only residents but no female CNA is assigned. Assign at least one female CNA before confirming.
            </p>
          )}
          <div className="flex items-center gap-3 flex-wrap">
            {isPlanning && (
              <button onClick={handleSaveDraft}
                className="text-xs text-stone-500 hover:text-stone-700 border border-stone-300 rounded px-3 py-1.5">
                {draftSaved ? 'Draft saved' : 'Save as draft'}
              </button>
            )}
            <button onClick={proceedToHoyer}
              disabled={femaleOnlyBlocked}
              className="px-4 py-2 rounded-md bg-stone-800 text-white text-sm font-medium hover:bg-stone-900 disabled:opacity-40 transition">
              {hoyerResidents.length > 0 ? `Next — assign transfer assists (${hoyerResidents.length}) →` : 'Next — review & confirm →'}
            </button>
          </div>
        </div>
      )}

      {/* ── Step 2: Hoyer pairing ── */}
      {proposal && step === 'hoyer' && (
        <div className="border border-rose-300 rounded-lg p-4 bg-rose-50 space-y-4">
          <div>
            <h3 className="font-serif text-base text-stone-900 mb-0.5">Transfer assist assignments</h3>
            <p className="text-xs text-stone-600">Every 2-person transfer needs a named assist before the shift starts. Assign one now so no one is waiting on a call light.</p>
          </div>
          <div className="space-y-3">
            {hoyerResidents.map(({ resident, primaryCna }) => {
              const currentAssist = (proposal.hoyerPairings || {})[resident.id];
              const availableAssists = proposal.assignments
                .map(a => a.cna)
                .filter(c => c.id !== primaryCna.id);
              const isTwoP = TRANSFER_TYPES[resident.transferType]?.twoP;
              const isPairs = !!resident.pairsInCares;
              return (
                <div key={resident.id} className="bg-white border border-rose-200 rounded-lg p-3">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <p className="text-sm font-medium text-stone-900">{resident.label}</p>
                      <div className="text-xs text-stone-500 space-y-0.5 mt-0.5">
                        {isTwoP && <p>{TRANSFER_TYPES[resident.transferType]?.label}</p>}
                        {isPairs && <p>Pairs in cares — all cares require 2nd aide</p>}
                        <p>Primary: <span className="font-medium text-stone-700">{primaryCna.name}</span></p>
                      </div>
                    </div>
                    {currentAssist && (
                      <span className="text-xs px-2 py-0.5 rounded border border-teal-300 bg-teal-50 text-teal-700 font-medium whitespace-nowrap">
                        ✓ assist assigned
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-stone-500 mb-1.5">Who will assist with this transfer?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {availableAssists.map(c => (
                        <button key={c.id}
                          onClick={() => setPairing(resident.id, c.id)}
                          className={"text-xs px-3 py-1.5 rounded border transition font-medium " +
                            (currentAssist === c.id
                              ? "bg-teal-700 text-white border-teal-700"
                              : "bg-white text-stone-600 border-stone-300 hover:border-teal-400 hover:text-teal-700")}>
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setStep('assign')}
              className="text-xs text-stone-500 hover:text-stone-700 border border-stone-300 rounded px-3 py-1.5">
              ← Back
            </button>
            <button
              onClick={() => setStep('confirm')}
              disabled={!hoyerComplete()}
              className="px-4 py-2 rounded-md bg-stone-800 text-white text-sm font-medium hover:bg-stone-900 disabled:opacity-40 transition">
              Next — review & confirm →
            </button>
            {!hoyerComplete() && (
              <span className="text-xs text-rose-600">Assign an assist for each transfer above to continue.</span>
            )}
          </div>
        </div>
      )}

      {/* ── Step 3: Final review + confirm ── */}
      {proposal && step === 'confirm' && (
        <div className="border border-stone-300 rounded-lg p-4 bg-white space-y-4">
          <h3 className="font-serif text-base text-stone-900">Review before confirming</h3>

          {/* Assignment summary */}
          <div className="space-y-1">
            {proposal.assignments.map(a => {
              const tier      = tierForScore(a.score);
              const hallLabel = proposal.isShort
                ? `${a.residents?.length ?? 0} residents`
                : a.hallNames.join(' + ');
              return (
                <div key={a.cna.id} className="flex items-center justify-between text-sm py-1 border-b border-stone-100 last:border-0">
                  <span className="font-medium">{a.cna.name}</span>
                  <span className={"px-2 py-0.5 rounded border text-xs " + TIER_STYLES[tier].chip}>{hallLabel} · {a.score} pts</span>
                </div>
              );
            })}
          </div>

          {/* Hoyer pairing summary */}
          {hoyerResidents.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 space-y-1.5">
              <p className="text-xs font-medium text-rose-800">2-person transfer pairings</p>
              {hoyerResidents.map(({ resident, primaryCna }) => {
                const assistId  = (proposal.hoyerPairings || {})[resident.id];
                const assistCna = proposal.assignments.find(a => a.cna.id === assistId)?.cna;
                return (
                  <div key={resident.id} className="flex items-center justify-between text-xs">
                    <span className="text-stone-700 font-medium">{resident.label}</span>
                    <span className="text-stone-600">
                      <span className="text-stone-800 font-medium">{primaryCna.name}</span>
                      <span className="text-stone-400 mx-1">+</span>
                      <span className="text-stone-800 font-medium">{assistCna?.name || '—'}</span>
                      <span className="text-rose-600 ml-1">assist</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {proposal.isShort && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
              Short staffed · {proposal.shortReason || 'reason not specified'} · {proposal.assignments.length} CNA{proposal.assignments.length > 1 ? 's' : ''} covering {halls.length} halls
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button onClick={() => setStep(hoyerResidents.length > 0 ? 'hoyer' : 'assign')}
              className="text-xs text-stone-500 hover:text-stone-700 border border-stone-300 rounded px-3 py-1.5">
              ← Back
            </button>
            <button onClick={() => { confirmAssignment(contextKey); setSwapSel(null); setStep('assign'); setShortMode(false); setShortReason(''); }}
              className="px-4 py-2 rounded-md bg-stone-800 text-white text-sm font-medium hover:bg-stone-900 transition">
              Confirm &amp; log shift
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Groups Tab ───────────────────────────────────────────────────────────────

function GroupsTab({ floors, weights, setResidentHall, clearReview }) {
  const [floorId,  setFloorId]  = useState(floors[0]?.id || null);
  const [shift,    setShift]    = useState('AM');
  const [dragging, setDragging] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  const floor = floors.find(f => f.id === floorId);
  if (!floor) return <p className="text-sm text-stone-500">No floors set up yet.</p>;
  const halls = hallsForLayout(floor, shift, weights);
  const avg   = halls.length ? halls.reduce((s,h) => s+h.score, 0)/halls.length : 0;
  const max   = halls.length ? Math.max(...halls.map(h => h.score), 1) : 1;
  const activeResidents = floor.residents.filter(r => r.active !== false);
  const unassigned = activeResidents.filter(r => !(r.hallAssignments||{})[shift]);

  function handleDrop(hallName) {
    if (!dragging || dragging.hallName === hallName) { setDragging(null); setDragOver(null); return; }
    setResidentHall(floor.id, dragging.residentId, shift, hallName);
    setDragging(null); setDragOver(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="space-y-3">
          <Row label="Floor">
            {floors.map(f => <button key={f.id} onClick={() => setFloorId(f.id)} className={pillClass(f.id === floor.id)}>{f.name}</button>)}
          </Row>
          <Row label="Shift">
            {SHIFTS.map(s => <button key={s} onClick={() => setShift(s)} className={pillClass(s === shift)}>{s}</button>)}
          </Row>
        </div>
        {floor.pendingReview && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">Resident change — review groups</span>
            <button onClick={() => clearReview(floor.id)} className="text-xs text-stone-500 border border-stone-300 rounded px-2 py-1 hover:border-stone-400">Mark reviewed</button>
          </div>
        )}
      </div>

      {avg > 0 && <p className="text-xs text-stone-500">Floor average: <strong>{avg.toFixed(1)}</strong> pts. Halls more than 25% above average are flagged.</p>}

      <div className="space-y-3">
        {halls.map(hall => {
          const tier = tierForScore(hall.score);
          const pct  = max > 0 ? (hall.score/max)*100 : 0;
          const over = avg > 0 && hall.score > avg*(1+IMBALANCE_THRESHOLD);
          return (
            <div key={hall.name}
              onDragOver={e => { e.preventDefault(); setDragOver(hall.name); }}
              onDrop={() => handleDrop(hall.name)}
              className={"border rounded-lg p-3 transition " + (dragOver === hall.name ? "border-teal-400 bg-teal-50" : over ? "border-amber-300 bg-amber-50" : "border-stone-200")}>
              <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">{hall.name}</span>
                  <span className={"px-2 py-0.5 rounded border text-xs " + TIER_STYLES[tier].chip}>{hall.score} · {TIER_STYLES[tier].label}</span>
                  {over && <span className="text-xs text-amber-700 font-medium">⚠ above threshold</span>}
                </div>
                <div className="flex gap-2 text-xs text-stone-400">
                  {hall.showerCount > 0 && <span>{hall.showerCount} showers today</span>}
                  {hall.hoyerCount  > 0 && <span>{hall.hoyerCount}× Hoyer</span>}
                  {hall.highAcuity  > 0 && <span>{hall.highAcuity} high-acuity</span>}
                  <span>{hall.residents.length} residents</span>
                </div>
              </div>
              <div className="h-1.5 rounded bg-stone-100 mb-2">
                <div className={"h-full rounded " + TIER_STYLES[tier].bar} style={{ width: `${pct}%` }} />
              </div>
              <div className="space-y-1">
                {hall.residents.map(r => {
                  const rs = residentScore(r, weights, shift);
                  const rt = tierForScore(rs);
                  const showerToday = isShowerToday(r, shift);
                  return (
                    <div key={r.id} draggable
                      onDragStart={() => setDragging({ residentId: r.id, hallName: hall.name })}
                      onDragEnd={() => { setDragging(null); setDragOver(null); }}
                      className="flex items-center justify-between text-xs bg-white border border-stone-100 rounded px-2 py-1.5 cursor-grab active:cursor-grabbing gap-2">
                      <div>
                        <span className="font-medium">{r.label}</span>
                        {r.notes && <span className="ml-2 text-stone-400 italic truncate max-w-xs">{r.notes}</span>}
                      </div>
                      <span className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end">
                        <span className={"px-1.5 py-0.5 rounded border " + TIER_STYLES[rt].chip}>{rs} pts</span>
                        <span className="text-stone-400">{TRANSFER_TYPES[r.transferType]?.label}</span>
                        <span className="text-stone-400">{CONTINENCE_LEVELS[r.continence]?.label}</span>
                        {r.supervision && r.supervision !== 'none' && <span className="text-stone-500">{SUPERVISION_LEVELS[r.supervision]?.label}</span>}
                        {showerToday   && <span className="text-blue-600 font-medium">shower {shift}</span>}
                      </span>
                    </div>
                  );
                })}
                {!hall.residents.length && <p className="text-xs text-stone-400 italic">No residents — drag one here.</p>}
              </div>
            </div>
          );
        })}
      </div>

      {unassigned.length > 0 && (
        <div className="border border-dashed border-stone-300 rounded-lg p-3">
          <p className="text-xs font-medium text-stone-500 mb-2">Not assigned to a {shift} hall — drag to a hall above</p>
          <div className="space-y-1">
            {unassigned.map(r => {
              const rs = residentScore(r, weights, shift);
              const rt = tierForScore(rs);
              return (
                <div key={r.id} draggable
                  onDragStart={() => setDragging({ residentId: r.id, hallName: null })}
                  onDragEnd={() => { setDragging(null); setDragOver(null); }}
                  className="flex items-center justify-between text-xs bg-white border border-stone-200 rounded px-2 py-1 cursor-grab gap-2">
                  <span className="font-medium">{r.label}</span>
                  <span className={"px-1.5 py-0.5 rounded border " + TIER_STYLES[rt].chip}>{rs} pts</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Setup Tab ────────────────────────────────────────────────────────────────

const WEIGHT_GROUPS = [
  { section: 'Transfer', fields: [
    { key: 'independent',    label: 'Independent' },
    { key: 'walker',         label: 'Walker-assist (1p)' },
    { key: 'non_mechanical', label: 'Non-mech / gait belt (1p)' },
    { key: 'sit_to_stand',   label: 'Sit-to-stand lift (1p)' },
    { key: 'total_lift',     label: 'Total lift / Hoyer (2p)' },
  ]},
  { section: 'Continence', fields: [
    { key: 'continent', label: 'Continent' },
    { key: 'prompted',  label: 'Prompted' },
    { key: 'scheduled', label: 'Scheduled rounds' },
    { key: 'full',      label: 'Full care' },
  ]},
  { section: 'Meals (AM/PM only — not scored on NOC)', fields: [
    { key: 'tray',  label: 'Tray delivery' },
    { key: 'setup', label: 'Setup / cut' },
    { key: 'feed',  label: 'Full feed' },
  ]},
  { section: 'Supervision', fields: [
    { key: 'supervision_line_of_sight', label: 'Line-of-sight' },
    { key: 'supervision_q15',           label: 'Q15 checks' },
    { key: 'supervision_one_to_one',    label: '1:1 sitter' },
  ]},
  { section: 'Two-person care', fields: [
    { key: 'pairsInCares', label: 'Pairs in cares' },
  ]},
  { section: 'Repositioning', fields: [
    { key: 'reposition_none', label: 'Not required' },
    { key: 'reposition_q2',   label: 'Every 2 hours' },
    { key: 'reposition_q1',   label: 'Every 1 hour' },
  ]},
  { section: 'Other', fields: [
    { key: 'shower', label: 'Shower (when scheduled)' },
  ]},
];

function SetupTab({ cnas, floors, weights, newCna, setNewCna, addCna, updateCna, removeCna, updateWeights, addFloor, removeFloor, addResident, dischargeResident, updateResident, setResidentHall, addHall, removeHall, resetAllData }) {
  const [section, setSection] = useState('cnas');

  return (
    <div>
      <AcuityPanel weights={weights} updateWeights={updateWeights} />
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <button onClick={() => setSection('cnas')} className={"px-3 py-1.5 rounded-md text-sm border " + (section === 'cnas' ? "bg-stone-800 text-white border-stone-800" : "bg-stone-50 text-stone-600 border-stone-300")}>CNAs</button>
        {floors.map(f => (
          <button key={f.id} onClick={() => setSection(f.id)} className={"px-3 py-1.5 rounded-md text-sm border " + (section === f.id ? "bg-stone-800 text-white border-stone-800" : "bg-stone-50 text-stone-600 border-stone-300")}>{f.name}</button>
        ))}
        <button onClick={addFloor} className="px-3 py-1.5 rounded-md text-sm border border-dashed border-stone-300 text-stone-500 hover:border-stone-400">+ Floor</button>
      </div>
      {section === 'cnas' && <CnaSection cnas={cnas} newCna={newCna} setNewCna={setNewCna} addCna={addCna} updateCna={updateCna} removeCna={removeCna} />}
      {floors.map(f => section === f.id && <FloorSection key={f.id} floor={f} weights={weights} addResident={addResident} dischargeResident={dischargeResident} updateResident={updateResident} setResidentHall={setResidentHall} addHall={addHall} removeHall={removeHall} removeFloor={removeFloor} />)}

      <div className="mt-8 pt-5 border-t border-stone-200">
        <p className="text-xs font-medium text-stone-400 uppercase tracking-wide mb-1">Developer</p>
        <p className="text-xs text-stone-400 mb-2">Wipes all CNAs, residents, and history. Acuity point weights are preserved. Use this to clear test data before going live.</p>
        <TapGuard label="Reset all data" onConfirm={resetAllData} danger />
      </div>
    </div>
  );
}

function AcuityPanel({ weights, updateWeights }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-5 border border-stone-200 rounded-lg overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-3 py-2 bg-stone-50 text-left text-sm font-medium text-stone-700 hover:bg-stone-100">
        <span>Acuity points</span>
        <span className="text-stone-400 text-xs">{open ? 'collapse' : 'expand to edit'}</span>
      </button>
      {open && (
        <div className="p-3 space-y-3">
          <p className="text-xs text-stone-500">Calibrate with your team so the numbers reflect how the work actually feels.</p>
          <div className="grid grid-cols-[1fr_5rem_5rem] gap-x-3 gap-y-1 items-center mb-1">
            <span />
            <span className="text-xs font-medium text-stone-500 text-center">Day (AM / PM)</span>
            <span className="text-xs font-medium text-stone-500 text-center">NOC</span>
          </div>
          {WEIGHT_GROUPS.map(g => (
            <div key={g.section}>
              <p className="text-xs font-medium text-stone-400 uppercase tracking-wide mb-1">{g.section}</p>
              <div className="space-y-1">
                {g.fields.map(f => (
                  <div key={f.key} className="grid grid-cols-[1fr_5rem_5rem] gap-x-3 gap-y-1 items-center">
                    <span className="text-xs text-stone-600">{f.label}</span>
                    <input type="number" min="0" step="1" value={weights.day[f.key]}
                      onChange={e => updateWeights(f.key, e.target.value, 'day')}
                      className="border border-stone-300 rounded px-2 py-1 text-sm w-full" />
                    <input type="number" min="0" step="1" value={weights.noc[f.key]}
                      onChange={e => updateWeights(f.key, e.target.value, 'noc')}
                      className="border border-stone-300 rounded px-2 py-1 text-sm w-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CnaSection({ cnas, newCna, setNewCna, addCna, updateCna, removeCna }) {
  const [newGender, setNewGender] = useState('unspecified');

  function handleAdd() {
    addCna(newCna, newGender);
    setNewGender('unspecified');
  }

  return (
    <div>
      <h2 className="font-serif text-lg mb-1">CNAs</h2>
      <p className="text-xs text-stone-500 mb-3">Acuity history tracked per person, facility-wide across all floors and shifts.</p>
      <ul className="space-y-1 mb-3">
        {cnas.map(c => (
          <li key={c.id} className="flex items-center justify-between gap-2 text-sm bg-stone-50 border border-stone-200 rounded px-3 py-1.5">
            <span className="font-medium truncate">{c.name}</span>
            <span className="flex items-center gap-2 flex-shrink-0">
              <select value={c.gender || 'unspecified'} onChange={e => updateCna(c.id, { gender: e.target.value })}
                className="text-xs border border-stone-300 rounded px-1.5 py-0.5 text-stone-600">
                {Object.entries(CNA_GENDER_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <TapGuard label="remove" onConfirm={() => removeCna(c.id)} danger />
            </span>
          </li>
        ))}
        {!cnas.length && <li className="text-sm text-stone-400">No CNAs yet.</li>}
      </ul>
      <div className="flex flex-wrap gap-2 items-end">
        <input value={newCna} onChange={e => setNewCna(e.target.value)} onKeyDown={e => e.key==='Enter'&&handleAdd()} placeholder="Name or initials" className="flex-1 min-w-[8rem] text-sm border border-stone-300 rounded px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-teal-300" />
        <div className="flex gap-1">
          {Object.entries(CNA_GENDER_LABELS).map(([k, v]) => (
            <button key={k} type="button" onClick={() => setNewGender(k)}
              className={"text-xs px-2 py-1.5 rounded border transition " +
                (newGender === k ? "bg-teal-700 text-white border-teal-700" : "bg-stone-50 text-stone-600 border-stone-300 hover:border-stone-400")}>
              {v}
            </button>
          ))}
        </div>
        <button onClick={handleAdd} className="px-3 py-1.5 rounded bg-teal-700 text-white text-sm hover:bg-teal-800">Add</button>
      </div>
    </div>
  );
}

function FloorSection({ floor, weights, addResident, dischargeResident, updateResident, setResidentHall, addHall, removeHall, removeFloor }) {
  const [draft,        setDraft]        = useState({ label: '', transferType: 'independent' });
  const [newHalls,     setNewHalls]     = useState({});
  const [editing,      setEditing]      = useState(null);
  const [showInactive, setShowInactive] = useState(false);

  const activeResidents   = floor.residents.filter(r => r.active !== false);
  const inactiveResidents = floor.residents.filter(r => r.active === false);

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-serif text-lg">{floor.name}</h3>
        <TapGuard label="remove floor" onConfirm={() => removeFloor(floor.id)} danger />
      </div>

      {SHIFTS.map(shift => {
        const layout = floor.layouts.find(l => l.shift === shift);
        if (!layout) return null;
        return (
          <div key={shift} className="border border-stone-200 rounded-lg p-2 mb-2">
            <p className="text-xs font-medium text-stone-700 mb-1">{shift} halls</p>
            <div className="flex flex-wrap gap-1 mb-1">
              {layout.halls.map(h => (
                <span key={h} className="flex items-center gap-1 text-xs bg-stone-100 border border-stone-200 rounded px-2 py-0.5">
                  {h}
                  <TapGuard label="×" onConfirm={() => removeHall(floor.id, shift, h)} danger inline />
                </span>
              ))}
            </div>
            <div className="flex gap-1">
              <input value={newHalls[shift]||''} onChange={e => setNewHalls(p=>({...p,[shift]:e.target.value}))}
                onKeyDown={e=>{if(e.key==='Enter'){addHall(floor.id,shift,newHalls[shift]||'');setNewHalls(p=>({...p,[shift]:''}));}}}
                placeholder="New hall name" className="flex-1 text-xs border border-stone-300 rounded px-2 py-1" />
              <button onClick={()=>{addHall(floor.id,shift,newHalls[shift]||'');setNewHalls(p=>({...p,[shift]:''}));}} className="px-2 py-1 rounded bg-teal-700 text-white text-xs hover:bg-teal-800">Add</button>
            </div>
          </div>
        );
      })}

      <div className="mt-4 mb-2 flex items-center justify-between">
        <p className="text-xs font-medium text-stone-700">Residents ({activeResidents.length} active)</p>
        {inactiveResidents.length > 0 && (
          <button onClick={() => setShowInactive(s=>!s)} className="text-xs text-stone-400 hover:text-stone-600">
            {showInactive?'hide':'show'} {inactiveResidents.length} discharged
          </button>
        )}
      </div>

      <div className="space-y-2 mb-3">
        {activeResidents.map(r => (
          <ResidentCard key={r.id} r={r} floor={floor} weights={weights}
            editing={editing===r.id} onEdit={() => setEditing(editing===r.id?null:r.id)}
            updateResident={updateResident} setResidentHall={setResidentHall} dischargeResident={dischargeResident} />
        ))}
        {showInactive && inactiveResidents.map(r => (
          <div key={r.id} className="flex items-center justify-between text-xs bg-stone-50 border border-stone-200 rounded px-3 py-1.5 opacity-60">
            <span className="line-through">{r.label}</span>
            <span className="text-stone-400">Discharged {r.dischargedDate||''}</span>
          </div>
        ))}
        {!activeResidents.length && <p className="text-xs text-stone-400">No residents added yet.</p>}
      </div>

      <div className="flex gap-2">
        <input value={draft.label} onChange={e=>setDraft(d=>({...d,label:e.target.value}))} onKeyDown={e=>e.key==='Enter'&&(addResident(floor.id,draft.label,draft.transferType),setDraft({label:'',transferType:'independent'}))} placeholder="Room / name (e.g. Rm 116)" className="flex-1 text-sm border border-stone-300 rounded px-2 py-1.5" />
        <select value={draft.transferType} onChange={e=>setDraft(d=>({...d,transferType:e.target.value}))} className="text-sm border border-stone-300 rounded px-2 py-1.5">
          {Object.entries(TRANSFER_TYPES).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
        </select>
        <button onClick={()=>{addResident(floor.id,draft.label,draft.transferType);setDraft({label:'',transferType:'independent'});}} className="px-3 py-1.5 rounded bg-teal-700 text-white text-sm hover:bg-teal-800">Add</button>
      </div>
    </div>
  );
}

function ResidentCard({ r, floor, weights, editing, onEdit, updateResident, setResidentHall, dischargeResident }) {
  const score = residentScore(r, weights, 'AM'); // preview score without shift-specific shower
  const tier  = tierForScore(score);
  const schedule = r.showerSchedule || { days: [], shift: 'AM' };

  function toggleDay(day) {
    const days = schedule.days.includes(day)
      ? schedule.days.filter(d => d !== day)
      : [...schedule.days, day];
    updateResident(floor.id, r.id, { showerSchedule: { ...schedule, days } });
  }

  function setShowerShift(s) {
    updateResident(floor.id, r.id, { showerSchedule: { ...schedule, shift: s } });
  }

  const showerLabel = schedule.days.length > 0
    ? `${schedule.days.join('/')} ${schedule.shift}`
    : 'No shower scheduled';

  return (
    <div className="border border-stone-200 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-stone-50 gap-2 cursor-pointer" onClick={onEdit}>
        <span className="font-medium text-sm truncate">{r.label}</span>
        <span className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end">
          <span className={"px-2 py-0.5 rounded border text-xs " + TIER_STYLES[tier].chip}>{score} pts</span>
          <span className="text-xs text-stone-400">{showerLabel}</span>
          {r.supervision && r.supervision !== 'none' && <span className="text-xs text-stone-500 border border-stone-200 rounded px-1.5 py-0.5">{SUPERVISION_LEVELS[r.supervision]?.label}</span>}
          {r.repositioning && r.repositioning !== 'none' && <span className="text-xs text-stone-500 border border-stone-200 rounded px-1.5 py-0.5">repo {r.repositioning}</span>}
          {r.pairsInCares && <span className="text-xs px-1.5 py-0.5 rounded border border-amber-300 bg-amber-50 text-amber-800 font-medium">2-person</span>}
          {r.femaleOnly && <span className="text-xs px-1.5 py-0.5 rounded border border-rose-300 bg-rose-50 text-rose-800 font-medium">Female only</span>}
          <span className="text-xs text-stone-400">{editing ? '▲' : '▼'}</span>
        </span>
      </div>
      {editing && (
        <div className="px-3 py-3 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Transfer
              <select value={r.transferType} onChange={e=>updateResident(floor.id,r.id,{transferType:e.target.value})} className="border border-stone-300 rounded px-2 py-1 text-xs">
                {Object.entries(TRANSFER_TYPES).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Continence
              <select value={r.continence} onChange={e=>updateResident(floor.id,r.id,{continence:e.target.value})} className="border border-stone-300 rounded px-2 py-1 text-xs">
                {Object.entries(CONTINENCE_LEVELS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Meal assist
              <select value={r.meal} onChange={e=>updateResident(floor.id,r.id,{meal:e.target.value})} className="border border-stone-300 rounded px-2 py-1 text-xs">
                {Object.entries(MEAL_LEVELS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Repositioning (NOC)
              <select value={r.repositioning||'none'} onChange={e=>updateResident(floor.id,r.id,{repositioning:e.target.value})} className="border border-stone-300 rounded px-2 py-1 text-xs">
                {Object.entries(REPOSITION_LEVELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              <span className="font-semibold text-rose-700">Diet texture ⚠</span>
              <select value={r.dietTexture||'regular'} onChange={e=>updateResident(floor.id,r.id,{dietTexture:e.target.value})} className="border border-rose-300 rounded px-2 py-1 text-xs bg-rose-50">
                {Object.entries(DIET_TEXTURES).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              <span className="font-semibold text-rose-700">Fluid consistency ⚠</span>
              <select value={r.fluidConsistency||'no_restrict'} onChange={e=>updateResident(floor.id,r.id,{fluidConsistency:e.target.value})} className="border border-rose-300 rounded px-2 py-1 text-xs bg-rose-50">
                {Object.entries(FLUID_CONSISTENCY).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-stone-600">
              Supervision level
              <select value={r.supervision||'none'} onChange={e=>updateResident(floor.id,r.id,{supervision:e.target.value})} className="border border-stone-300 rounded px-2 py-1 text-xs">
                {Object.entries(SUPERVISION_LEVELS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-stone-600 cursor-pointer pt-4">
              <input type="checkbox" checked={!!r.pairsInCares} onChange={e=>updateResident(floor.id,r.id,{pairsInCares:e.target.checked})}
                className="rounded border-stone-300" />
              <span>Pairs in cares — all cares require a 2nd aide in room</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-rose-800 cursor-pointer pt-4 col-span-2 sm:col-span-3">
              <input type="checkbox" checked={!!r.femaleOnly} onChange={e=>updateResident(floor.id,r.id,{femaleOnly:e.target.checked})}
                className="rounded border-rose-300 text-rose-600" />
              <span>Female only — must be cared for by female staff only</span>
            </label>
          </div>

          <div>
            <p className="text-xs font-medium text-stone-500 mb-1">Shower schedule</p>
            <div className="flex flex-wrap gap-1 mb-2">
              {DAYS.map(day => (
                <button key={day} onClick={() => toggleDay(day)}
                  className={"px-2 py-1 rounded text-xs border transition " + (schedule.days.includes(day) ? "bg-teal-700 text-white border-teal-700" : "bg-stone-50 text-stone-600 border-stone-300 hover:border-stone-400")}>
                  {day}
                </button>
              ))}
            </div>
            {schedule.days.length > 0 && (
              <div className="flex gap-2">
                {['AM','PM'].map(s => (
                  <button key={s} onClick={() => setShowerShift(s)}
                    className={"px-3 py-1 rounded text-xs border transition " + (schedule.shift === s ? "bg-teal-700 text-white border-teal-700" : "bg-stone-50 text-stone-600 border-stone-300 hover:border-stone-400")}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-medium text-stone-500 mb-1">Hall assignment by shift</p>
            {SHIFTS.map(shift => {
              const layout = floor.layouts.find(l => l.shift === shift);
              return (
                <label key={shift} className="flex items-center gap-2 text-xs text-stone-600 mb-1">
                  <span className="w-10 shrink-0">{shift}</span>
                  <select value={(r.hallAssignments||{})[shift]||''} onChange={e=>setResidentHall(floor.id,r.id,shift,e.target.value)} className="flex-1 border border-stone-300 rounded px-2 py-1 text-xs">
                    <option value="" disabled>— not assigned —</option>
                    {(layout?.halls||[]).map(h=><option key={h} value={h}>{h}</option>)}
                  </select>
                </label>
              );
            })}
          </div>

          <label className="flex flex-col gap-1 text-xs text-stone-600">
            Notes
            <input value={r.notes||''} onChange={e=>updateResident(floor.id,r.id,{notes:e.target.value})} placeholder="e.g. No straw, cups with lids only" className="border border-stone-300 rounded px-2 py-1 text-sm" />
          </label>

          <div className="pt-1">
            <TapGuard label="Mark discharged" onConfirm={() => dischargeResident(floor.id, r.id)} danger />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── History Tab ──────────────────────────────────────────────────────────────

function HistoryTab({ cnas, history }) {
  if (!history.length) return <p className="text-sm text-stone-500">No history yet — confirm an assignment from <strong>Today</strong> to start the record.</p>;
  return (
    <div className="space-y-4">
      <h2 className="font-serif text-lg">Acuity history</h2>
      <p className="text-xs text-stone-500 -mt-2">Each square is one logged shift. Grey = float. Hover for details.</p>
      {cnas.map(c => {
        const entries = history.filter(h => h.cnaId === c.id);
        if (!entries.length) return null;
        const avg   = entries.reduce((s,e)=>s+e.score,0)/entries.length;
        const total = entries.reduce((s,e)=>s+e.score,0);
        return (
          <div key={c.id} className="flex items-center gap-3">
            <span className="text-sm font-medium w-24 truncate">{c.name}</span>
            <div className="flex gap-1 flex-wrap">
              {entries.map((e,i) => (
                <span key={i} title={`${e.date} · ${e.floorName} · ${e.shift} · ${e.isFloat?'Float':e.hallNames?.join(' + ')} · ${e.score} pts`}
                  className={"inline-block w-4 h-4 rounded-sm "+(e.isFloat?'bg-stone-200':TIER_STYLES[tierForScore(e.score)].dot)} />
              ))}
            </div>
            <span className="ml-auto font-mono text-sm text-stone-500">avg {avg.toFixed(1)} <span className="text-stone-400">· total {total}</span></span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Handoff Tab ──────────────────────────────────────────────────────────────

function incomingShift(shift) {
  if (shift === 'AM') return 'PM';
  if (shift === 'PM') return 'NOC';
  return 'AM';
}

function latestHandoffBatch(history, floorId, shift) {
  const entries = history.filter(h => h.floorId === floorId && h.shift === shift && !h.isFloat);
  if (!entries.length) return null;
  const dates = [...new Set(entries.map(e => e.date))].sort();
  const latestDate = dates[dates.length - 1];
  return entries.filter(e => e.date === latestDate);
}

function showerCountForEntry(entry, floor, shift) {
  if (entry.shortStaffed) {
    const active = floor.residents.filter(r => r.active !== false);
    const totalShowers = active.filter(r => isShowerToday(r, shift)).length;
    const totalResidents = active.length;
    if (!totalResidents || !entry.residentCount) return 0;
    return Math.round(totalShowers * (entry.residentCount / totalResidents));
  }
  const hallSet = new Set(entry.hallNames || []);
  return floor.residents.filter(r =>
    r.active !== false &&
    hallSet.has((r.hallAssignments || {})[shift]) &&
    isShowerToday(r, shift)
  ).length;
}

function buildHandoffReport(floor, shift, batch, floors, cnas, weights, generatedAt) {
  const outgoingShift = shift;
  const nextShift = incomingShift(shift);
  const working = batch.filter(e => !e.isFloat);
  const isShort = working.some(e => e.shortStaffed);
  const shortReason = working.find(e => e.shortReason)?.shortReason || '';

  const activeResidents = floor.residents.filter(r => r.active !== false);
  const totalResidents = working.reduce((s, e) => s + (e.residentCount || 0), 0);
  const totalHoyer = working.reduce((s, e) => s + (e.hoyerCount || 0), 0);
  const showersCompleted = activeResidents.filter(r => isShowerToday(r, outgoingShift)).length;
  const reviewFloors = floors.filter(f => f.pendingReview);

  const assignmentRows = working.map(entry => {
    const tier = tierForScore(entry.score || 0);
    const hallLabel = entry.shortStaffed
      ? 'distributed across halls'
      : (entry.hallNames || []).join(' + ') || '—';
    return {
      cnaName: entry.cnaName,
      hallLabel,
      residentCount: entry.residentCount || 0,
      score: entry.score || 0,
      tier,
      showerCount: showerCountForEntry(entry, floor, outgoingShift),
      hoyerCount: entry.hoyerCount || 0,
      shortStaffed: !!entry.shortStaffed,
    };
  });

  const pairingsSource = working.find(e => Object.keys(e.hoyerPairings || {}).length)?.hoyerPairings || {};
  const pairings = Object.entries(pairingsSource).map(([residentId, assistId]) => {
    const resident = floor.residents.find(r => r.id === residentId);
    const residentHall = (resident?.hallAssignments || {})[outgoingShift];
    const primaryEntry = working.find(e => !e.shortStaffed && (e.hallNames || []).includes(residentHall))
      || working.find(e => (e.hallNames || []).includes(residentHall));
    const assistCna = cnas.find(c => c.id === assistId);
    return {
      residentLabel: resident?.label || residentId,
      transferType: TRANSFER_TYPES[resident?.transferType]?.label || '—',
      primaryCna: primaryEntry?.cnaName || '—',
      assistCna: assistCna?.name || '—',
    };
  });

  const nextShowers = activeResidents
    .filter(r => {
      const s = r.showerSchedule;
      if (!s?.days?.length) return false;
      return s.shift === nextShift && s.days.includes(todayAbbr());
    })
    .map(r => ({
      label: r.label,
      hall: (r.hallAssignments || {})[nextShift] || '— unassigned —',
      transferType: TRANSFER_TYPES[r.transferType]?.label || r.transferType,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const incomingHalls = hallsForLayout(floor, nextShift, weights);
  const incomingAvg = incomingHalls.length
    ? incomingHalls.reduce((s, h) => s + h.score, 0) / incomingHalls.length
    : 0;

  const flags = [];
  floors.filter(f => f.pendingReview).forEach(f => {
    flags.push({ type: 'review', message: `${f.name} — resident change pending review` });
  });
  activeResidents
    .filter(r => !(r.hallAssignments || {})[nextShift])
    .forEach(r => {
      flags.push({ type: 'unassigned', message: `${r.label} — no ${nextShift} hall assignment` });
    });
  incomingHalls
    .filter(h => incomingAvg > 0 && h.score > incomingAvg * (1 + IMBALANCE_THRESHOLD))
    .forEach(h => {
      flags.push({ type: 'acuity', message: `${h.name} — ${h.score} pts (${Math.round(((h.score / incomingAvg) - 1) * 100)}% above floor avg)` });
    });

  return {
    floorName: floor.name,
    shift: outgoingShift,
    batchDate: working[0]?.date || todayLocalDate(),
    generatedAt,
    outgoingShift,
    incomingShift: nextShift,
    isShort,
    shortReason,
    cnaNames: working.map(e => e.cnaName),
    stats: {
      totalResidents,
      totalHoyer,
      showersCompleted,
      reviewFloorCount: reviewFloors.length,
    },
    assignmentRows,
    pairings,
    nextShowers,
    flags,
  };
}

function HandoffTab({ floors, history, cnas, weights }) {
  const [floorId, setFloorId] = useState(floors[0]?.id || null);
  const [shift, setShift] = useState('AM');
  const [generatedAt, setGeneratedAt] = useState(() => new Date());

  const floor = floors.find(f => f.id === floorId);
  const batch = floor ? latestHandoffBatch(history, floorId, shift) : null;
  const report = floor && batch
    ? buildHandoffReport(floor, shift, batch, floors, cnas, weights, generatedAt)
    : null;

  useEffect(() => {
    setGeneratedAt(new Date());
  }, [floorId, shift]);

  function handlePrint() {
    window.print();
  }

  function handleDownload() {
    if (!report || !floor) return;
    const rows = [];
    const add = (section, ...cells) => rows.push([section, ...cells]);

    add('Header', 'Shift handoff', `${report.floorName} · ${report.shift}`, report.generatedAt.toLocaleString());
    add('Header', 'Outgoing shift', report.outgoingShift);
    add('Header', 'Incoming shift', report.incomingShift);
    if (report.isShort) add('Header', 'Working short', report.shortReason || 'reason not specified');
    add('Header', 'CNAs on shift', report.cnaNames.join(', '));

    add('At a glance', 'Total residents covered', report.stats.totalResidents);
    add('At a glance', '2-person transfers', report.stats.totalHoyer);
    add('At a glance', 'Showers completed', report.stats.showersCompleted);
    add('At a glance', 'Groups flagged for review', report.stats.reviewFloorCount);

    report.assignmentRows.forEach(r => {
      add('Hall assignments', r.cnaName, r.hallLabel, r.residentCount, r.score, TIER_STYLES[r.tier].label, r.showerCount, r.hoyerCount);
    });

    if (report.pairings.length) {
      report.pairings.forEach(p => {
        add('2-person transfers', p.residentLabel, p.transferType, p.primaryCna, p.assistCna);
      });
    } else {
      add('2-person transfers', 'None logged');
    }

    if (report.nextShowers.length) {
      report.nextShowers.forEach(s => {
        add('Next shift showers', s.label, s.hall, s.transferType);
      });
    } else {
      add('Next shift showers', 'None scheduled');
    }

    if (report.flags.length) {
      report.flags.forEach(f => add('Flags', f.type, f.message));
    } else {
      add('Flags', 'None');
    }

    const csv = rows
      .map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `handoff-${report.floorName}-${report.shift}-${report.batchDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!floor) return <p className="text-sm text-stone-500">Add a floor in Setup first.</p>;

  return (
    <div>
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #handoff-print-area, #handoff-print-area * { visibility: visible !important; }
          #handoff-print-area { position: fixed; top: 0; left: 0; width: 100%; padding: 24px; }
          #handoff-controls { display: none !important; }
        }
      `}</style>

      <div id="handoff-controls" className="space-y-4 mb-6">
        <Row label="Floor">
          {floors.map(f => (
            <button key={f.id} onClick={() => setFloorId(f.id)} className={pillClass(f.id === floor.id)}>{f.name}</button>
          ))}
        </Row>
        <Row label="Shift">
          {SHIFTS.map(s => (
            <button key={s} onClick={() => setShift(s)} className={pillClass(s === shift)}>{s}</button>
          ))}
        </Row>

        {report && (
          <div className="flex gap-2 pt-1">
            <button onClick={handlePrint}
              className="px-4 py-2 rounded-md bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 transition">
              Print report
            </button>
            <button onClick={handleDownload}
              className="px-4 py-2 rounded-md bg-stone-700 text-white text-sm font-medium hover:bg-stone-800 transition">
              Download CSV
            </button>
          </div>
        )}
      </div>

      {report ? (
        <div id="handoff-print-area">
          <HandoffReport report={report} />
        </div>
      ) : (
        <div className="text-center py-12 border border-dashed border-stone-300 rounded-lg">
          <p className="text-sm text-stone-500">No confirmed shift logged for <strong>{floor.name}</strong> · <strong>{shift}</strong> yet.</p>
          <p className="text-xs text-stone-400 mt-1">Confirm an assignment from Today to generate a handoff report.</p>
        </div>
      )}
    </div>
  );
}

function HandoffReport({ report }) {
  const genStr = report.generatedAt.toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });

  return (
    <div className="font-sans text-stone-900 text-sm space-y-5">

      {/* Section 1 — Header */}
      <div className="border-2 border-stone-800 rounded-t-lg px-4 py-3 bg-stone-800 text-white">
        <h2 className="font-serif text-xl tracking-tight">Shift handoff — {report.floorName} · {report.shift}</h2>
        <p className="text-stone-300 text-xs mt-1">Generated {genStr} · Shift date {report.batchDate}</p>
        <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
          <span className="bg-stone-700 border border-stone-600 rounded px-2 py-0.5">
            Outgoing: <strong className="text-white">{report.outgoingShift}</strong>
          </span>
          <span className="text-stone-400">→</span>
          <span className="bg-teal-900 border border-teal-700 rounded px-2 py-0.5">
            Incoming: <strong className="text-teal-100">{report.incomingShift}</strong>
          </span>
          {report.isShort && (
            <span className="bg-amber-500 border border-amber-400 text-amber-950 rounded px-2 py-0.5 font-medium">
              ⚠ Working short{report.shortReason ? ` · ${report.shortReason}` : ''}
            </span>
          )}
        </div>
        <p className="text-stone-300 text-xs mt-2">
          CNAs this shift: <span className="text-white font-medium">{report.cnaNames.join(', ')}</span>
        </p>
      </div>

      {/* Section 2 — At a glance */}
      <div className="border-x-2 border-stone-800 bg-stone-50 px-4 py-3">
        <h3 className="font-serif text-sm text-stone-800 mb-2">At a glance</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Residents covered', value: report.stats.totalResidents },
            { label: '2-person transfers', value: report.stats.totalHoyer },
            { label: 'Showers completed', value: report.stats.showersCompleted },
            { label: 'Groups for review', value: report.stats.reviewFloorCount, warn: report.stats.reviewFloorCount > 0 },
          ].map(box => (
            <div key={box.label} className={"border rounded-lg px-3 py-2 bg-white " + (box.warn ? "border-amber-300" : "border-stone-200")}>
              <p className="text-xs text-stone-500">{box.label}</p>
              <p className={"text-2xl font-bold " + (box.warn ? "text-amber-700" : "text-stone-800")}>{box.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Section 3 — Hall assignments */}
      <div className="border-x-2 border-stone-800 px-4 py-3 bg-white">
        <h3 className="font-serif text-sm text-stone-800 mb-2">Hall assignments this shift</h3>
        <div className="space-y-2">
          {report.assignmentRows.map(row => (
            <div key={row.cnaName} className="flex items-center justify-between gap-2 flex-wrap border-b border-stone-100 pb-2 last:border-0 last:pb-0">
              <span className="font-medium">{row.cnaName}</span>
              <span className="flex items-center gap-1.5 flex-wrap justify-end">
                <span className="text-xs text-stone-600">{row.hallLabel}</span>
                <span className="text-xs text-stone-400">{row.residentCount} residents</span>
                <span className={"px-2 py-0.5 rounded border text-xs " + TIER_STYLES[row.tier].chip}>
                  {row.score} · {TIER_STYLES[row.tier].label}
                </span>
                {row.showerCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 text-xs text-blue-700">{row.showerCount} showers</span>
                )}
                {row.hoyerCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 text-xs text-rose-700">{row.hoyerCount}× 2-person</span>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Section 4 — 2-person transfer pairings */}
      <div className="border-x-2 border-stone-800 px-4 py-3 bg-rose-50">
        <h3 className="font-serif text-sm text-stone-800 mb-2">2-person transfer pairings</h3>
        {report.pairings.length ? (
          <div className="space-y-1.5">
            {report.pairings.map(p => (
              <div key={p.residentLabel} className="flex items-center justify-between gap-2 text-xs flex-wrap bg-white border border-rose-200 rounded px-2 py-1.5">
                <span className="font-medium text-stone-800">{p.residentLabel}</span>
                <span className="text-stone-600">
                  {p.transferType}
                  <span className="text-stone-400 mx-1">·</span>
                  <span className="font-medium text-stone-800">{p.primaryCna}</span>
                  <span className="text-stone-400 mx-1">+</span>
                  <span className="font-medium text-stone-800">{p.assistCna}</span>
                  <span className="text-rose-600 ml-1">assist</span>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-stone-500 italic">No 2-person transfer pairings were logged for this shift.</p>
        )}
      </div>

      {/* Section 5 — Showers for next shift */}
      <div className="border-x-2 border-stone-800 px-4 py-3 bg-white">
        <h3 className="font-serif text-sm text-stone-800 mb-2">Showers scheduled for {report.incomingShift} shift</h3>
        {report.nextShowers.length ? (
          <div className="space-y-1">
            {report.nextShowers.map(s => (
              <div key={s.label} className="flex items-center justify-between gap-2 text-xs border-b border-stone-100 pb-1 last:border-0">
                <span className="font-medium">{s.label}</span>
                <span className="text-stone-500">{s.hall} · {s.transferType}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-stone-400 italic">No showers scheduled for {report.incomingShift} today.</p>
        )}
      </div>

      {/* Section 6 — Flags */}
      <div className="border-x-2 border-b-2 border-stone-800 rounded-b-lg px-4 py-3 bg-amber-50">
        <h3 className="font-serif text-sm text-stone-800 mb-2">Flags for incoming shift</h3>
        {report.flags.length ? (
          <ul className="space-y-1">
            {report.flags.map((f, i) => (
              <li key={i} className="text-xs text-amber-800 flex items-start gap-1.5">
                <span className="font-medium">⚠</span>
                <span>{f.message}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-stone-500">No flags — incoming shift looks clear.</p>
        )}
      </div>

      {/* Footer */}
      <div className="text-xs text-stone-400 flex justify-between pt-1">
        <span>Acuity Rotation · Handoff · {report.floorName} · {report.shift}</span>
        <span>{report.batchDate}</span>
      </div>
    </div>
  );
}

// ─── Sheet Tab ────────────────────────────────────────────────────────────────

const TRANSFER_SHORT = {
  independent:    'Indep.',
  walker:         'Walker (1p)',
  non_mechanical: 'Non-mech. (1p)',
  sit_to_stand:   'STS lift (1p)',
  total_lift:     'Total lift ✶ (2p)',
};

const CONTINENCE_SHORT = {
  continent: 'Continent',
  prompted:  'Prompted',
  scheduled: 'Scheduled',
  full:      'Full care',
};

const MEAL_SHORT = {
  tray:  'Tray',
  setup: 'Setup/cut',
  feed:  'Full feed',
};

const DIET_SHORT = {
  regular:   'Regular',
  mech_soft: 'Mech. soft',
  minced:    'Minced',
  puree:     'Pureed',
  liquid:    'Liquid only',
};

const FLUID_SHORT = {
  thin:        'Thin',
  nectar:      'Nectar-thick',
  honey:       'Honey-thick',
  pudding:     'Pudding-thick',
  no_restrict: '—',
};

function showerLabel(r) {
  const s = r.showerSchedule;
  if (!s || !s.days || s.days.length === 0) return '—';
  return `${s.days.join('/')} ${s.shift}`;
}

function SheetTab({ floors, weights }) {
  const [floorId,   setFloorId]   = useState(floors[0]?.id || null);
  const [shift,     setShift]     = useState('AM');
  const [hallName,  setHallName]  = useState(null);
  const [showPrint, setShowPrint] = useState(false);

  const floor = floors.find(f => f.id === floorId);
  const layout = floor?.layouts.find(l => l.shift === shift);
  const halls  = floor ? hallsForLayout(floor, shift, weights) : [];

  // Auto-select first hall when floor/shift changes
  useEffect(() => {
    if (layout?.halls?.length) setHallName(layout.halls[0]);
  }, [floorId, shift]);

  const hall = halls.find(h => h.name === hallName);

  function handlePrint() {
    window.print();
  }

  function handleDownload() {
    if (!hall || !floor) return;
    const today = todayLocalDate();
    const rows = hall.residents.map(r => [
      r.label,
      TRANSFER_SHORT[r.transferType] || r.transferType,
      CONTINENCE_SHORT[r.continence] || r.continence,
      MEAL_SHORT[r.meal] || r.meal,
      DIET_SHORT[r.dietTexture] || r.dietTexture || 'Regular',
      FLUID_SHORT[r.fluidConsistency] || r.fluidConsistency || '—',
      showerLabel(r),
      SUPERVISION_LEVELS[r.supervision]?.label || 'None',
      r.repositioning && r.repositioning !== 'none' ? REPOSITION_SHORT[r.repositioning] : '—',
      r.pairsInCares ? 'Yes' : 'No',
      r.femaleOnly ? 'Yes' : 'No',
      r.notes || '',
    ]);

    const header = ['Room / Name','Transfer','Continence','Meal Assist','Diet Texture','Fluid Consistency','Shower','Supervision','Repositioning','Pairs in Cares','Female Only','Notes'];
    const csv = [header, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `${floor.name}-${hallName}-${shift}-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!floor) return <p className="text-sm text-stone-500">Add a floor in Setup first.</p>;

  return (
    <div>
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #sheet-print-area, #sheet-print-area * { visibility: visible !important; }
          #sheet-print-area { position: fixed; top: 0; left: 0; width: 100%; padding: 24px; }
          #sheet-controls { display: none !important; }
        }
      `}</style>

      <div id="sheet-controls" className="space-y-4 mb-6">
        <Row label="Floor">
          {floors.map(f => (
            <button key={f.id} onClick={() => setFloorId(f.id)} className={pillClass(f.id === floor.id)}>{f.name}</button>
          ))}
        </Row>
        <Row label="Shift">
          {SHIFTS.map(s => (
            <button key={s} onClick={() => setShift(s)} className={pillClass(s === shift)}>{s}</button>
          ))}
        </Row>
        {layout?.halls?.length > 0 && (
          <Row label="Hall">
            {layout.halls.map(h => (
              <button key={h} onClick={() => setHallName(h)} className={pillClass(h === hallName)}>{h}</button>
            ))}
          </Row>
        )}

        {hall && (
          <div className="flex gap-2 pt-1">
            <button onClick={handlePrint}
              className="px-4 py-2 rounded-md bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 transition">
              Print sheet
            </button>
            <button onClick={handleDownload}
              className="px-4 py-2 rounded-md bg-stone-700 text-white text-sm font-medium hover:bg-stone-800 transition">
              Download CSV
            </button>
          </div>
        )}
      </div>

      {hall ? (
        <div id="sheet-print-area">
          <GroupSheet floor={floor} shift={shift} hall={hall} weights={weights} />
        </div>
      ) : (
        <p className="text-sm text-stone-400">Select a hall above to preview the group sheet.</p>
      )}
    </div>
  );
}

function GroupSheet({ floor, shift, hall, weights }) {
  const today     = todayLocalDate();
  const todayDay  = todayAbbr();
  const showerDay = hall.residents.filter(r => isShowerToday(r, shift));
  const pairsCount = hall.residents.filter(r => r.pairsInCares).length;
  const femaleOnlyCount = hall.residents.filter(r => r.femaleOnly).length;

  // Sort: room/name alphabetically
  const residents = [...hall.residents].sort((a,b) => a.label.localeCompare(b.label));

  return (
    <div className="font-sans text-stone-900 text-sm">
      {/* Header */}
      <div className="border-2 border-stone-800 rounded-t-lg px-4 py-3 bg-stone-800 text-white flex items-start justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">{hall.name} — {shift} Shift</h2>
          <p className="text-stone-300 text-xs mt-0.5">{floor.name} &nbsp;·&nbsp; Generated {today} &nbsp;·&nbsp; Today: {todayDay}</p>
        </div>
        <div className="text-right flex gap-5">
          <div>
            <p className="text-xs text-stone-300">Residents</p>
            <p className="text-2xl font-bold">{residents.length}</p>
          </div>
          <div>
            <p className="text-xs text-stone-300">Acuity</p>
            <p className="text-2xl font-bold">{hall.score} <span className="text-base font-medium">pts</span></p>
          </div>
        </div>
      </div>

      {/* At-a-glance summary bar */}
      <div className="border-x-2 border-stone-800 bg-stone-50 px-4 py-2 flex flex-wrap gap-4 text-xs text-stone-600">
        <span><strong className="text-stone-800">{hall.hoyerCount}</strong> 2-person transfers</span>
        <span><strong className="text-stone-800">{pairsCount}</strong> Pairs in cares</span>
        <span><strong className="text-stone-800">{femaleOnlyCount}</strong> Female only</span>
        <span><strong className="text-stone-800">{showerDay.length}</strong> Showers today</span>
        <span><strong className="text-stone-800">{hall.residents.filter(r=>r.supervision && r.supervision!=='none').length}</strong> Supervision</span>
        {hall.residents.filter(r=>r.supervision==='one_to_one').length > 0 && (
          <span className="text-rose-700 font-semibold"><strong>{hall.residents.filter(r=>r.supervision==='one_to_one').length}</strong> × 1:1 sitter</span>
        )}
        {hall.residents.filter(r=>r.dietTexture && r.dietTexture!=='regular').length > 0 && (
          <span className="text-rose-700"><strong>{hall.residents.filter(r=>r.dietTexture && r.dietTexture!=='regular').length}</strong> modified diets ⚠</span>
        )}
        {hall.residents.filter(r=>r.fluidConsistency && r.fluidConsistency!=='no_restrict' && r.fluidConsistency!=='thin').length > 0 && (
          <span className="text-rose-700"><strong>{hall.residents.filter(r=>r.fluidConsistency && r.fluidConsistency!=='no_restrict' && r.fluidConsistency!=='thin').length}</strong> thickened fluids ⚠</span>
        )}
        {hall.residents.filter(r=>r.notes).length > 0 && (
          <span className="text-amber-700"><strong>{hall.residents.filter(r=>r.notes).length}</strong> care notes ↓</span>
        )}
      </div>

      {/* Legend */}
      <div className="border-x-2 border-stone-800 bg-white px-4 py-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-stone-500 border-b border-stone-200">
        <span className="font-medium text-stone-700 mr-1">Transfer:</span>
        {Object.entries(TRANSFER_SHORT).map(([k,v]) => <span key={k}>{v} = {TRANSFER_TYPES[k]?.label}</span>)}
        <span className="text-rose-600 ml-2 font-medium">✶ = 2nd CNA required</span>
      </div>

      {/* Resident table */}
      <div className="border-x-2 border-b-2 border-stone-800 rounded-b-lg overflow-hidden">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-stone-100 text-stone-700 text-left">
              <th className="px-3 py-2 border-b border-stone-300 font-semibold w-24">Room / Name</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold">Transfer</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold">Continence</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold">Meal assist</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold text-rose-700">Diet ⚠</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold text-rose-700">Fluids ⚠</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold">Shower</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold">Supv.</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold">Repo</th>
              <th className="px-3 py-2 border-b border-stone-300 font-semibold">Notes</th>
            </tr>
          </thead>
          <tbody>
            {residents.map((r, i) => {
              const shower       = isShowerToday(r, shift);
              const twoP         = TRANSFER_TYPES[r.transferType]?.twoP;
              const modifiedDiet = r.dietTexture && r.dietTexture !== 'regular';
              const thickFluids  = r.fluidConsistency && r.fluidConsistency !== 'no_restrict' && r.fluidConsistency !== 'thin';
              const supvLabel    = SUPERVISION_LEVELS[r.supervision]?.label || '—';
              const is1to1       = r.supervision === 'one_to_one';
              const rowBg        = i % 2 === 0 ? 'bg-white' : 'bg-stone-50';
              const rowFlag      = twoP || r.femaleOnly ? 'bg-rose-50' : '';

              return (
                <tr key={r.id} className={`${rowBg} ${rowFlag} border-b border-stone-200 last:border-0`}>
                  <td className="px-3 py-2 font-medium align-top">
                    <span className="block">{r.label}</span>
                    {r.femaleOnly && <span className="inline-block mt-0.5 text-xs text-rose-700 font-medium">♀ Female only</span>}
                  </td>
                  <td className={`px-3 py-2 align-top font-medium ${twoP ? 'text-rose-700' : ''}`}>
                    {TRANSFER_SHORT[r.transferType] || r.transferType}
                    {twoP && <span className="block text-rose-600 font-normal text-xs">2nd CNA needed</span>}
                  </td>
                  <td className="px-3 py-2 align-top">{CONTINENCE_SHORT[r.continence] || r.continence}</td>
                  <td className="px-3 py-2 align-top">{MEAL_SHORT[r.meal] || r.meal}</td>
                  <td className={`px-3 py-2 align-top font-medium ${modifiedDiet ? 'text-rose-700' : 'text-stone-400'}`}>
                    {DIET_SHORT[r.dietTexture] || 'Regular'}
                  </td>
                  <td className={`px-3 py-2 align-top font-medium ${thickFluids ? 'text-rose-700' : 'text-stone-400'}`}>
                    {FLUID_SHORT[r.fluidConsistency] || '—'}
                  </td>
                  <td className={`px-3 py-2 align-top ${shower ? 'font-semibold text-teal-700' : 'text-stone-400'}`}>
                    {showerLabel(r)}
                    {shower && <span className="block font-normal text-teal-600 text-xs">Today ✓</span>}
                  </td>
                  <td className={`px-3 py-2 align-top ${is1to1 ? 'text-rose-700 font-bold' : r.supervision && r.supervision !== 'none' ? 'text-amber-700' : 'text-stone-300'}`}>
                    {r.supervision && r.supervision !== 'none' ? supvLabel : '—'}
                  </td>
                  <td className="px-3 py-2 align-top text-stone-600">
                    {r.repositioning && r.repositioning !== 'none' ? REPOSITION_SHORT[r.repositioning] : '—'}
                  </td>
                  <td className="px-3 py-2 align-top text-stone-600 italic">{r.notes || ''}</td>
                </tr>
              );
            })}
            {!residents.length && (
              <tr>
                <td colSpan={10} className="px-3 py-4 text-center text-stone-400">No residents assigned to this hall under {shift}.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="mt-3 text-xs text-stone-400 flex justify-between">
        <span>Acuity Rotation · {floor.name} · {hall.name} · {shift}</span>
        <span>Printed {today}</span>
      </div>
    </div>
  );
}

// ─── Shared ───────────────────────────────────────────────────────────────────

function Row({ label, children }) {
  return (
    <div>
      <p className="text-xs font-medium text-stone-500 uppercase tracking-wide mb-1">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function TapGuard({ label, onConfirm, danger = false, inline = false }) {
  const [armed, setArmed] = useState(false);
  function handle(e) {
    e.stopPropagation();
    if (armed) { onConfirm(); setArmed(false); }
    else { setArmed(true); setTimeout(() => setArmed(false), 3000); }
  }
  if (inline) return (
    <button onClick={handle} className={armed ? "text-rose-600 font-bold" : "text-stone-400 hover:text-rose-600"}>{armed ? '✓' : label}</button>
  );
  return (
    <button onClick={handle} className={"text-xs px-2 py-0.5 rounded " + (armed ? "bg-rose-600 text-white" : danger ? "text-stone-400 hover:text-rose-600" : "text-stone-400 hover:text-stone-600")}>
      {armed ? `tap again to ${label}` : label}
    </button>
  );
}
