import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Mic,
  MicOff,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Check,
  Volume2,
  BookOpen,
  Plus,
  Trash2,
  Upload,
  Download,
  Search,
  ChevronRight,
  ListOrdered,
  Keyboard,
  Eye,
  RefreshCw,
  Pencil,
  X,
  Landmark,
  Sparkles,
  Flag,
  Play,
  Square,
  Pause,
  Lightbulb,
  StickyNote,
  AlertTriangle
} from 'lucide-react';

const STORAGE_KEY_SPEECH_VOCAB = 'atelier_fr_speech_vocab_v6';
const STORAGE_KEY_PALACES = 'atelier_fr_mind_palaces_v1';

const INITIAL_ITEMS = [
  {
    id: 'sp_1',
    french: 'avoir beau',
    meaning: 'avere un bel da fare, per quanto si faccia',
    note: 'Avoir beau + infinito',
    sceneChange: false
  },
  {
    id: 'sp_2',
    french: 'quand même',
    meaning: 'comunque, lo stesso, ugualmente',
    note: 'Molto frequente nel parlato',
    sceneChange: true
  },
  {
    id: 'sp_3',
    french: 'se rendre compte',
    meaning: 'rendersi conto',
    note: 'Verbo pronominale',
    sceneChange: false
  }
];

function createDefaultPalace(items = INITIAL_ITEMS, name = 'Palazzo Principale') {
  return {
    id: `palace_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    items,
    createdAt: Date.now()
  };
}

function normalizeSpeech(str = '') {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[’']/g, "'")
    .replace(/[.,!?;:()"]/g, '')
    .replace(/\s+/g, ' ');
}

function stripAccentsSpeech(str = '') {
  return normalizeSpeech(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function levenshteinDistance(a = '', b = '') {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function isSpokenMatch(spokenInput, targetFrench, isTyped = false) {
  const candidates = Array.isArray(spokenInput)
    ? spokenInput
    : [String(spokenInput || '')];

  const tg = normalizeSpeech(targetFrench);
  const tgNoAcc = stripAccentsSpeech(tg);
  if (!tg) return false;

  return candidates.some((raw) => {
    const sp = normalizeSpeech(raw);
    const spNoAcc = stripAccentsSpeech(sp);
    if (!sp) return false;

    if (sp === tg || spNoAcc === tgNoAcc) return true;

    if (isTyped) return false;

    if (sp.includes(tg) || spNoAcc.includes(tgNoAcc)) return true;

    const maxDist = tgNoAcc.length <= 5 ? 1 : tgNoAcc.length <= 10 ? 2 : 3;
    if (levenshteinDistance(spNoAcc, tgNoAcc) <= maxDist) return true;

    const targetWords = tgNoAcc.split(' ').filter((w) => w.length >= 3);
    const spokenWords = spNoAcc.split(' ');
    if (
      targetWords.length > 0 &&
      targetWords.every((tw) =>
        spokenWords.some((sw) => sw === tw || levenshteinDistance(sw, tw) <= 1)
      )
    ) {
      return true;
    }

    return false;
  });
}

function formatFailedAttemptsLabel(count) {
  const safeCount = Math.max(0, Number(count) || 0);
  if (safeCount === 0) return '0 tentativi falliti';
  return `${safeCount} ${safeCount === 1 ? 'tentativo fallito' : 'tentativi falliti'}`;
}

function getLetterHint(text = '', level = 0) {
  const clean = String(text || '').trim();
  if (!clean || level <= 0) return '';
  const visible = clean.slice(0, Math.min(level, clean.length));
  return clean.length > level ? `${visible}…` : visible;
}

function AutoResizeTextarea({
  value,
  onChange,
  placeholder,
  className = '',
  minRows = 2,
  onKeyDown
}) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      rows={minRows}
      value={value}
      onChange={onChange}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      className={`resize-none overflow-hidden break-words whitespace-pre-wrap leading-relaxed ${className}`}
    />
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('test'); // 'test' | 'recite' | 'list'

  const [palaces, setPalaces] = useState(() => {
    try {
      const savedPalaces = localStorage.getItem(STORAGE_KEY_PALACES);
      if (savedPalaces) {
        const parsed = JSON.parse(savedPalaces);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((p, idx) => ({
            id: p.id || `palace_${idx}_${Date.now()}`,
            name: String(p.name || `Mind Palace #${idx + 1}`),
            items: Array.isArray(p.items)
              ? p.items.map((it) => ({
                  ...it,
                  sceneChange: Boolean(it.sceneChange)
                }))
              : [],
            createdAt: p.createdAt || Date.now()
          }));
        }
      }

      // Migrazione automatica dal vecchio storage a singolo elenco
      const legacySaved = localStorage.getItem(STORAGE_KEY_SPEECH_VOCAB);
      if (legacySaved) {
        const parsedLegacy = JSON.parse(legacySaved);
        if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
          return [
            createDefaultPalace(
              parsedLegacy.map((it) => ({
                ...it,
                sceneChange: Boolean(it.sceneChange)
              })),
              'Mind Palace #1'
            )
          ];
        }
      }
    } catch {
      // Fallback ai dati iniziali
    }
    return [createDefaultPalace(INITIAL_ITEMS, 'Mind Palace #1')];
  });

  const [activePalaceId, setActivePalaceId] = useState(() => {
    try {
      const savedPalaces = localStorage.getItem(STORAGE_KEY_PALACES);
      if (savedPalaces) {
        const parsed = JSON.parse(savedPalaces);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.id) {
          return parsed[0].id;
        }
      }
    } catch {
      // Ignore
    }
    return null;
  });

  // Assicura che activePalaceId punti sempre a un palazzo valido
  const currentPalace = useMemo(() => {
    if (palaces.length === 0) return null;
    return palaces.find((p) => p.id === activePalaceId) || palaces[0];
  }, [palaces, activePalaceId]);

  useEffect(() => {
    if (currentPalace && currentPalace.id !== activePalaceId) {
      setActivePalaceId(currentPalace.id);
    }
  }, [currentPalace, activePalaceId]);

  const items = currentPalace?.items || [];

  const updateCurrentPalaceItems = (updater) => {
    if (!currentPalace) return;
    setPalaces((prev) =>
      prev.map((p) => {
        if (p.id !== currentPalace.id) return p;
        const nextItems =
          typeof updater === 'function' ? updater(p.items) : updater;
        return { ...p, items: nextItems };
      })
    );
  };

  // Stati per creazione / rinomina / eliminazione Mind Palace
  const [isCreatingPalace, setIsCreatingPalace] = useState(false);
  const [newPalaceName, setNewPalaceName] = useState('');
  const [isRenamingPalace, setIsRenamingPalace] = useState(false);
  const [renamePalaceValue, setRenamePalaceValue] = useState('');

  // Stati aggiunta e modifica parole
  const [frenchInput, setFrenchInput] = useState('');
  const [meaningInput, setMeaningInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [sceneChangeInput, setSceneChangeInput] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editFrench, setEditFrench] = useState('');
  const [editMeaning, setEditMeaning] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editSceneChange, setEditSceneChange] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [importMode, setImportMode] = useState('append'); // 'append' | 'replace'
  const [toast, setToast] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PALACES, JSON.stringify(palaces));
    } catch {
      // Ignora errori storage
    }
  }, [palaces]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
  };

  const numberedItems = useMemo(
    () =>
      items.map((item, idx) => ({
        ...item,
        number: idx + 1
      })),
    [items]
  );

  // Controllo duplicati in tempo reale (aggiunta nuova parola)
  const duplicateMatch = useMemo(() => {
    const key = stripAccentsSpeech(frenchInput);
    if (!key) return null;
    return (
      numberedItems.find((it) => stripAccentsSpeech(it.french) === key) || null
    );
  }, [frenchInput, numberedItems]);

  // Controllo duplicati in tempo reale (modifica parola esistente)
  const editDuplicateMatch = useMemo(() => {
    if (!editingId) return null;
    const key = stripAccentsSpeech(editFrench);
    if (!key) return null;
    return (
      numberedItems.find(
        (it) => it.id !== editingId && stripAccentsSpeech(it.french) === key
      ) || null
    );
  }, [editingId, editFrench, numberedItems]);

  // --- STATO TEST IN ORDINE ---
  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition || null
      : null;

  const hasSpeechSynthesis =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [startFromNumber, setStartFromNumber] = useState(1);
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [turnState, setTurnState] = useState(null);
  const [resultsLog, setResultsLog] = useState([]);
  const [speechError, setSpeechError] = useState('');
  const [hintLevel, setHintLevel] = useState(0); // 0, 1, 2, 3 lettere
  const [showNoteHint, setShowNoteHint] = useState(false); // NUOVO: rivela nota

  const recognitionRef = useRef(null);
  const finalTranscriptRef = useRef('');
  const alternativesRef = useRef([]);

  // --- STATO RECITA A CATENA (RIPASSO) ---
  const [reciteStartNumber, setReciteStartNumber] = useState(1);
  const [reciteVoiceLang, setReciteVoiceLang] = useState('both'); // 'fr' | 'it' | 'both'
  const [reciteChainPalaces, setReciteChainPalaces] = useState(true);
  const [reciteStatus, setReciteStatus] = useState('idle'); // 'idle' | 'playing' | 'paused' | 'done'
  const [reciteQueue, setReciteQueue] = useState([]);
  const [reciteIdx, setReciteIdx] = useState(0);
  const [reciteSpokenLabel, setReciteSpokenLabel] = useState('');

  const reciteTimerRef = useRef(null);
  const reciteRunIdRef = useRef(0);
  const recitePausedRef = useRef(false);
  const reciteStateRef = useRef({
    queue: [],
    idx: 0,
    voiceLang: 'both'
  });

  useEffect(() => {
    reciteStateRef.current = {
      queue: reciteQueue,
      idx: reciteIdx,
      voiceLang: reciteVoiceLang
    };
  }, [reciteQueue, reciteIdx, reciteVoiceLang]);

  const clearReciteTimer = () => {
    if (reciteTimerRef.current) {
      clearTimeout(reciteTimerRef.current);
      reciteTimerRef.current = null;
    }
  };

  const stopSpeaking = () => {
    if (hasSpeechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignora errori TTS
      }
    }
    setIsSpeaking(false);
  };

  const speakWithLang = (text, langCode = 'fr-FR', rate = 1) => {
    return new Promise((resolve) => {
      const clean = String(text || '').trim();
      if (!clean || !hasSpeechSynthesis) {
        resolve(false);
        return;
      }

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignora
      }

      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = langCode;
      utterance.rate = rate;

      const voices = window.speechSynthesis.getVoices();
      const prefix = String(langCode || '').toLowerCase().slice(0, 2);
      const matchedVoice = voices.find((v) =>
        String(v.lang || '').toLowerCase().startsWith(prefix)
      );
      if (matchedVoice) utterance.voice = matchedVoice;

      let settled = false;
      const done = (ok = true) => {
        if (settled) return;
        settled = true;
        setIsSpeaking(false);
        resolve(ok);
      };

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => done(true);
      utterance.onerror = () => done(false);

      // Fallback di sicurezza se onend non viene emesso in alcuni browser
      const fallbackMs = Math.max(2500, clean.length * 110 + 1500);
      const safetyTimeout = setTimeout(() => done(true), fallbackMs);

      const originalDone = done;
      utterance.onend = () => {
        clearTimeout(safetyTimeout);
        originalDone(true);
      };
      utterance.onerror = () => {
        clearTimeout(safetyTimeout);
        originalDone(false);
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        clearTimeout(safetyTimeout);
        originalDone(false);
      }
    });
  };

  const speakFrench = (text, rate = 1) => {
    const clean = String(text || '').trim();
    if (!clean || !hasSpeechSynthesis) {
      setSpeechError('Sintesi vocale non supportata in questo browser.');
      return;
    }
    speakWithLang(clean, 'fr-FR', rate);
  };

  const stopReciteChain = (nextStatus = 'idle') => {
    reciteRunIdRef.current += 1;
    recitePausedRef.current = false;
    clearReciteTimer();
    stopSpeaking();
    setReciteStatus(nextStatus);
  };

  const buildReciteQueue = (startPalaceId, fromNum, chainNextPalaces) => {
    if (palaces.length === 0) return [];
    const startIdx = Math.max(
      0,
      palaces.findIndex((p) => p.id === startPalaceId)
    );
    const orderedPalaces = chainNextPalaces
      ? [...palaces.slice(startIdx), ...palaces.slice(0, startIdx)]
      : [palaces[startIdx]];

    const built = [];
    orderedPalaces.forEach((palace, pOffset) => {
      const pItems = Array.isArray(palace.items) ? palace.items : [];
      const sliceStart =
        pOffset === 0
          ? Math.max(
              0,
              Math.min((Number(fromNum) || 1) - 1, Math.max(0, pItems.length - 1))
            )
          : 0;
      pItems.slice(sliceStart).forEach((item, idx) => {
        built.push({
          ...item,
          number: sliceStart + idx + 1,
          palaceId: palace.id,
          palaceName: palace.name,
          sceneChange: Boolean(item.sceneChange)
        });
      });
    });
    return built;
  };

  const runReciteStep = async (runId, queueList, stepIndex, langMode) => {
    if (reciteRunIdRef.current !== runId || recitePausedRef.current) return;

    if (!Array.isArray(queueList) || stepIndex >= queueList.length) {
      setReciteStatus('done');
      setReciteSpokenLabel('Ripasso a catena completato.');
      return;
    }

    const entry = queueList[stepIndex];
    setReciteIdx(stepIndex);

    // Se cambia Mind Palace rispetto al passo precedente, aggiorna anche il palazzo attivo visibile
    if (entry.palaceId && entry.palaceId !== activePalaceId) {
      setActivePalaceId(entry.palaceId);
    }

    if (langMode === 'fr') {
      setReciteSpokenLabel(`Francese: ${entry.french}`);
      await speakWithLang(entry.french, 'fr-FR', 0.96);
    } else if (langMode === 'it') {
      const textToReadIt = entry.meaning || entry.french;
      setReciteSpokenLabel(`Italiano: ${textToReadIt}`);
      await speakWithLang(textToReadIt, 'it-IT', 1.0);
    } else {
      // Entrambe: prima francese, poi italiano
      setReciteSpokenLabel(`Francese: ${entry.french}`);
      await speakWithLang(entry.french, 'fr-FR', 0.96);
      if (reciteRunIdRef.current !== runId || recitePausedRef.current) return;

      await new Promise((res) => {
        reciteTimerRef.current = setTimeout(res, 450);
      });
      if (reciteRunIdRef.current !== runId || recitePausedRef.current) return;

      const textToReadIt = entry.meaning || entry.french;
      setReciteSpokenLabel(`Italiano: ${textToReadIt}`);
      await speakWithLang(textToReadIt, 'it-IT', 1.0);
    }

    if (reciteRunIdRef.current !== runId || recitePausedRef.current) return;

    const pauseMs = entry.sceneChange ? 1300 : 850;
    reciteTimerRef.current = setTimeout(() => {
      runReciteStep(runId, queueList, stepIndex + 1, langMode);
    }, pauseMs);
  };

  const startReciteChain = (fromNum = reciteStartNumber) => {
    stopListening();
    stopReciteChain('idle');

    if (!hasSpeechSynthesis) {
      setSpeechError('Sintesi vocale non supportata in questo browser.');
      return;
    }

    const builtQueue = buildReciteQueue(
      currentPalace?.id,
      fromNum,
      reciteChainPalaces
    );

    if (builtQueue.length === 0) {
      showToast('Nessuna parola disponibile per il ripasso a catena.', 'error');
      return;
    }

    const runId = reciteRunIdRef.current + 1;
    reciteRunIdRef.current = runId;
    recitePausedRef.current = false;

    setReciteQueue(builtQueue);
    setReciteIdx(0);
    setReciteStatus('playing');
    runReciteStep(runId, builtQueue, 0, reciteVoiceLang);
  };

  const handlePauseOrResumeRecite = () => {
    if (reciteStatus === 'playing') {
      recitePausedRef.current = true;
      clearReciteTimer();
      stopSpeaking();
      setReciteStatus('paused');
    } else if (reciteStatus === 'paused') {
      const runId = reciteRunIdRef.current + 1;
      reciteRunIdRef.current = runId;
      recitePausedRef.current = false;
      setReciteStatus('playing');
      runReciteStep(
        runId,
        reciteStateRef.current.queue,
        reciteStateRef.current.idx,
        reciteStateRef.current.voiceLang
      );
    }
  };

  // Gestione Mind Palaces
  const handleCreatePalace = (e) => {
    e.preventDefault();
    const cleanName = newPalaceName.trim() || `Mind Palace #${palaces.length + 1}`;
    const created = createDefaultPalace([], cleanName);
    setPalaces((prev) => [...prev, created]);
    setActivePalaceId(created.id);
    setNewPalaceName('');
    setIsCreatingPalace(false);
    cancelEditingWord();
    stopReciteChain('idle');
    setStartFromNumber(1);
    setReciteStartNumber(1);
    setQueue([]);
    setCurrentIndex(0);
    setResultsLog([]);
    setTurnState(null);
    setHintLevel(0);
    setShowNoteHint(false);
    showToast(`Creato nuovo Mind Palace: "${cleanName}"`, 'success');
  };

  const handleSelectPalace = (palaceId) => {
    if (palaceId === currentPalace?.id) return;
    stopListening();
    stopReciteChain('idle');
    cancelEditingWord();
    setActivePalaceId(palaceId);
    setStartFromNumber(1);
    setReciteStartNumber(1);
    setQueue([]);
    setCurrentIndex(0);
    setResultsLog([]);
    setTurnState(null);
    setHintLevel(0);
    setShowNoteHint(false);
    setSearchQuery('');
  };

  const startRenamingPalace = () => {
    if (!currentPalace) return;
    setRenamePalaceValue(currentPalace.name);
    setIsRenamingPalace(true);
  };

  const handleSaveRenamePalace = (e) => {
    e.preventDefault();
    if (!currentPalace) return;
    const clean = renamePalaceValue.trim();
    if (!clean) {
      showToast('Il nome del Mind Palace non può essere vuoto.', 'error');
      return;
    }
    setPalaces((prev) =>
      prev.map((p) => (p.id === currentPalace.id ? { ...p, name: clean } : p))
    );
    setIsRenamingPalace(false);
    showToast(`Mind Palace rinominato in "${clean}"`, 'success');
  };

  const handleDeleteCurrentPalace = () => {
    if (!currentPalace) return;
    if (palaces.length <= 1) {
      showToast('Devi mantenere almeno un Mind Palace.', 'error');
      return;
    }
    const deletedName = currentPalace.name;
    const remaining = palaces.filter((p) => p.id !== currentPalace.id);
    stopReciteChain('idle');
    setPalaces(remaining);
    setActivePalaceId(remaining[0].id);
    setStartFromNumber(1);
    setReciteStartNumber(1);
    setQueue([]);
    setCurrentIndex(0);
    setResultsLog([]);
    setTurnState(null);
    setHintLevel(0);
    setShowNoteHint(false);
    showToast(`Eliminato "${deletedName}".`, 'info');
  };

  const handleAddWord = (e) => {
    e.preventDefault();
    const fr = frenchInput.trim();
    const it = meaningInput.trim();
    const nt = noteInput.trim();

    if (!fr || !it) {
      showToast('Inserisci sia la parola/concetto in francese sia il significato.', 'error');
      return;
    }

    // BLOCCO ANTI-DUPLICATI
    const frKey = stripAccentsSpeech(fr);
    const existing = numberedItems.find(
      (item) => stripAccentsSpeech(item.french) === frKey
    );
    if (existing) {
      showToast(
        `Impossibile inserire: "${fr}" è già presente nella lista come #${existing.number}!`,
        'error'
      );
      return;
    }

    const nextNumber = items.length + 1;
    const newItem = {
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      french: fr,
      meaning: it,
      note: nt,
      sceneChange: Boolean(sceneChangeInput),
      createdAt: Date.now()
    };

    updateCurrentPalaceItems((prev) => [...prev, newItem]);
    setFrenchInput('');
    setMeaningInput('');
    setNoteInput('');
    setSceneChangeInput(false);
    showToast(
      `Aggiunta parola #${nextNumber} in "${currentPalace?.name}": "${fr}"`,
      'success'
    );
  };

  const startEditingWord = (item) => {
    setEditingId(item.id);
    setEditFrench(item.french);
    setEditMeaning(item.meaning);
    setEditNote(item.note || '');
    setEditSceneChange(Boolean(item.sceneChange));
  };

  const cancelEditingWord = () => {
    setEditingId(null);
    setEditFrench('');
    setEditMeaning('');
    setEditNote('');
    setEditSceneChange(false);
  };

  const handleSaveEditedWord = (e, id, number) => {
    e.preventDefault();
    const fr = editFrench.trim();
    const it = editMeaning.trim();
    const nt = editNote.trim();

    if (!fr || !it) {
      showToast('Parola e significato non possono essere vuoti.', 'error');
      return;
    }

    // BLOCCO ANTI-DUPLICATI IN MODIFICA
    const frKey = stripAccentsSpeech(fr);
    const existing = numberedItems.find(
      (item) => item.id !== id && stripAccentsSpeech(item.french) === frKey
    );
    if (existing) {
      showToast(
        `Impossibile salvare: "${fr}" è già presente nella lista come #${existing.number}!`,
        'error'
      );
      return;
    }

    updateCurrentPalaceItems((prev) =>
      prev.map((row) =>
        row.id === id
          ? {
              ...row,
              french: fr,
              meaning: it,
              note: nt,
              sceneChange: Boolean(editSceneChange)
            }
          : row
      )
    );
    cancelEditingWord();
    showToast(`Parola #${number} aggiornata!`, 'success');
  };

  const handleDeleteWord = (id) => {
    if (editingId === id) cancelEditingWord();
    updateCurrentPalaceItems((prev) => prev.filter((item) => item.id !== id));
    showToast('Parola eliminata e numerazione aggiornata.', 'info');
  };

  const handleReverseList = () => {
    if (items.length <= 1) return;
    cancelEditingWord();
    updateCurrentPalaceItems((prev) => [...prev].reverse());
    setQueue([]);
    setCurrentIndex(0);
    setResultsLog([]);
    setTurnState(null);
    setHintLevel(0);
    setShowNoteHint(false);
    showToast('Ordine della lista invertito (#1 ↔ ultimo)!', 'success');
  };

  const handleClearList = () => {
    cancelEditingWord();
    updateCurrentPalaceItems([]);
    setQueue([]);
    setCurrentIndex(0);
    setResultsLog([]);
    setTurnState(null);
    setHintLevel(0);
    setShowNoteHint(false);
    showToast('Lista del Mind Palace svuotata.', 'info');
  };

  const triggerImport = (mode) => {
    setImportMode(mode);
    fileInputRef.current?.click();
  };

  const handleImportJson = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const rawItems = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.items)
          ? parsed.items
          : null;

        if (!rawItems) {
          showToast('Formato JSON non valido: atteso un array o { "items": [...] }.', 'error');
          return;
        }

        const sanitized = rawItems
          .map((row, idx) => ({
            id:
              typeof row?.id === 'string' && row.id.trim()
                ? row.id.trim()
                : `imp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            french: String(row?.french || row?.word || '').trim(),
            meaning: String(row?.meaning || '').trim(),
            note: String(row?.note || '').trim(),
            sceneChange: Boolean(row?.sceneChange),
            createdAt: typeof row?.createdAt === 'number' ? row.createdAt : Date.now() + idx
          }))
          .filter((row) => row.french && row.meaning);

        if (sanitized.length === 0) {
          showToast('Nessuna parola valida trovata nel file JSON.', 'error');
          return;
        }

        if (importMode === 'replace') {
          cancelEditingWord();
          updateCurrentPalaceItems(sanitized);
          setQueue([]);
          setCurrentIndex(0);
          setResultsLog([]);
          setTurnState(null);
          setHintLevel(0);
          setShowNoteHint(false);
          showToast(
            `Lista di "${currentPalace?.name}" sostituita con ${sanitized.length} parole!`,
            'success'
          );
          return;
        }

        updateCurrentPalaceItems((prev) => {
          const existingKeys = new Set(
            prev.map((x) => stripAccentsSpeech(x.french))
          );
          const uniqueNew = sanitized.filter((x) => {
            const key = stripAccentsSpeech(x.french);
            if (!key || existingKeys.has(key)) return false;
            existingKeys.add(key);
            return true;
          });

          showToast(
            uniqueNew.length > 0
              ? `Importate ${uniqueNew.length} parole in coda (fino a #${prev.length + uniqueNew.length})!`
              : 'Tutte le parole del JSON erano già presenti.',
            uniqueNew.length > 0 ? 'success' : 'info'
          );

          return [...prev, ...uniqueNew];
        });
      } catch {
        showToast('Errore nella lettura del file JSON.', 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleExportJson = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: 'Atelier Français - Mind Palace & Memoria Numerata',
        palaceName: currentPalace?.name || 'Mind Palace',
        items: numberedItems.map((it) => ({
          id: it.id,
          number: it.number,
          french: it.french,
          meaning: it.meaning,
          note: it.note || '',
          sceneChange: Boolean(it.sceneChange)
        }))
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const slug = normalizeSpeech(currentPalace?.name || 'mind-palace').replace(/\s+/g, '-');
      link.download = `vocabolario-${slug || 'francese'}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('File JSON scaricato!', 'success');
    } catch {
      showToast('Errore durante il download del JSON.', 'error');
    }
  };

  const filteredItems = useMemo(() => {
    const q = normalizeSpeech(searchQuery);
    if (!q) return numberedItems;
    return numberedItems.filter(
      (item) =>
        String(item.number) === q ||
        `#${item.number}` === q ||
        normalizeSpeech(item.french).includes(q) ||
        normalizeSpeech(item.meaning).includes(q) ||
        normalizeSpeech(item.note).includes(q)
    );
  }, [numberedItems, searchQuery]);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignora errori stop
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimTranscript('');
  };

  const startOrderedSession = (fromNum = startFromNumber, customPool = null) => {
    stopListening();
    stopReciteChain('idle');

    if (Array.isArray(customPool)) {
      const orderedMissed = [...customPool].sort((a, b) => a.number - b.number);
      setQueue(orderedMissed);
      setCurrentIndex(0);
      setLiveTranscript('');
      setInterimTranscript('');
      setTypedAnswer('');
      setTurnState(null);
      setResultsLog([]);
      setSpeechError('');
      setHintLevel(0);
      setShowNoteHint(false);
      return;
    }

    if (numberedItems.length === 0) {
      setQueue([]);
      setCurrentIndex(0);
      setResultsLog([]);
      setTurnState(null);
      setHintLevel(0);
      setShowNoteHint(false);
      return;
    }

    const safeStart = Math.max(1, Math.min(Number(fromNum) || 1, numberedItems.length));
    const orderedSlice = numberedItems.slice(safeStart - 1);

    setQueue(orderedSlice);
    setCurrentIndex(0);
    setLiveTranscript('');
    setInterimTranscript('');
    setTypedAnswer('');
    setTurnState(null);
    setResultsLog([]);
    setSpeechError('');
    setHintLevel(0);
    setShowNoteHint(false);
  };

  useEffect(() => {
    if (
      activeTab === 'test' &&
      numberedItems.length > 0 &&
      queue.length === 0 &&
      resultsLog.length === 0
    ) {
      startOrderedSession(startFromNumber);
    }
    return () => {
      stopListening();
      stopReciteChain('idle');
    };
  }, [activeTab, currentPalace?.id, numberedItems.length]);

  const currentItem =
    queue.length > 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const isCompleted = queue.length > 0 && currentIndex >= queue.length;

  const maxHintLevel = Math.min(3, String(currentItem?.french || '').trim().length);
  const currentHintText = getLetterHint(currentItem?.french, hintLevel);
  const hasCurrentNote = Boolean(String(currentItem?.note || '').trim());

  const handleShowNextHint = () => {
    if (!currentItem || turnState?.status === 'resolved') return;
    setHintLevel((prev) => Math.min(prev + 1, maxHintLevel));
  };

  const handleToggleNoteHint = () => {
    if (!currentItem || turnState?.status === 'resolved' || !hasCurrentNote) return;
    setShowNoteHint(true);
  };

  const recordFinalResult = (passed, mode, spoken, failedAttempts, revealed = false) => {
    if (!currentItem) return;
    const safeFailed = Math.max(0, Number(failedAttempts) || 0);
    const entry = {
      id: `${currentItem.id}_${currentItem.number}_${Date.now()}`,
      item: currentItem,
      number: currentItem.number,
      mode,
      spoken:
        spoken ||
        (revealed
          ? '(parola rivelata)'
          : mode === 'text'
          ? '(nessun testo inserito)'
          : '(nessun audio rilevato)'),
      expected: currentItem.french,
      meaning: currentItem.meaning,
      sceneChange: Boolean(currentItem.sceneChange),
      failedAttempts: safeFailed,
      passed,
      revealed
    };

    setTurnState({
      status: 'resolved',
      passed,
      mode,
      spoken: entry.spoken,
      failedAttempts: safeFailed,
      revealed
    });
    setResultsLog((prev) => [...prev, entry]);
  };

  const evaluateAnswer = (rawInput, mode = 'voice', extraAlternatives = []) => {
    if (!currentItem || turnState?.status === 'resolved') return;

    const cleanMain = String(rawInput || '').trim();
    const candidates =
      mode === 'voice'
        ? Array.from(new Set([cleanMain, ...extraAlternatives].filter(Boolean)))
        : [cleanMain];

    const passed = isSpokenMatch(candidates, currentItem.french, mode === 'text');
    const spokenLabel =
      cleanMain ||
      (mode === 'text' ? '(nessun testo inserito)' : '(nessun audio rilevato)');

    const prevFailed =
      turnState?.status === 'retry' || turnState?.status === 'retry_pending'
        ? turnState.failedAttempts
        : 0;

    if (passed) {
      recordFinalResult(true, mode, spokenLabel, prevFailed, false);
    } else {
      const nextFailed = prevFailed + 1;
      setTurnState({
        status: 'retry',
        mode,
        spoken: spokenLabel,
        failedAttempts: nextFailed
      });
    }
  };

  const handleRetryAttempt = () => {
    stopListening();
    stopSpeaking();
    const prevFailed =
      turnState?.status === 'retry' || turnState?.status === 'retry_pending'
        ? turnState.failedAttempts
        : 0;
    setTurnState(
      prevFailed > 0 ? { status: 'retry_pending', failedAttempts: prevFailed } : null
    );
    setLiveTranscript('');
    setInterimTranscript('');
    setTypedAnswer('');
    setSpeechError('');
  };

  const handleRevealWord = () => {
    if (!currentItem) return;
    stopListening();
    stopSpeaking();
    const prevFailed =
      turnState?.status === 'retry' || turnState?.status === 'retry_pending'
        ? turnState.failedAttempts
        : 0;
    const spokenSoFar = turnState?.spoken || typedAnswer.trim() || '(parola rivelata)';
    const modeSoFar = turnState?.mode || (typedAnswer.trim() ? 'text' : 'voice');
    recordFinalResult(false, modeSoFar, spokenSoFar, prevFailed, true);
  };

  const handleTypedSubmit = (e) => {
    e.preventDefault();
    if (!currentItem || turnState?.status === 'resolved') return;
    stopListening();
    stopSpeaking();
    evaluateAnswer(typedAnswer, 'text');
  };

  const startListening = () => {
    setSpeechError('');
    if (!SpeechRecognitionCtor) {
      setSpeechError(
        'Il tuo browser non supporta il riconoscimento vocale. Puoi comunque scrivere la parola qui sotto!'
      );
      return;
    }
    if (!currentItem || turnState?.status === 'resolved') return;

    stopReciteChain('idle');
    stopListening();
    finalTranscriptRef.current = '';
    alternativesRef.current = [];
    setLiveTranscript('');
    setInterimTranscript('');

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'fr-FR';
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    recognition.continuous = false;

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      let finalText = finalTranscriptRef.current;
      let interimText = '';
      const collectedAlts = new Set(alternativesRef.current);

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';

        for (let j = 0; j < res.length; j++) {
          const alt = String(res[j]?.transcript || '').trim();
          if (alt) collectedAlts.add(alt);
        }

        if (res.isFinal) {
          finalText = `${finalText} ${transcript}`.trim();
          finalTranscriptRef.current = finalText;
        } else {
          interimText = `${interimText} ${transcript}`.trim();
        }
      }

      alternativesRef.current = Array.from(collectedAlts);
      setLiveTranscript(finalText);
      setInterimTranscript(interimText);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed') {
        setSpeechError(
          'Permesso microfono negato. Abilita il microfono oppure scrivi la risposta.'
        );
      } else if (event.error === 'no-speech') {
        setSpeechError('Non ho sentito nulla. Riprova al microfono oppure scrivi la parola.');
      } else {
        setSpeechError(`Errore microfono: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
      const captured = (finalTranscriptRef.current || interimTranscript).trim();
      if (captured) {
        evaluateAnswer(captured, 'voice', alternativesRef.current);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setSpeechError('Impossibile avviare il riconoscimento vocale.');
    }
  };

  const handleMarkTurnAsPassed = () => {
    if (!turnState || turnState.status !== 'resolved' || turnState.passed) return;
    setTurnState((prev) => ({ ...prev, passed: true, revealed: false }));
    setResultsLog((prev) =>
      prev.map((row, idx) =>
        idx === prev.length - 1 ? { ...row, passed: true, revealed: false } : row
      )
    );
  };

  const handleNextWord = () => {
    stopListening();
    stopSpeaking();
    setTurnState(null);
    setLiveTranscript('');
    setInterimTranscript('');
    setTypedAnswer('');
    setSpeechError('');
    setHintLevel(0);
    setShowNoteHint(false);
    setCurrentIndex((prev) => prev + 1);
  };

  const takenItems = resultsLog.filter((r) => r.passed);
  const missedItems = resultsLog.filter((r) => !r.passed);
  const totalFailedAttemptsInSession = resultsLog.reduce(
    (sum, r) => sum + (Number(r.failedAttempts) || 0),
    0
  );

  const isResolved = turnState?.status === 'resolved';
  const isRetry = turnState?.status === 'retry';
  const isRetryPending = turnState?.status === 'retry_pending';
  const hasSceneChangeFlag = Boolean(currentItem?.sceneChange);

  const numberCardStyle =
    !turnState || isRetryPending
      ? 'bg-indigo-50/80 border-indigo-200 text-slate-900'
      : isRetry
      ? 'bg-rose-50 border-rose-300 text-rose-950'
      : turnState.passed && hasSceneChangeFlag
      ? 'bg-gradient-to-br from-amber-100 via-orange-100 to-purple-100 border-amber-500 text-amber-950 shadow-md ring-2 ring-amber-300/70'
      : turnState.passed
      ? 'bg-emerald-100 border-emerald-400 text-emerald-950'
      : 'bg-rose-100 border-rose-400 text-rose-950';

  const activeReciteEntry =
    reciteQueue.length > 0 && reciteIdx < reciteQueue.length
      ? reciteQueue[reciteIdx]
      : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportJson}
        className="hidden"
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold ${
              toast.type === 'error'
                ? 'bg-red-600 text-white border-red-700'
                : toast.type === 'success'
                ? 'bg-emerald-600 text-white border-emerald-700'
                : 'bg-slate-900 text-white border-slate-800'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                <Landmark size={20} />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  Atelier Français — Mind Palace
                </h1>
                <p className="text-xs text-slate-500">
                  {currentPalace?.name} · Lista ordinata (1 → {items.length})
                </p>
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  stopReciteChain('idle');
                  setActiveTab('test');
                  if (numberedItems.length > 0 && queue.length === 0) {
                    startOrderedSession(startFromNumber);
                  }
                }}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all ${
                  activeTab === 'test'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Mic size={16} />
                <span>Test Ordinato</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopListening();
                  setActiveTab('recite');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all ${
                  activeTab === 'recite'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Volume2 size={16} />
                <span>Ripasso a Catena</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopListening();
                  stopReciteChain('idle');
                  setActiveTab('list');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all ${
                  activeTab === 'list'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen size={16} />
                <span>Lista Numerata ({items.length})</span>
              </button>
            </nav>
          </div>

          {/* BARRA SELETTORE MIND PALACES */}
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                <Landmark size={13} className="text-indigo-500" />
                <span>Mind Palaces:</span>
              </span>

              {palaces.map((palace) => {
                const isSelected = palace.id === currentPalace?.id;
                return (
                  <button
                    key={palace.id}
                    type="button"
                    onClick={() => handleSelectPalace(palace.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span>{palace.name}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-extrabold ${
                        isSelected
                          ? 'bg-indigo-500 text-white'
                          : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {palace.items.length}
                    </span>
                  </button>
                );
              })}

              {!isCreatingPalace ? (
                <button
                  type="button"
                  onClick={() => {
                    setNewPalaceName('');
                    setIsCreatingPalace(true);
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 border border-dashed border-indigo-300 bg-indigo-50/60 hover:bg-indigo-100 text-indigo-700 transition-colors"
                >
                  <Plus size={14} />
                  <span>Nuovo Mind Palace</span>
                </button>
              ) : (
                <form
                  onSubmit={handleCreatePalace}
                  className="flex items-center gap-1.5 bg-indigo-50 p-1 rounded-xl border border-indigo-200"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newPalaceName}
                    onChange={(e) => setNewPalaceName(e.target.value)}
                    placeholder={`Es. Villa al mare, Palazzo #${palaces.length + 1}...`}
                    className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-indigo-500 w-44 sm:w-52"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    Crea
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCreatingPalace(false)}
                    className="p-1 rounded-lg text-slate-500 hover:bg-slate-200"
                    title="Annulla"
                  >
                    <X size={14} />
                  </button>
                </form>
              )}
            </div>

            {/* Azioni rapide sul Mind Palace attivo */}
            {currentPalace && (
              <div className="flex items-center gap-1.5">
                {!isRenamingPalace ? (
                  <>
                    <button
                      type="button"
                      onClick={startRenamingPalace}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-indigo-700 hover:bg-slate-100 inline-flex items-center gap-1"
                      title="Rinomina Mind Palace"
                    >
                      <Pencil size={12} />
                      <span>Rinomina</span>
                    </button>
                    {palaces.length > 1 && (
                      <button
                        type="button"
                        onClick={handleDeleteCurrentPalace}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1"
                        title="Elimina questo Mind Palace"
                      >
                        <Trash2 size={12} />
                        <span>Elimina palazzo</span>
                      </button>
                    )}
                  </>
                ) : (
                  <form
                    onSubmit={handleSaveRenamePalace}
                    className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={renamePalaceValue}
                      onChange={(e) => setRenamePalaceValue(e.target.value)}
                      className="px-2 py-0.5 rounded bg-white border border-slate-300 text-xs font-bold text-slate-900 w-36"
                    />
                    <button
                      type="submit"
                      className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[11px] font-bold"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRenamingPalace(false)}
                      className="p-0.5 text-slate-500 hover:text-slate-800"
                    >
                      <X size={13} />
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-7">
        {/* ================= SCHEDA 1: TEST IN ORDINE ================= */}
        {activeTab === 'test' && (
          <div className="max-w-2xl mx-auto space-y-4">
            {numberedItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
                <p className="text-slate-600 font-medium">
                  Il Mind Palace <strong>&quot;{currentPalace?.name}&quot;</strong> è vuoto.
                  Aggiungi parole o importa un JSON per iniziare.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => triggerImport('replace')}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold inline-flex items-center gap-2"
                  >
                    <Upload size={16} />
                    <span>Importa JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('list')}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
                  >
                    Aggiungi parole
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <span className="inline-block text-[11px] font-extrabold uppercase tracking-widest text-indigo-600">
                      {currentPalace?.name} · Voce o Scritto
                    </span>
                    <h2 className="text-xl font-black text-slate-900">
                      Indovina la parola del numero
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-bold text-slate-600">
                      Parti dal #
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={numberedItems.length}
                      value={startFromNumber}
                      onChange={(e) => {
                        const val = Math.max(
                          1,
                          Math.min(Number(e.target.value) || 1, numberedItems.length)
                        );
                        setStartFromNumber(val);
                      }}
                      className="w-16 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-extrabold text-center text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => startOrderedSession(startFromNumber)}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <RotateCcw size={13} />
                      <span>Avvia</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReciteStartNumber(startFromNumber);
                        setActiveTab('recite');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1"
                    >
                      <Volume2 size={13} />
                      <span>Ripasso a catena</span>
                    </button>
                  </div>
                </div>

                {!isCompleted && currentItem && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-800">
                        Progresso: {currentIndex + 1} / {queue.length}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                          Prese: {takenItems.length}
                        </span>
                        <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-800">
                          Non prese: {missedItems.length}
                        </span>
                      </div>
                    </div>

                    {/* RIQUADRO CON SOLO IL NUMERO */}
                    <div
                      className={`text-center py-7 px-5 rounded-2xl border-2 transition-all space-y-2 ${numberCardStyle}`}
                    >
                      <span className="inline-block text-[11px] font-extrabold uppercase tracking-widest opacity-80">
                        {isRetry
                          ? `${formatFailedAttemptsLabel(turnState.failedAttempts)} · Riprova o rivela`
                          : isRetryPending
                          ? `Già ${formatFailedAttemptsLabel(turnState.failedAttempts)} · Riprova`
                          : !isResolved
                          ? 'Dì a voce oppure scrivi la parola numero'
                          : turnState.passed && hasSceneChangeFlag
                          ? `Presa (${formatFailedAttemptsLabel(turnState.failedAttempts)}) · Cambio Scena`
                          : turnState.passed
                          ? `Presa (${formatFailedAttemptsLabel(turnState.failedAttempts)}) · Verde`
                          : `Non presa (${formatFailedAttemptsLabel(turnState.failedAttempts)}) · Rosso`}
                      </span>

                      <div className="text-5xl sm:text-6xl font-black tracking-tight">
                        #{currentItem.number}
                      </div>

                      {!isResolved ? (
                        <div className="pt-1 space-y-2.5 flex flex-col items-center">
                          <p className="text-xs font-semibold opacity-75">
                            {isRetry
                              ? 'La parola resta nascosta: riprova ora oppure clicca "Rivela parola".'
                              : 'La parola è nascosta: pronunciala al microfono o scrivila qui sotto!'}
                          </p>

                          {hintLevel > 0 && currentHintText && (
                            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-950 text-sm font-black tracking-wide">
                              <Lightbulb size={15} className="text-amber-600 shrink-0" />
                              <span>Suggerimento ({hintLevel}/{maxHintLevel}):</span>
                              <span className="font-mono text-base tracking-widest">
                                {currentHintText}
                              </span>
                            </div>
                          )}

                          {showNoteHint && hasCurrentNote && (
                            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-100 border border-sky-300 text-sky-950 text-xs sm:text-sm font-bold max-w-full">
                              <StickyNote size={15} className="text-sky-600 shrink-0" />
                              <span className="break-words whitespace-pre-wrap text-left">
                                Nota: {currentItem.note}
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="pt-3 mt-3 border-t border-black/10 space-y-2">
                          {hasSceneChangeFlag && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500 text-white text-xs font-black uppercase tracking-wide shadow-xs">
                              <Sparkles size={14} />
                              <span>Attenzione: la prossima cambia scena mentale!</span>
                            </div>
                          )}
                          <div className="text-xl sm:text-2xl font-black break-words whitespace-pre-wrap">
                            {currentItem.french}
                          </div>
                          <div className="text-xs sm:text-sm font-semibold opacity-85 break-words whitespace-pre-wrap">
                            {currentItem.meaning}
                          </div>
                          {currentItem.note && (
                            <div className="text-xs italic opacity-75">
                              Nota: {currentItem.note}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {speechError && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
                        {speechError}
                      </div>
                    )}

                    {/* STATO 1: IN ATTESA DI RISPOSTA */}
                    {!isRetry && !isResolved && (
                      <div className="space-y-4">
                        <form onSubmit={handleTypedSubmit} className="space-y-2">
                          <label className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                            <Keyboard size={14} className="text-indigo-600" />
                            <span>Scrivi la parola #{currentItem.number}</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={typedAnswer}
                              onChange={(e) => setTypedAnswer(e.target.value)}
                              placeholder="Digita la parola in francese e premi Invio..."
                              className="flex-1 px-3.5 py-3 rounded-xl border border-slate-300 bg-slate-50/70 text-slate-900 text-sm font-semibold focus:outline-none focus:bg-white focus:border-indigo-500"
                            />
                            <button
                              type="submit"
                              disabled={!typedAnswer.trim()}
                              className="px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-sm transition-colors shrink-0"
                            >
                              Verifica
                            </button>
                          </div>
                        </form>

                        <div className="relative flex items-center justify-center">
                          <div className="border-t border-slate-200 w-full" />
                          <span className="bg-white px-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                            oppure a voce
                          </span>
                          <div className="border-t border-slate-200 w-full" />
                        </div>

                        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                            Cosa ha sentito il microfono
                          </div>
                          <div className="min-h-[24px] text-sm font-bold text-slate-900">
                            {liveTranscript || interimTranscript ? (
                              <>
                                <span>{liveTranscript}</span>
                                {interimTranscript && (
                                  <span className="text-slate-400 italic ml-1">
                                    {interimTranscript}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-400 font-medium text-xs">
                                Premi &quot;Parla al microfono&quot; e pronuncia la #{currentItem.number}...
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {!isListening ? (
                            <button
                              type="button"
                              onClick={startListening}
                              className="flex-1 min-w-[180px] py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2"
                            >
                              <Mic size={18} />
                              <span>Parla al microfono</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const captured = (
                                  finalTranscriptRef.current || interimTranscript
                                ).trim();
                                stopListening();
                                evaluateAnswer(captured, 'voice', alternativesRef.current);
                              }}
                              className="flex-1 min-w-[180px] py-3.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center gap-2"
                            >
                              <MicOff size={18} />
                              <span>Ferma e verifica</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={handleShowNextHint}
                            disabled={hintLevel >= maxHintLevel}
                            className="py-3.5 px-3.5 rounded-xl bg-amber-100 hover:bg-amber-200 disabled:opacity-50 text-amber-900 border border-amber-300 font-bold text-sm inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Lightbulb size={16} />
                            <span>
                              {hintLevel === 0
                                ? 'Suggerisci'
                                : hintLevel >= maxHintLevel
                                ? `Suggerito (${maxHintLevel}/${maxHintLevel})`
                                : `Suggerisci (${hintLevel}/${maxHintLevel})`}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={handleToggleNoteHint}
                            disabled={!hasCurrentNote || showNoteHint}
                            title={
                              !hasCurrentNote
                                ? 'Nessuna nota salvata per questa parola'
                                : 'Mostra la nota come indizio'
                            }
                            className="py-3.5 px-3.5 rounded-xl bg-sky-100 hover:bg-sky-200 disabled:opacity-50 text-sky-900 border border-sky-300 font-bold text-sm inline-flex items-center gap-1.5 transition-colors"
                          >
                            <StickyNote size={16} />
                            <span>
                              {!hasCurrentNote
                                ? 'Nessuna nota'
                                : showNoteHint
                                ? 'Nota rivelata'
                                : 'Rivela nota'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={handleRevealWord}
                            className="py-3.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm inline-flex items-center gap-1.5"
                          >
                            <Eye size={16} />
                            <span>Rivela parola</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STATO 2: TENTATIVO NON RIUSCITO -> "RIPROVA", "SUGGERISCI", "RIVELA NOTA" E "RIVELA PAROLA" */}
                    {isRetry && (
                      <div className="space-y-4">
                        <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-950 space-y-1.5">
                          <div className="flex items-center gap-2 font-extrabold text-sm">
                            <XCircle className="text-rose-600" size={18} />
                            <span>
                              Tentativo non riuscito ({formatFailedAttemptsLabel(turnState.failedAttempts)})
                            </span>
                          </div>
                          <p className="text-xs">
                            {turnState.mode === 'text' ? 'Hai scritto' : 'Hai detto'}:{' '}
                            <strong>{turnState.spoken}</strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={handleRetryAttempt}
                            className="flex-1 min-w-[140px] py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2"
                          >
                            <RefreshCw size={17} />
                            <span>Riprova</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleShowNextHint}
                            disabled={hintLevel >= maxHintLevel}
                            className="py-3.5 px-3.5 rounded-xl bg-amber-100 hover:bg-amber-200 disabled:opacity-50 text-amber-900 border border-amber-300 font-bold text-sm inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Lightbulb size={17} />
                            <span>
                              {hintLevel === 0
                                ? 'Suggerisci'
                                : hintLevel >= maxHintLevel
                                ? `Suggerito (${maxHintLevel}/${maxHintLevel})`
                                : `Suggerisci (${hintLevel}/${maxHintLevel})`}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={handleToggleNoteHint}
                            disabled={!hasCurrentNote || showNoteHint}
                            title={
                              !hasCurrentNote
                                ? 'Nessuna nota salvata per questa parola'
                                : 'Mostra la nota come indizio'
                            }
                            className="py-3.5 px-3.5 rounded-xl bg-sky-100 hover:bg-sky-200 disabled:opacity-50 text-sky-900 border border-sky-300 font-bold text-sm inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <StickyNote size={17} />
                            <span>
                              {!hasCurrentNote
                                ? 'Nessuna nota'
                                : showNoteHint
                                ? 'Nota rivelata'
                                : 'Rivela nota'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={handleRevealWord}
                            className="flex-1 min-w-[140px] py-3.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center gap-2"
                          >
                            <Eye size={17} />
                            <span>Rivela parola</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* STATO 3: PAROLA PRESA OPPURE RIVELATA -> AVANTI */}
                    {isResolved && (
                      <div className="space-y-4">
                        <div
                          className={`p-4 rounded-xl border ${
                            turnState.passed && hasSceneChangeFlag
                              ? 'bg-amber-50 border-amber-400 text-amber-950'
                              : turnState.passed
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                              : 'bg-rose-50 border-rose-300 text-rose-950'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2 font-extrabold text-sm">
                              {turnState.passed ? (
                                <>
                                  {hasSceneChangeFlag ? (
                                    <Sparkles className="text-amber-600" size={18} />
                                  ) : (
                                    <CheckCircle2 className="text-emerald-600" size={18} />
                                  )}
                                  <span>
                                    Presa! (#{currentItem.number} ·{' '}
                                    {formatFailedAttemptsLabel(turnState.failedAttempts)})
                                  </span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="text-rose-600" size={18} />
                                  <span>
                                    {turnState.revealed ? 'Rivelata' : 'Non presa'} (#
                                    {currentItem.number} ·{' '}
                                    {formatFailedAttemptsLabel(turnState.failedAttempts)})
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {hasSpeechSynthesis && (
                                <button
                                  type="button"
                                  onClick={() => speakFrench(currentItem.french, 0.9)}
                                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 text-xs font-bold text-indigo-700 flex items-center gap-1"
                                >
                                  <Volume2 size={13} />
                                  <span>{isSpeaking ? '...' : 'Ascolta'}</span>
                                </button>
                              )}

                              {!turnState.passed && (
                                <button
                                  type="button"
                                  onClick={handleMarkTurnAsPassed}
                                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 border border-rose-200 text-xs font-bold text-emerald-700 flex items-center gap-1"
                                >
                                  <Check size={13} />
                                  <span>Era giusta</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-xs">
                            {turnState.mode === 'text' ? 'Hai scritto' : 'Hai detto'}:{' '}
                            <strong>{turnState.spoken}</strong> · Parola #{currentItem.number}:{' '}
                            <strong>{currentItem.french}</strong>
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handleNextWord}
                          autoFocus
                          className={`w-full py-3.5 px-4 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                            turnState.passed && hasSceneChangeFlag
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : turnState.passed
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          <span>
                            {currentIndex + 1 >= queue.length
                              ? 'Vedi riepilogo finale'
                              : hasSceneChangeFlag
                              ? `Cambia scena → Avanti al #${queue[currentIndex + 1].number}`
                              : `Avanti al numero #${queue[currentIndex + 1].number}`}
                          </span>
                          <ChevronRight size={18} />
                        </button>
                      </div>
                    )}
                  </>
                )}

                {isCompleted && (
                  <div className="space-y-6">
                    <div className="text-center py-5 px-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 space-y-2">
                      <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-indigo-600">
                        Test Ordinato Completato · {currentPalace?.name}
                      </span>
                      <h3 className="text-2xl font-black text-slate-900">
                        Hai preso {takenItems.length} su {resultsLog.length} numeri
                      </h3>
                      <p className="text-xs text-slate-600">
                        Prese: <strong>{takenItems.length}</strong> · Non prese:{' '}
                        <strong>{missedItems.length}</strong> · Tentativi non riusciti totali:{' '}
                        <strong>{totalFailedAttemptsInSession}</strong>
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2.5">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                          Prese ({takenItems.length})
                        </h4>
                        {takenItems.length === 0 ? (
                          <p className="text-xs text-slate-500">Nessun numero preso.</p>
                        ) : (
                          <ul className="space-y-1.5 text-xs">
                            {takenItems.map((row) => (
                              <li
                                key={row.id}
                                className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                                  row.sceneChange
                                    ? 'bg-amber-50 border-amber-300'
                                    : 'bg-white border-emerald-200'
                                }`}
                              >
                                <div className="space-y-0.5">
                                  <div className="font-extrabold text-slate-900 flex flex-wrap items-center gap-1.5">
                                    <span>
                                      #{row.number} — {row.expected}
                                    </span>
                                    {row.sceneChange && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-black">
                                        Cambio scena
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-emerald-700 font-semibold">
                                    {formatFailedAttemptsLabel(row.failedAttempts)} ·{' '}
                                    {row.mode === 'text' ? 'Scritto' : 'Sentito'}: &quot;
                                    {row.spoken}&quot;
                                  </div>
                                </div>
                                {hasSpeechSynthesis && (
                                  <button
                                    type="button"
                                    onClick={() => speakFrench(row.expected, 1)}
                                    className="p-1.5 rounded-lg text-indigo-700 hover:bg-indigo-50 shrink-0"
                                    title="Ascolta"
                                  >
                                    <Volume2 size={15} />
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 space-y-2.5">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-900">
                          Non prese ({missedItems.length})
                        </h4>
                        {missedItems.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            Perfetto, tutti i numeri presi!
                          </p>
                        ) : (
                          <ul className="space-y-1.5 text-xs">
                            {missedItems.map((row) => (
                              <li
                                key={row.id}
                                className="p-2.5 rounded-lg bg-white border border-rose-200 flex items-center justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <div className="font-extrabold text-slate-900">
                                    #{row.number} — {row.expected}
                                  </div>
                                  <div className="text-rose-700 font-semibold">
                                    {formatFailedAttemptsLabel(row.failedAttempts)} ·{' '}
                                    {row.mode === 'text' ? 'Scritto' : 'Sentito'}: &quot;
                                    {row.spoken}&quot;
                                  </div>
                                </div>
                                {hasSpeechSynthesis && (
                                  <button
                                    type="button"
                                    onClick={() => speakFrench(row.expected, 0.85)}
                                    className="p-1.5 rounded-lg text-indigo-700 hover:bg-indigo-50 shrink-0"
                                    title="Ascolta pronuncia"
                                  >
                                    <Volume2 size={15} />
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => startOrderedSession(startFromNumber)}
                        className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2"
                      >
                        <RotateCcw size={16} />
                        <span>Ricomincia da #{startFromNumber}</span>
                      </button>

                      {missedItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            startOrderedSession(
                              1,
                              missedItems.map((m) => m.item)
                            )
                          }
                          className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center gap-2"
                        >
                          <ListOrdered size={16} />
                          <span>Ripeti in ordine solo quelle non prese ({missedItems.length})</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= SCHEDA 3: RIPASSO A CATENA ================= */}
        {activeTab === 'recite' && (
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <span className="inline-block text-[11px] font-extrabold uppercase tracking-widest text-indigo-600">
                    Ripasso Automatico a Catena · Voce Francese &amp; Italiana
                  </span>
                  <h2 className="text-xl font-black text-slate-900">
                    Ascolto continuo del Mind Palace
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-extrabold">
                  {currentPalace?.name}
                </span>
              </div>

              {speechError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
                  {speechError}
                </div>
              )}

              {/* Controlli avvio e lingua voce */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Parti dal numero in {currentPalace?.name}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, numberedItems.length)}
                    value={reciteStartNumber}
                    onChange={(e) => {
                      const maxNum = Math.max(1, numberedItems.length);
                      const val = Math.max(1, Math.min(Number(e.target.value) || 1, maxNum));
                      setReciteStartNumber(val);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-extrabold text-slate-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Lingua speaker
                  </label>
                  <select
                    value={reciteVoiceLang}
                    onChange={(e) => setReciteVoiceLang(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900"
                  >
                    <option value="both">Francese + Italiano (consigliato)</option>
                    <option value="fr">Solo Francese (fr-FR)</option>
                    <option value="it">Solo Italiano (it-IT)</option>
                  </select>
                </div>

                <label className="sm:col-span-2 flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={reciteChainPalaces}
                    onChange={(e) => setReciteChainPalaces(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    Prosegui automaticamente a catena anche nei prossimi Mind Palaces ({palaces.length} totali)
                  </span>
                </label>
              </div>

              {/* Pulsanti principali Avvia / Pausa / Stop */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => startReciteChain(reciteStartNumber)}
                  className="flex-1 py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Play size={18} />
                  <span>
                    {reciteStatus === 'idle' || reciteStatus === 'done'
                      ? `Avvia da #${reciteStartNumber}`
                      : `Riavvia da #${reciteStartNumber}`}
                  </span>
                </button>

                {(reciteStatus === 'playing' || reciteStatus === 'paused') && (
                  <>
                    <button
                      type="button"
                      onClick={handlePauseOrResumeRecite}
                      className="py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {reciteStatus === 'playing' ? (
                        <>
                          <Pause size={17} />
                          <span>Pausa</span>
                        </>
                      ) : (
                        <>
                          <Play size={17} />
                          <span>Riprendi</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => stopReciteChain('idle')}
                      className="py-3.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Square size={16} />
                      <span>Stop</span>
                    </button>
                  </>
                )}
              </div>

              {/* Display parola attualmente recitata */}
              <div
                className={`text-center py-7 px-5 rounded-2xl border-2 transition-all space-y-2 ${
                  activeReciteEntry?.sceneChange
                    ? 'bg-gradient-to-br from-amber-100 via-orange-100 to-purple-100 border-amber-400 text-amber-950'
                    : 'bg-indigo-50/70 border-indigo-200 text-slate-900'
                }`}
              >
                <div className="text-[11px] font-extrabold uppercase tracking-widest opacity-75">
                  {reciteStatus === 'playing'
                    ? `In riproduzione · ${reciteIdx + 1} / ${reciteQueue.length}`
                    : reciteStatus === 'paused'
                    ? `In pausa · ${reciteIdx + 1} / ${reciteQueue.length}`
                    : reciteStatus === 'done'
                    ? 'Catena completata'
                    : 'Pronto per il ripasso a catena'}
                </div>

                {activeReciteEntry ? (
                  <>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                      {activeReciteEntry.palaceName} · #{activeReciteEntry.number}
                    </div>
                    <div className="text-2xl sm:text-3xl font-black break-words whitespace-pre-wrap">
                      {activeReciteEntry.french}
                    </div>
                    <div className="text-sm font-semibold opacity-85 break-words whitespace-pre-wrap">
                      {activeReciteEntry.meaning}
                    </div>
                    {reciteSpokenLabel && (
                      <div className="pt-2 text-xs font-bold text-slate-700">
                        {reciteSpokenLabel} {isSpeaking ? '🔊' : ''}
                      </div>
                    )}
                    {activeReciteEntry.sceneChange && (
                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-black">
                        <Sparkles size={12} />
                        <span>Cambio scena mentale dopo questo elemento</span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-slate-600 font-medium py-3">
                    Scegli il numero di partenza e la lingua (Francese, Italiano o entrambe), poi clicca <strong>Avvia</strong> per ascoltare tutto a catena senza toccare nulla.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= SCHEDA 2: LISTA PAROLE NUMERATA (+1) ================= */}
        {activeTab === 'list' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Plus className="text-indigo-600" size={20} />
                  <h2 className="text-base font-extrabold text-slate-900">
                    Aggiungi parola #{items.length + 1}
                  </h2>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-900 text-xs font-extrabold">
                  Prossima: #{items.length + 1}
                </span>
              </div>

              <form onSubmit={handleAddWord} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Parola o concetto in francese *
                  </label>
                  <AutoResizeTextarea
                    minRows={2}
                    value={frenchInput}
                    onChange={(e) => setFrenchInput(e.target.value)}
                    placeholder="Es. avoir beau, coup de foudre oppure una frase o concetto lungo..."
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-slate-900 text-sm font-medium focus:outline-none focus:bg-white ${
                      duplicateMatch
                        ? 'border-rose-400 bg-rose-50/70 focus:border-rose-600'
                        : 'border-slate-300 bg-slate-50/60 focus:border-indigo-500'
                    }`}
                  />
                  {duplicateMatch && (
                    <div className="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold flex items-start gap-2">
                      <AlertTriangle size={15} className="shrink-0 mt-0.5 text-rose-600" />
                      <span>
                        Questa parola è già presente nella lista al numero{' '}
                        <strong>#{duplicateMatch.number}</strong> ({duplicateMatch.french} →{' '}
                        {duplicateMatch.meaning}).
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                    Significato *
                  </label>
                  <AutoResizeTextarea
                    minRows={2}
                    value={meaningInput}
                    onChange={(e) => setMeaningInput(e.target.value)}
                    placeholder="Es. avere un bel da fare..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50/60 text-slate-900 text-sm font-medium focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Nota opzionale / Cambio scena mentale
                  </label>
                  <AutoResizeTextarea
                    minRows={1}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Es. + infinito, oppure un appunto per la scena..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50/60 text-slate-900 text-sm focus:outline-none focus:bg-white focus:border-indigo-500"
                  />

                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all select-none ${
                      sceneChangeInput
                        ? 'bg-amber-50 border-amber-400 text-amber-950'
                        : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100/70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={sceneChangeInput}
                      onChange={(e) => setSceneChangeInput(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold flex items-center gap-1.5">
                        <Flag
                          size={13}
                          className={
                            sceneChangeInput ? 'text-amber-600' : 'text-slate-400'
                          }
                        />
                        <span>Flag cambio scena mentale</span>
                      </div>
                      <p className="text-[11px] opacity-80">
                        Nel test, quando indovini questa parola si colorerà in ambra/oro per
                        segnalarti che la prossima cambia stanza o scena.
                      </p>
                    </div>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={Boolean(duplicateMatch)}
                  className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Plus size={18} />
                  <span>
                    {duplicateMatch
                      ? `Già presente (#${duplicateMatch.number})`
                      : `Salva come parola #${items.length + 1}`}
                  </span>
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      {currentPalace?.name} ({filteredItems.length} / {items.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Clicca l&apos;icona matita per modificare parola, nota o flag cambio scena
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Download size={14} />
                    <span>Scarica JSON</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerImport('append')}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Upload size={13} />
                    <span>Aggiungi da JSON</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerImport('replace')}
                    className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Upload size={13} />
                    <span>Sostituisci con JSON</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleReverseList}
                    disabled={items.length <= 1}
                    className="px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 text-amber-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw size={13} />
                    <span>Inverti ordine</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClearList}
                    disabled={items.length === 0}
                    className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 size={13} />
                    <span>Svuota</span>
                  </button>
                </div>
              </div>

              <div className="relative w-full">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca per numero (es. 91) o parola..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              {filteredItems.length === 0 ? (
                <div className="py-10 text-center text-slate-400 text-sm">
                  Nessuna parola trovata.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
                  {filteredItems.map((item) => {
                    const isEditing = editingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-xl border transition-colors ${
                          item.sceneChange
                            ? 'border-amber-300 bg-amber-50/40 hover:bg-amber-50/70'
                            : 'border-slate-200/90 bg-slate-50/50 hover:bg-white'
                        }`}
                      >
                        {isEditing ? (
                          <form
                            onSubmit={(e) =>
                              handleSaveEditedWord(e, item.id, item.number)
                            }
                            className="space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-black">
                                Modifica #{item.number}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="submit"
                                  disabled={Boolean(editDuplicateMatch)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <Check size={13} />
                                  <span>Salva</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelEditingWord}
                                  className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <X size={13} />
                                  <span>Annulla</span>
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <AutoResizeTextarea
                                  minRows={2}
                                  value={editFrench}
                                  onChange={(e) => setEditFrench(e.target.value)}
                                  placeholder="Parola o concetto francese"
                                  className={`w-full px-3 py-2 rounded-lg border bg-white text-xs font-bold text-slate-900 focus:outline-none ${
                                    editDuplicateMatch
                                      ? 'border-rose-400 focus:border-rose-600'
                                      : 'border-slate-300 focus:border-indigo-500'
                                  }`}
                                />
                                {editDuplicateMatch && (
                                  <p className="mt-1 text-[11px] font-bold text-rose-700 flex items-center gap-1">
                                    <AlertTriangle size={12} />
                                    <span>
                                      Già presente come #{editDuplicateMatch.number}
                                    </span>
                                  </p>
                                )}
                              </div>
                              <AutoResizeTextarea
                                minRows={2}
                                value={editMeaning}
                                onChange={(e) => setEditMeaning(e.target.value)}
                                placeholder="Significato"
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-indigo-500"
                              />
                            </div>

                            <AutoResizeTextarea
                              minRows={1}
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              placeholder="Nota opzionale"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                            />

                            <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-900 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={editSceneChange}
                                onChange={(e) => setEditSceneChange(e.target.checked)}
                                className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                              />
                              <Flag size={13} className="text-amber-600" />
                              <span>Cambio scena mentale dopo questa parola</span>
                            </label>
                          </form>
                        ) : (
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-black shrink-0 mt-0.5">
                                #{item.number}
                              </span>
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-baseline gap-2">
                                  <span className="text-sm sm:text-base font-extrabold text-indigo-950 break-words whitespace-pre-wrap">
                                    {item.french}
                                  </span>
                                  <span className="text-slate-300">→</span>
                                  <span className="text-sm font-semibold text-emerald-700 break-words whitespace-pre-wrap">
                                    {item.meaning}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  {item.sceneChange && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black uppercase tracking-wide">
                                      <Sparkles size={11} />
                                      <span>Cambio scena mentale</span>
                                    </span>
                                  )}
                                  {item.note && (
                                    <p className="text-xs text-slate-500 break-words whitespace-pre-wrap">
                                      {item.note}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditingWord(item)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors"
                                title="Modifica parola"
                              >
                                <Pencil size={15} />
                              </button>
                              {hasSpeechSynthesis && (
                                <button
                                  type="button"
                                  onClick={() => speakFrench(item.french, 1)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors"
                                  title="Ascolta pronuncia"
                                >
                                  <Volume2 size={15} />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeleteWord(item.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                title="Elimina"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
