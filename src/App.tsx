import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { supabase } from './lib/supabase';
import type { WorkStatus, SearchState, ThemeType, Work } from './types';
import { THEME_STYLES } from './theme';
import { 
  Search, 
  PlusCircle, 
  ArrowRightLeft, 
  RotateCcw, 
  BookOpen, 
  AlertCircle, 
  Clock, 
  Sparkles, 
  X, 
  Flame, 
  Layers, 
  Plus, 
  Palette, 
  Check, 
  Trash2,
  Copy,
  GripHorizontal,
  Move,
  Bookmark,
  FileText,
  ChevronDown,
  ChevronUp,
  Filter,
  Undo2,
  Zap,
  FileSearch,
  Download,
  Upload
} from 'lucide-react';

const NEW_WORK_STATUS_OPTIONS: WorkStatus[] = [
  '연재중', '완결', '시즌 완결', '휴재', '100회 미만', '휴지통'
];

const UPDATE_STATUS_BUTTONS = [
  '본거', '연재중', '완결', '시즌 완결', '휴재', '100회 미만', '휴지통'
] as const;

type UpdateButtonType = typeof UPDATE_STATUS_BUTTONS[number];

const STATUS_TABS = [
  { id: 'NEW', label: '신규 (7일)' },
  { id: 'ALL', label: '전체' },
  { id: '본거_완결', label: '본거-완결' },
  { id: '본거_시즌완결', label: '본거-시즌완결' },
  { id: '본거_연재중', label: '본거-연재중' },
  { id: '본거_휴재', label: '본거-휴재' },
  { id: '완결', label: '완결' },
  { id: '시즌 완결', label: '시즌 완결' },
  { id: '연재중', label: '연재중' },
  { id: '휴재', label: '휴재' },
  { id: '100회 미만', label: '100회 미만' },
  { id: '휴지통', label: '휴지통' },
];

type SortOption = 
  | 'read_desc' 
  | 'read_asc' 
  | 'unread_desc'
  | 'unread_asc'
  | 'saved_desc' 
  | 'saved_asc' 
  | 'title_asc' 
  | 'title_desc' 
  | 'ep_desc' 
  | 'ep_asc';

// 시즌 번호를 입력·표시하는 분류
const SEASON_STATUSES: string[] = [
  '연재중', '시즌 완결', '휴재', '본거_연재중', '본거_시즌완결', '본거_휴재'
];

const isSeasonStatus = (status?: string) => !!status && SEASON_STATUSES.includes(status);

// 분류 라벨 (시즌이 있으면 '시즌2 완결', '본거-시즌3 연재중' 형태)
// compact=true 이면 좁은 칸용으로 'S2 완결' 형태
const formatStatusLabel = (status?: string, season?: number | null, compact = false) => {
  if (!status) return '기타';
  const base = status.replace('_', '-');
  if (!season || season < 1 || !isSeasonStatus(status)) return base;

  const isBought = status.startsWith('본거_');
  const core = status.replace('본거_', '');
  const word = core === '시즌 완결' || core === '시즌완결' ? '완결' : core;
  const seasonText = compact ? `S${season}` : `시즌${season}`;
  return `${isBought ? '본거-' : ''}${seasonText} ${word}`;
};

type BuiltInFilterKey = 'unread' | 'hasMemo' | 'overRead';

type CustomFilterType = 
  | 'total_gte'     // 전체 회차 >= N
  | 'total_lte'     // 전체 회차 <= N
  | 'unread_gte'    // 안 본 회차 >= N
  | 'my_eq_zero'    // 내가 본 회차 = 0 (미시작)
  | 'title_includes'// 제목 포함 단어
  | 'memo_includes' // 비고 포함 단어
  | 'read_within'   // 최근 N일 이내 열람
  | 'read_older'    // N일 이상 미열람 (방치)
  | 'season_gte';   // 시즌 >= N

interface CustomFilter {
  id: string;
  label: string;
  type: CustomFilterType;
  value: string;
}

const CUSTOM_FILTER_STORAGE_KEY = 'webtoon_custom_filters_v1';

const CUSTOM_FILTER_TYPE_OPTIONS: { type: CustomFilterType; label: string; placeholder: string; isNumber?: boolean; noValue?: boolean }[] = [
  { type: 'unread_gte', label: '안 본 회차 ≥ N화', placeholder: '예: 10', isNumber: true },
  { type: 'total_gte', label: '전체 회차 ≥ N화', placeholder: '예: 100', isNumber: true },
  { type: 'total_lte', label: '전체 회차 ≤ N화', placeholder: '예: 50', isNumber: true },
  { type: 'my_eq_zero', label: '내가 본 회차 = 0화 (미시작)', placeholder: '', noValue: true },
  { type: 'title_includes', label: '제목에 단어 포함', placeholder: '예: 회귀' },
  { type: 'memo_includes', label: '비고(메모)에 단어 포함', placeholder: '예: 몰아보기' },
  { type: 'read_within', label: '최근 N일 이내 본 작품', placeholder: '예: 7', isNumber: true },
  { type: 'read_older', label: 'N일 이상 안 본 방치 작품', placeholder: '예: 30', isNumber: true },
  { type: 'season_gte', label: '시즌 ≥ N', placeholder: '예: 2', isNumber: true },
];

// ================================
// 🔤 영타 → 한글 자동 변환 (두벌식 자판 위치 기준)
// ================================
const KO_KEY_MAP: Record<string, string> = {
  q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ',
  a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ',
  z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ',
  Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ'
};
const KO_CHO = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
const KO_JUNG = ['ㅏ','ㅐ','ㅑ','ㅒ','ㅓ','ㅔ','ㅕ','ㅖ','ㅗ','ㅘ','ㅙ','ㅚ','ㅛ','ㅜ','ㅝ','ㅞ','ㅟ','ㅠ','ㅡ','ㅢ','ㅣ'];
const KO_JONG = ['','ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
const KO_VOWEL_COMB: Record<string, string> = {
  'ㅗㅏ': 'ㅘ', 'ㅗㅐ': 'ㅙ', 'ㅗㅣ': 'ㅚ', 'ㅜㅓ': 'ㅝ', 'ㅜㅔ': 'ㅞ', 'ㅜㅣ': 'ㅟ', 'ㅡㅣ': 'ㅢ'
};
const KO_JONG_COMB: Record<string, string> = {
  'ㄱㅅ': 'ㄳ', 'ㄴㅈ': 'ㄵ', 'ㄴㅎ': 'ㄶ', 'ㄹㄱ': 'ㄺ', 'ㄹㅁ': 'ㄻ', 'ㄹㅂ': 'ㄼ',
  'ㄹㅅ': 'ㄽ', 'ㄹㅌ': 'ㄾ', 'ㄹㅍ': 'ㄿ', 'ㄹㅎ': 'ㅀ', 'ㅂㅅ': 'ㅄ'
};
const KO_JONG_SPLIT: Record<string, [string, string]> = Object.fromEntries(
  Object.entries(KO_JONG_COMB).map(([pair, comb]) => [comb, [pair[0], pair[1]] as [string, string]])
);

const convertEngToKor = (input: string) => {
  let result = '';
  let cho: string | null = null;
  let jung: string | null = null;
  let jong: string | null = null;

  const flush = () => {
    if (cho && jung) {
      const code = 0xac00 + (KO_CHO.indexOf(cho) * 21 + KO_JUNG.indexOf(jung)) * 28 + KO_JONG.indexOf(jong || '');
      result += String.fromCharCode(code);
    } else {
      result += (cho || '') + (jung || '');
    }
    cho = null;
    jung = null;
    jong = null;
  };

  for (const ch of input) {
    const jamo = KO_KEY_MAP[ch] ?? KO_KEY_MAP[ch.toLowerCase()];
    if (!jamo) {
      flush();
      result += ch;
      continue;
    }

    const isVowel = KO_JUNG.includes(jamo);
    if (!isVowel) {
      if (cho && jung) {
        if (!jong) {
          if (KO_JONG.includes(jamo)) jong = jamo;
          else { flush(); cho = jamo; }
        } else {
          const comb: string | undefined = KO_JONG_COMB[jong + jamo];
          if (comb) jong = comb;
          else { flush(); cho = jamo; }
        }
      } else {
        flush();
        cho = jamo;
      }
    } else {
      if (cho && jung && jong) {
        // 받침이 다음 글자의 첫소리로 넘어감 (예: 각 + ㅏ → 가가)
        const split: [string, string] | undefined = KO_JONG_SPLIT[jong];
        const nextCho: string = split ? split[1] : jong;
        jong = split ? split[0] : null;
        flush();
        cho = nextCho;
        jung = jamo;
      } else if (jung) {
        const comb: string | undefined = KO_VOWEL_COMB[jung + jamo];
        if (comb) jung = comb;
        else { flush(); jung = jamo; }
      } else {
        jung = jamo;
      }
    }
  }
  flush();
  return result;
};

// 영문이 섞인 입력을 한글로 바꿔 볼 가치가 있는지 (변환 결과가 달라지는 경우만)
const getKoConversion = (text: string) => {
  if (!/[a-zA-Z]/.test(text)) return null;
  const converted = convertEngToKor(text);
  return converted !== text && /[가-힣]/.test(converted) ? converted : null;
};

// ================================
// 📂 제목 파일 비교 관련
// ================================
const TITLE_COMPARE_STORAGE_KEY = 'webtoon_title_compare_v1';

interface TitleCompareResult {
  fileName: string;
  totalCount: number;     // 파일에서 읽은 제목 수 (파일 내 중복 제거 후)
  duplicateCount: number; // 비교 당시 이미 등록돼 있던 수
  titles: string[];       // 비교 당시 새 제목 목록 (뺀 제목은 여기서 제거)
  removedCount?: number;  // 등록하지 않기로 하고 뺀 제목 수
  createdAt: string;
}

// 회차 확인용 검색 사이트
const TITLE_SEARCH_SITES: { label: string; url: (q: string) => string }[] = [
  { label: '네이버', url: (q) => `https://search.naver.com/search.naver?query=${encodeURIComponent(q)}` },
  { label: 'N웹툰', url: (q) => `https://comic.naver.com/search?keyword=${encodeURIComponent(q)}` },
  { label: '카카오', url: (q) => `https://page.kakao.com/search/result?keyword=${encodeURIComponent(q)}` },
  { label: '시리즈', url: (q) => `https://series.naver.com/search/search.series?t=all&fs=default&q=${encodeURIComponent(q)}` },
  { label: '무툰', url: (q) => `https://www.mootoon.co.kr/comic/hdsch.mg?hdsch=${encodeURIComponent(q)}` }
];

// 비교용 키: 띄어쓰기·특수문자·대소문자 무시
const titleCompareKey = (title: string) => {
  const base = title.normalize('NFC').toLowerCase();
  const stripped = base.replace(/[\s\p{P}\p{S}]/gu, '');
  return stripped || base.replace(/\s+/g, '');
};

// 텍스트 파일 디코딩 (UTF-8 우선, 실패 시 EUC-KR / 옛 메모장 ANSI)
const decodeTitleFile = (buffer: ArrayBuffer) => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('euc-kr').decode(buffer);
  }
};

// 한 줄에 제목 하나 · 번호/기호/빈 줄/# 메모 줄 정리 · 파일 안 중복 제거
const parseTitleLines = (text: string) => {
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const rawLine of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    let line = rawLine.split('\t')[0].trim(); // 엑셀에서 여러 열을 복사한 경우 첫 열만
    if (!line || line.startsWith('#')) continue;
    line = line.replace(/^(?:\d+\s*[.)]\s+|\d+\)\s*|[-*•·▪◦‣]\s*)/, '').trim();
    if (!line) continue;
    const key = titleCompareKey(line);
    if (seen.has(key)) continue;
    seen.add(key);
    titles.push(line);
  }
  return titles;
};

// 되돌리기(Undo) 스낵바 관련
const UNDO_DURATION_MS = 5000;

type UndoPatch = Partial<Pick<Work, 'my_episode' | 'episode' | 'last_read_at' | 'updated_at' | 'has_fire_emoji'>>;

interface UndoInfo {
  key: number;          // 스낵바/진행 막대 재시작용 키
  workId: Work['id'];
  title: string;
  message: string;
  prev: UndoPatch;      // 처음 변경하기 직전 값 (연속 변경 시에도 최초 값 유지)
}

// 남은 시간을 보여주는 진행 막대 (key가 바뀌면 처음부터 다시 줄어듦)
function UndoProgressBar({ duration }: { duration: number }) {
  const [width, setWidth] = useState(100);
  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setWidth(0));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);
  return (
    <div className="h-1 w-full bg-white/15 rounded-full overflow-hidden mt-1.5">
      <div
        className="h-full bg-indigo-400 rounded-full"
        style={{ width: `${width}%`, transition: `width ${duration}ms linear` }}
      />
    </div>
  );
}

export default function App() {
  const [searchInput, setSearchInput] = useState('');
  const [searchState, setSearchState] = useState<SearchState>({ type: 'IDLE' });
  const [selectedStatus, setSelectedStatus] = useState<WorkStatus | ''>('');
  const [episodeInput, setEpisodeInput] = useState<string>('');
  const [myEpisodeInput, setMyEpisodeInput] = useState<string>('');
  const [memoInput, setMemoInput] = useState<string>('');
  const [seasonInput, setSeasonInput] = useState<string>('');
  const [isMemoExpanded, setIsMemoExpanded] = useState<boolean>(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading] = useState(false);
  
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [quickMemoModal, setQuickMemoModal] = useState<{
    isOpen: boolean;
    targetWork?: Work;
    text: string;
  }>({
    isOpen: false,
    text: ''
  });

  const [suggestions, setSuggestions] = useState<Work[]>([]);
  // 영타로 잘못 친 경우의 한글 변환 결과 (자동완성 맨 위에 표시)
  const [koConvertSuggestion, setKoConvertSuggestion] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [currentTheme, setCurrentTheme] = useState<ThemeType>('COBALT');
  const [allWorks, setAllWorks] = useState<Work[]>([]);
  
  const [activeTab, setActiveTab] = useState<string>('NEW');
  const [sortOption, setSortOption] = useState<SortOption>('read_desc');

  // 필터 팝오버 및 다중 필터 상태
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [builtInFilters, setBuiltInFilters] = useState<Record<BuiltInFilterKey, boolean>>({
    unread: false,
    hasMemo: false,
    overRead: false,
  });

  // 사용자 정의(커스텀) 필터 목록 및 활성 ID 목록
  const [customFilters, setCustomFilters] = useState<CustomFilter[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_FILTER_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [activeCustomFilterIds, setActiveCustomFilterIds] = useState<string[]>([]);

  // 새 커스텀 필터 생성 폼 상태
  const [isAddingCustomFilter, setIsAddingCustomFilter] = useState(false);
  const [newFilterLabel, setNewFilterLabel] = useState('');
  const [newFilterType, setNewFilterType] = useState<CustomFilterType>('unread_gte');
  const [newFilterValue, setNewFilterValue] = useState('');

  const [listHeight, setListHeight] = useState(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      return 520;
    }
    return 340;
  });

  const isResizingRef = useRef(false);
  const startYRef = useRef(0);
  const startHeightRef = useRef(340);

  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const isDraggingBoxRef = useRef(false);
  const dragOffsetRef = useRef({ x: 0, y: 0 });

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const cardBoxRef = useRef<HTMLDivElement>(null);
  const filterPopoverRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  // 필터 팝오버를 화면(viewport) 기준으로 배치하기 위한 좌표
  const [filterPopoverStyle, setFilterPopoverStyle] = useState<React.CSSProperties | null>(null);

  const tabsRef = useRef<HTMLDivElement>(null);
  const isDraggingTabRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasMovedRef = useRef(false);

  const lastWheelTimeRef = useRef<number>(0);

  // 모바일 우측 빠른 실행(⚡) 접이식 메뉴 상태
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const quickMenuRef = useRef<HTMLElement>(null);

  // 바깥을 누르면 접기
  useEffect(() => {
    if (!isQuickMenuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(e.target as Node)) {
        setIsQuickMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isQuickMenuOpen]);

  // 다른 작품을 선택하거나 검색 상태가 바뀌면 접기
  useEffect(() => {
    setIsQuickMenuOpen(false);
  }, [searchState]);

  // 되돌리기 스낵바 상태
  const [undoInfo, setUndoInfo] = useState<UndoInfo | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  // 회차 변경 직후 되돌리기 스낵바 표시
  // 같은 작품을 연달아 바꾸면 '처음 바꾸기 직전 값'을 그대로 유지합니다.
  const showUndo = (work: Work, prevPatch: UndoPatch, message: string) => {
    setUndoInfo((current) => {
      const prev =
        current && current.workId === work.id
          ? { ...prevPatch, ...current.prev }
          : prevPatch;
      return { key: Date.now(), workId: work.id, title: work.title, message, prev };
    });
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setUndoInfo(null), UNDO_DURATION_MS);
  };

  const handleUndo = async () => {
    if (!undoInfo) return;
    const target = undoInfo;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoInfo(null);

    const { error } = await supabase
      .from('works')
      .update(target.prev)
      .eq('id', target.workId);

    if (!error) {
      fetchAllWorks();
      if (searchState.type === 'EXACT_MATCH' && searchState.work.id === target.workId) {
        if (target.prev.my_episode !== undefined) setMyEpisodeInput(String(target.prev.my_episode ?? 0));
        if (target.prev.episode !== undefined) setEpisodeInput(String(target.prev.episode ?? 0));
      }
      showToast(`↩️ '${target.title}' 되돌리기 완료`);
    } else {
      setErrorMessage(`되돌리기에 실패했습니다. (${error.message})`);
    }
  };

  const cleanTitle = (str: string) => str.replace(/\s+/g, '').toLowerCase();

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 1500);
  };

  // ================================
  // 📂 제목 파일 비교
  // ================================
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [compareMode, setCompareMode] = useState<'ONE' | 'BULK'>('ONE');
  const [compareResult, setCompareResult] = useState<TitleCompareResult | null>(() => {
    try {
      const saved = localStorage.getItem(TITLE_COMPARE_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as TitleCompareResult) : null;
    } catch {
      return null;
    }
  });
  const [bulkExcluded, setBulkExcluded] = useState<string[]>([]);
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  const compareFileInputRef = useRef<HTMLInputElement>(null);
  // 비교 창의 [등록]으로 넘긴 제목 (그 제목을 등록하면 비교 창으로 자동 복귀)
  const compareReturnTitleRef = useRef<string | null>(null);

  // 비교 결과를 이 브라우저에 저장
  useEffect(() => {
    try {
      if (compareResult) localStorage.setItem(TITLE_COMPARE_STORAGE_KEY, JSON.stringify(compareResult));
      else localStorage.removeItem(TITLE_COMPARE_STORAGE_KEY);
    } catch {
      /* 저장 실패는 무시 */
    }
  }, [compareResult]);

  // 등록된 작품 키 목록
  const registeredTitleKeys = useMemo(
    () => new Set(allWorks.map((w) => titleCompareKey(w.title))),
    [allWorks]
  );

  // 아직 등록되지 않은 남은 새 제목 (등록하면 자동으로 빠짐)
  const remainingNewTitles = useMemo(
    () => (compareResult ? compareResult.titles.filter((t) => !registeredTitleKeys.has(titleCompareKey(t))) : []),
    [compareResult, registeredTitleKeys]
  );

  const bulkSelectedTitles = remainingNewTitles.filter((t) => !bulkExcluded.includes(t));

  const handleCompareButton = () => {
    if (remainingNewTitles.length > 0) {
      setIsCompareOpen(true);
    } else {
      compareFileInputRef.current?.click();
    }
  };

  const handleCompareFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // 같은 파일을 다시 골라도 동작하도록
    if (!file) return;

    try {
      const text = decodeTitleFile(await file.arrayBuffer());
      const titles = parseTitleLines(text);
      if (titles.length === 0) {
        setErrorMessage('⚠️ 파일에서 제목을 찾지 못했습니다. 한 줄에 제목 하나씩 적어 주세요.');
        return;
      }
      const newTitles = titles.filter((t) => !registeredTitleKeys.has(titleCompareKey(t)));
      setCompareResult({
        fileName: file.name,
        totalCount: titles.length,
        duplicateCount: titles.length - newTitles.length,
        titles: newTitles,
        createdAt: new Date().toISOString()
      });
      setBulkExcluded([]);
      setIsCompareOpen(true);
    } catch (err) {
      setErrorMessage(`⚠️ 파일을 읽지 못했습니다. (${err instanceof Error ? err.message : String(err)})`);
    }
  };

  // 등록하지 않을 제목을 비교 목록에서 빼기
  const handleRemoveCompareTitle = (title: string) => {
    setCompareResult((prev) =>
      prev
        ? {
            ...prev,
            titles: prev.titles.filter((t) => t !== title),
            removedCount: (prev.removedCount || 0) + 1
          }
        : prev
    );
    setBulkExcluded((prev) => prev.filter((t) => t !== title));
    showToast(`🗑️ '${title}' 목록에서 뺐습니다`);
  };

  const handleClearCompare = () => {
    setCompareResult(null);
    setBulkExcluded([]);
    setIsCompareOpen(false);
  };

  const copyText = async (text: string, doneMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(doneMessage);
  };

  const handleDownloadNewTitles = () => {
    if (remainingNewTitles.length === 0) return;
    const blob = new Blob(['\uFEFF' + remainingNewTitles.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `새제목_${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 1번 방식: 위쪽 입력칸에 제목을 넣고 창 닫기
  const handleCompareRegisterOne = (title: string) => {
    compareReturnTitleRef.current = title;
    setIsCompareOpen(false);
    setSearchInput(title);
    executeSearch(title);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // 2번 방식: 선택한 제목을 0화 · 연재중으로 한꺼번에 등록
  const handleCompareRegisterBulk = async () => {
    const targets = bulkSelectedTitles;
    if (targets.length === 0 || isBulkSaving) return;
    if (!window.confirm(`선택한 ${targets.length}개를 '0화 · 연재중'으로 등록할까요?\n등록 후 7일간 신규 탭에 모입니다.`)) return;

    setIsBulkSaving(true);
    const nowIso = new Date().toISOString();
    const rows = targets.map((title) => ({
      title,
      title_clean: cleanTitle(title),
      episode: 0,
      my_episode: 0,
      status: '연재중' as WorkStatus,
      memo: null,
      season: null,
      has_fire_emoji: true,
      created_at: nowIso,
      updated_at: nowIso,
      last_read_at: nowIso
    }));

    let savedCount = 0;
    let failMessage = '';
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      const { error } = await supabase.from('works').insert(chunk);
      if (error) {
        failMessage = error.message;
        break;
      }
      savedCount += chunk.length;
    }

    setIsBulkSaving(false);
    setBulkExcluded([]);
    await fetchAllWorks();

    if (failMessage) {
      setErrorMessage(`일괄 등록 중 실패했습니다. ${savedCount}개 등록됨 (${failMessage})`);
    } else {
      showToast(`✅ ${savedCount}개 등록 완료 · 신규 탭에서 회차를 채워 주세요`);
    }
  };

  // 페이지 세로 스크롤바 자리 항상 확보 (스크롤바가 생겼다 사라지며 화면이 좌우로 움찔하는 현상 방지)
  useEffect(() => {
    const root = document.documentElement;
    const prev = root.style.scrollbarGutter;
    root.style.scrollbarGutter = 'stable';
    return () => {
      root.style.scrollbarGutter = prev;
    };
  }, []);

  // 커스텀 필터 변경 시 localStorage 동기화
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_FILTER_STORAGE_KEY, JSON.stringify(customFilters));
    } catch {
      // ignore storage quota errors
    }
  }, [customFilters]);

  // 필터 버튼 위치를 기준으로 팝오버가 화면 밖으로 나가지 않도록 좌표 계산
  const updateFilterPopoverPosition = () => {
    const btn = filterButtonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const width = Math.min(vw < 640 ? 310 : 350, vw - margin * 2);
    // 목록 상자(카드)의 가로 중앙에 맞춰 열고, 화면 좌우 끝을 넘지 않도록 보정
    const cardRect = cardBoxRef.current?.getBoundingClientRect();
    const centerX = cardRect ? cardRect.left + cardRect.width / 2 : vw / 2;
    const left = Math.min(Math.max(centerX - width / 2, margin), vw - width - margin);
    const top = rect.bottom + 8;
    // 하단 고정 바(약 72px)에 가리지 않도록 최대 높이 제한
    const maxHeight = Math.max(vh - top - 80, 200);
    setFilterPopoverStyle({ position: 'fixed', left, top, width, maxHeight });
  };

  useLayoutEffect(() => {
    if (!isFilterOpen) {
      setFilterPopoverStyle(null);
      return;
    }
    updateFilterPopoverPosition();
    window.addEventListener('resize', updateFilterPopoverPosition);
    window.addEventListener('scroll', updateFilterPopoverPosition, true);
    return () => {
      window.removeEventListener('resize', updateFilterPopoverPosition);
      window.removeEventListener('scroll', updateFilterPopoverPosition, true);
    };
  }, [isFilterOpen, position]);

  const toggleBuiltInFilter = (key: BuiltInFilterKey) => {
    setBuiltInFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleCustomFilter = (id: string) => {
    setActiveCustomFilterIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddCustomFilter = () => {
    const selectedMeta = CUSTOM_FILTER_TYPE_OPTIONS.find((opt) => opt.type === newFilterType);
    const trimmedVal = newFilterValue.trim();

    if (!selectedMeta?.noValue && !trimmedVal) {
      showToast('⚠️ 조건 값을 입력해 주세요.');
      return;
    }

    const autoLabel =
      newFilterLabel.trim() ||
      (selectedMeta?.noValue
        ? '미시작(0화)'
        : selectedMeta?.type === 'unread_gte'
          ? `${trimmedVal}화 이상 밀림`
          : selectedMeta?.type === 'total_gte'
            ? `${trimmedVal}화 이상`
            : selectedMeta?.type === 'total_lte'
              ? `${trimmedVal}화 이하`
              : selectedMeta?.type === 'title_includes'
                ? `제목:${trimmedVal}`
                : selectedMeta?.type === 'memo_includes'
                  ? `비고:${trimmedVal}`
                  : selectedMeta?.type === 'read_within'
                    ? `최근 ${trimmedVal}일`
                    : `${trimmedVal}일 방치`);

    const newFilter: CustomFilter = {
      id: `cf_${Date.now()}`,
      label: autoLabel,
      type: newFilterType,
      value: trimmedVal,
    };

    setCustomFilters((prev) => [...prev, newFilter]);
    setActiveCustomFilterIds((prev) => [...prev, newFilter.id]);
    setNewFilterLabel('');
    setNewFilterValue('');
    setIsAddingCustomFilter(false);
    showToast(`✅ '${autoLabel}' 필터가 추가되었습니다.`);
  };

  const handleDeleteCustomFilter = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCustomFilters((prev) => prev.filter((f) => f.id !== id));
    setActiveCustomFilterIds((prev) => prev.filter((item) => item !== id));
  };

  const resetAllFilters = () => {
    setBuiltInFilters({ unread: false, hasMemo: false, overRead: false });
    setActiveCustomFilterIds([]);
  };

  const activeFilterCount =
    (builtInFilters.unread ? 1 : 0) +
    (builtInFilters.hasMemo ? 1 : 0) +
    (builtInFilters.overRead ? 1 : 0) +
    activeCustomFilterIds.length;

  const fetchAllWorks = async () => {
    const { data } = await supabase.from('works').select('*').order('updated_at', { ascending: false });
    if (data) setAllWorks(data as Work[]);
  };

  useEffect(() => {
    fetchAllWorks();
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCompareOpen) {
        if (e.key === 'Escape') setIsCompareOpen(false);
        return;
      }

      if (quickMemoModal.isOpen) {
        if (e.key === 'Escape') {
          setQuickMemoModal((prev) => ({ ...prev, isOpen: false }));
        }
        return;
      }

      if (e.key === 'Escape') {
        if (isFilterOpen) {
          setIsFilterOpen(false);
          return;
        }
        handleReset();
      } else if (e.altKey && e.key === '1') {
        e.preventDefault();
        handleRegister();
      } else if (e.altKey && e.key === '2') {
        e.preventDefault();
        handleMoveOrUpdate();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchState, selectedStatus, episodeInput, myEpisodeInput, memoInput, seasonInput, searchInput, allWorks, quickMemoModal.isOpen, isFilterOpen, isCompareOpen]);

  useEffect(() => {
    const handleMove = (clientY: number, clientX: number) => {
      if (isResizingRef.current) {
        const deltaY = clientY - startYRef.current;
        const newHeight = Math.max(160, Math.min(850, startHeightRef.current + deltaY));
        setListHeight(newHeight);
      } else if (isDraggingBoxRef.current) {
        setPosition({
          x: clientX - dragOffsetRef.current.x,
          y: clientY - dragOffsetRef.current.y
        });
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      handleMove(e.clientY, e.clientX);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0 && (isResizingRef.current || isDraggingBoxRef.current)) {
        handleMove(e.touches[0].clientY, e.touches[0].clientX);
      }
    };

    const handleEnd = () => {
      isResizingRef.current = false;
      isDraggingBoxRef.current = false;
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleEnd);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
    };
  }, []);

  const startDraggingBox = (clientX: number, clientY: number, target: HTMLElement) => {
    if (
      target.tagName === 'SELECT' ||
      target.tagName === 'INPUT' ||
      target.tagName === 'BUTTON' ||
      target.closest('button') ||
      target.closest('[data-no-drag="true"]')
    ) {
      return;
    }
    if (window.innerWidth < 640) return;

    isDraggingBoxRef.current = true;
    
    if (cardBoxRef.current) {
      const rect = cardBoxRef.current.getBoundingClientRect();
      dragOffsetRef.current = {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
      if (!position) {
        setPosition({ x: rect.left, y: rect.top });
      }
    }
    document.body.style.cursor = 'move';
    document.body.style.userSelect = 'none';
  };

  const startResizing = (clientY: number) => {
    isResizingRef.current = true;
    startYRef.current = clientY;
    startHeightRef.current = listHeight;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
  };

  const resetTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => handleReset(), 5 * 60 * 1000);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleReset = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setSearchInput('');
    setSearchState({ type: 'IDLE' });
    setSuggestions([]);
    setShowSuggestions(false);
    setSelectedStatus('');
    setEpisodeInput('');
    setMyEpisodeInput('');
    setMemoInput('');
    setSeasonInput('');
    setIsMemoExpanded(false);
    setErrorMessage(null);
    if (searchInputRef.current) searchInputRef.current.focus();
  };

  const handleInputChange = (value: string) => {
    setSearchInput(value);
    const trimmed = value.trim();

    if (!trimmed) {
      setSuggestions([]);
      setKoConvertSuggestion(null);
      setShowSuggestions(false);
      setSearchState({ type: 'IDLE' });
      setSelectedStatus('');
      setEpisodeInput('');
      setMyEpisodeInput('');
      setMemoInput('');
      setSeasonInput('');
      setIsMemoExpanded(false);
      return;
    }

    const cleaned = cleanTitle(trimmed);
    const findMatches = (key: string) =>
      allWorks
        .filter((w) => cleanTitle(w.title).includes(key))
        .sort((a, b) => {
          const aStartsWith = cleanTitle(a.title).startsWith(key);
          const bStartsWith = cleanTitle(b.title).startsWith(key);
          if (aStartsWith && !bStartsWith) return -1;
          if (!aStartsWith && bStartsWith) return 1;
          return a.title.localeCompare(b.title, 'ko');
        });

    const sortedMatches = findMatches(cleaned);

    // 🔤 친 그대로 찾은 결과가 없고, 영문이 섞여 있으면 한글 자판 위치로 바꿔서 다시 찾기
    let koConverted: string | null = null;
    let koMatches: Work[] = [];
    if (sortedMatches.length === 0) {
      const converted = getKoConversion(trimmed);
      if (converted) {
        koMatches = findMatches(cleanTitle(converted));
        // 결과가 있거나, 낱자(ㄱ, ㅏ) 없이 완성된 글자 2자 이상으로 바뀐 경우에만 제안 (영문 제목 오인 방지)
        const syllableCount = (converted.match(/[가-힣]/g) || []).length;
        if (koMatches.length > 0 || (!/[ㄱ-ㅎㅏ-ㅣ]/.test(converted) && syllableCount >= 2)) koConverted = converted;
      }
    }

    setKoConvertSuggestion(koConverted);
    setSuggestions(sortedMatches.length > 0 ? sortedMatches : koMatches);
    setShowSuggestions(true);

    if (searchState.type !== 'EXACT_MATCH') {
      const exact = sortedMatches.find(w => cleanTitle(w.title) === cleaned);
      if (exact) {
        setSearchState({ type: 'EXACT_MATCH', work: exact });
        setEpisodeInput(String(exact.episode || ''));
        setMyEpisodeInput(String(exact.my_episode !== undefined ? exact.my_episode : ''));
        setMemoInput(exact.memo || '');
        setSeasonInput(exact.season ? String(exact.season) : '');
        setSelectedStatus(exact.status as WorkStatus);
      } else {
        setSearchState({ type: 'NEW_WORK', query: trimmed });
        setSelectedStatus('');
        setEpisodeInput('');
        setMyEpisodeInput('');
        setMemoInput('');
        setSeasonInput('');
      }
    }
  };

  const handleSelectSuggestion = (work: Work) => {
    setSearchInput(work.title);
    setShowSuggestions(false);
    setSearchState({ type: 'EXACT_MATCH', work });
    setEpisodeInput(String(work.episode || ''));
    setMyEpisodeInput(String(work.my_episode !== undefined ? work.my_episode : ''));
    setMemoInput(work.memo || '');
    setSeasonInput(work.season ? String(work.season) : '');
    setSelectedStatus(work.status as WorkStatus);
    setLogs((prev) => Array.from(new Set([work.title, ...prev])).slice(0, 10));
    resetTimer();

    if (navigator.clipboard) {
      navigator.clipboard.writeText(work.title).then(() => {
        showToast(`📋 '${work.title}' 선택 완료`);
      }).catch(() => {});
    }
  };

  const executeSearch = (query: string) => {
    setShowSuggestions(false);
    const trimmed = query.trim();
    if (!trimmed) {
      handleReset();
      return;
    }

    resetTimer();
    setLogs((prev) => Array.from(new Set([trimmed, ...prev])).slice(0, 10));
    const cleaned = cleanTitle(trimmed);
    const exact = allWorks.find((w) => cleanTitle(w.title) === cleaned);

    if (exact) {
      setSearchState({ type: 'EXACT_MATCH', work: exact });
      setEpisodeInput(String(exact.episode || ''));
      setMyEpisodeInput(String(exact.my_episode !== undefined ? exact.my_episode : ''));
      setMemoInput(exact.memo || '');
      setSeasonInput(exact.season ? String(exact.season) : '');
      setSelectedStatus(exact.status as WorkStatus);
    } else {
      setSearchState({ type: 'NEW_WORK', query: trimmed });
      setMemoInput('');
      setSeasonInput('');
    }
  };

  const handleSelectUpdateStatus = (btn: UpdateButtonType) => {
    if (searchState.type !== 'EXACT_MATCH') {
      setErrorMessage('⚠️ 작품을 선택한 상태에서만 분류 지정을 변경할 수 있습니다.');
      return;
    }

    const currentStatus = searchState.work.status;

    if (btn === '본거') {
      if (selectedStatus.startsWith('본거_')) {
        let normalStatus = selectedStatus.replace('본거_', '') as WorkStatus;
        if ((normalStatus as string) === '시즌완결') normalStatus = '시즌 완결' as WorkStatus;
        setSelectedStatus(normalStatus);
      } else {
        if (episodeInput !== '') setMyEpisodeInput(episodeInput);

        if (currentStatus === '연재중') setSelectedStatus('본거_연재중' as WorkStatus);
        else if (currentStatus === '완결') setSelectedStatus('본거_완결' as WorkStatus);
        else if (currentStatus === '시즌 완결') setSelectedStatus('본거_시즌완결' as WorkStatus);
        else if (currentStatus === '휴재') setSelectedStatus('본거_휴재' as WorkStatus);
        else setSelectedStatus('본거_완결' as WorkStatus);
      }
    } else {
      if (selectedStatus.startsWith('본거_')) {
        if (btn === '연재중') setSelectedStatus('본거_연재중' as WorkStatus);
        else if (btn === '완결') setSelectedStatus('본거_완결' as WorkStatus);
        else if (btn === '시즌 완결') setSelectedStatus('본거_시즌완결' as WorkStatus);
        else if (btn === '휴재') setSelectedStatus('본거_휴재' as WorkStatus);
        else setSelectedStatus(btn as WorkStatus);
      } else {
        setSelectedStatus(btn as WorkStatus);
      }
    }
  };

  // 입력칸 제목 상태
  // - 기존 작품을 고른 뒤 제목을 고친 경우(isTitleEdited): [이동/수정] = 제목 변경, [신규 등록] = 새 작품으로 등록
  const typedTitleClean = cleanTitle(searchInput.trim());
  const isTitleEdited =
    searchState.type === 'EXACT_MATCH' &&
    typedTitleClean !== '' &&
    typedTitleClean !== cleanTitle(searchState.work.title);
  const typedTitleExists = typedTitleClean !== '' && allWorks.some((w) => cleanTitle(w.title) === typedTitleClean);
  const canRegisterNew = (searchState.type === 'NEW_WORK' || isTitleEdited) && !typedTitleExists;

  const handleRegister = async () => {
    if (!canRegisterNew) {
      setErrorMessage(
        typedTitleExists
          ? '⚠️ 같은 제목의 작품이 이미 등록되어 있습니다.'
          : '⚠️ 미등록 신규 작품 상태일 때만 등록이 가능합니다.'
      );
      return;
    }
    if (!selectedStatus) {
      setErrorMessage('⚠️ 분류 상태를 선택해 주세요.');
      return;
    }

    const title = searchInput.trim();
    const hasFire = ['완결', '시즌 완결', '연재중', '휴재', '100회 미만'].includes(selectedStatus);
    const totalEp = Number(episodeInput) || 0;
    const myEp = myEpisodeInput !== '' ? Number(myEpisodeInput) : 0;
    const nowIso = new Date().toISOString();

    const { error } = await supabase.from('works').insert({
      title,
      title_clean: cleanTitle(title),
      episode: totalEp,
      my_episode: myEp,
      status: selectedStatus,
      memo: memoInput.trim() || null,
      season: seasonInput !== '' && Number(seasonInput) > 0 ? Number(seasonInput) : null,
      has_fire_emoji: hasFire,
      created_at: nowIso,
      updated_at: nowIso,
      last_read_at: nowIso
    });

    if (!error) {
      alert(`✅ 신규 등록 완료: '${title}' (${selectedStatus})`);
      handleReset();
      await fetchAllWorks();

      // 제목 비교 창에서 넘어온 제목이면 비교 창으로 다시 돌아가기
      const returnTitle = compareReturnTitleRef.current;
      if (returnTitle && titleCompareKey(returnTitle) === titleCompareKey(title)) {
        compareReturnTitleRef.current = null;
        setIsCompareOpen(true);
      }
    } else {
      setErrorMessage(`등록에 실패했습니다. (${error.message})`);
    }
  };

  const handleMoveOrUpdate = async () => {
    if (searchState.type !== 'EXACT_MATCH') {
      setErrorMessage('⚠️ 등록된 작품 검색 상태일 때만 수정이 가능합니다.');
      return;
    }
    if (!selectedStatus) {
      setErrorMessage('⚠️ 이동할 분류 상태를 선택해 주세요.');
      return;
    }

    const currentWork = searchState.work;
    const newTitle = searchInput.trim();

    if (!newTitle) {
      setErrorMessage('⚠️ 작품 제목을 입력해 주세요.');
      return;
    }

    const totalEp = episodeInput !== '' ? Number(episodeInput) : currentWork.episode;
    const myEp = myEpisodeInput !== '' ? Number(myEpisodeInput) : 0;
    const nowIso = new Date().toISOString();

    const hasReadChanged = myEp !== (currentWork.my_episode || 0);
    const nextLastReadAt = hasReadChanged 
      ? nowIso 
      : (currentWork.last_read_at || currentWork.updated_at || nowIso);

    const { error } = await supabase
      .from('works')
      .update({
        title: newTitle,
        title_clean: cleanTitle(newTitle),
        status: selectedStatus,
        episode: totalEp,
        my_episode: myEp,
        memo: memoInput.trim() || null,
        season: seasonInput !== '' && Number(seasonInput) > 0 ? Number(seasonInput) : null,
        updated_at: nowIso,
        last_read_at: nextLastReadAt
      })
      .eq('id', currentWork.id);

    if (!error) {
      alert(`✅ 이동 및 수정 완료: '${currentWork.title}' (${selectedStatus})`);
      handleReset();
      fetchAllWorks();
    } else {
      setErrorMessage(`수정에 실패했습니다. (${error.message})`);
    }
  };

  const handleSaveQuickMemo = async () => {
    if (!quickMemoModal.targetWork) return;
    const target = quickMemoModal.targetWork;
    const trimmedMemo = quickMemoModal.text.trim();

    const { error } = await supabase
      .from('works')
      .update({ memo: trimmedMemo || null })
      .eq('id', target.id);

    if (!error) {
      fetchAllWorks();
      if (searchState.type === 'EXACT_MATCH' && searchState.work.id === target.id) {
        setMemoInput(trimmedMemo);
      }
      setQuickMemoModal((prev) => ({ ...prev, isOpen: false }));
      showToast(`📝 '${target.title}' 비고 저장 완료`);
    } else {
      setErrorMessage(`비고 저장에 실패했습니다. (${error.message})`);
    }
  };

  const handleDeleteWork = async () => {
    if (searchState.type !== 'EXACT_MATCH') {
      setErrorMessage('⚠️ 삭제할 작품을 검색하여 선택해 주세요.');
      return;
    }

    const currentWork = searchState.work;

    if (window.confirm(`⚠️ '${currentWork.title}' 작품을 정말로 데이터베이스에서 완전히 삭제하시겠습니까?`)) {
      const { error } = await supabase
        .from('works')
        .delete()
        .eq('id', currentWork.id);

      if (!error) {
        alert(`🗑️ '${currentWork.title}' 작품이 완전히 삭제되었습니다.`);
        handleReset();
        fetchAllWorks();
      } else {
        setErrorMessage(`삭제에 실패했습니다. (${error.message})`);
      }
    }
  };

  const handleQuickIncrementMyEpisode = async (work: Work, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMyEp = (work.my_episode || 0) + 1;
    const nowIso = new Date().toISOString();
    
    const { error } = await supabase
      .from('works')
      .update({ 
        my_episode: nextMyEp, 
        has_fire_emoji: false,
        updated_at: nowIso,
        last_read_at: nowIso
      })
      .eq('id', work.id);

    if (!error) {
      fetchAllWorks();
      if (searchState.type === 'EXACT_MATCH' && searchState.work.id === work.id) {
        setMyEpisodeInput(String(nextMyEp));
      }
      showUndo(
        work,
        {
          my_episode: work.my_episode || 0,
          has_fire_emoji: work.has_fire_emoji ?? false,
          updated_at: work.updated_at,
          last_read_at: work.last_read_at ?? null
        },
        `본 회차 ${nextMyEp}화`
      );
    } else {
      setErrorMessage(`회차 저장에 실패했습니다. (${error.message})`);
    }
  };

  const handleInputWheel = (
    e: React.WheelEvent, 
    type: 'TOTAL' | 'MY'
  ) => {
    const now = Date.now();
    if (now - lastWheelTimeRef.current < 120) return;
    lastWheelTimeRef.current = now;

    const delta = e.deltaY < 0 ? 1 : -1;

    if (type === 'TOTAL') {
      setEpisodeInput((prev) => String(Math.max(0, (Number(prev) || 0) + delta)));
    } else {
      setMyEpisodeInput((prev) => String(Math.max(0, (Number(prev) || 0) + delta)));
    }
  };

  const handleListWheel = async (
    e: React.WheelEvent, 
    work: Work, 
    type: 'TOTAL' | 'MY'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const now = Date.now();
    if (now - lastWheelTimeRef.current < 200) return;
    lastWheelTimeRef.current = now;

    const delta = e.deltaY < 0 ? 1 : -1;
    const nowIso = new Date().toISOString();

    if (type === 'MY') {
      const nextMyEp = Math.max(0, (work.my_episode || 0) + delta);
      const { error } = await supabase
        .from('works')
        .update({ 
          my_episode: nextMyEp, 
          has_fire_emoji: false,
          updated_at: nowIso,
          last_read_at: nowIso
        })
        .eq('id', work.id);

      if (!error) {
        fetchAllWorks();
        showUndo(
          work,
          {
            my_episode: work.my_episode || 0,
            has_fire_emoji: work.has_fire_emoji ?? false,
            updated_at: work.updated_at,
            last_read_at: work.last_read_at ?? null
          },
          `본 회차 ${nextMyEp}화`
        );
      } else {
        setErrorMessage(`본 회차 저장에 실패했습니다. (${error.message})`);
      }
    } else {
      const nextTotalEp = Math.max(0, (work.episode || 0) + delta);
      const { error } = await supabase
        .from('works')
        .update({ 
          episode: nextTotalEp, 
          updated_at: nowIso 
        })
        .eq('id', work.id);

      if (!error) {
        fetchAllWorks();
        showUndo(
          work,
          { episode: work.episode || 0, updated_at: work.updated_at },
          `전체 회차 ${nextTotalEp}화`
        );
      } else {
        setErrorMessage(`전체 회차 저장에 실패했습니다. (${error.message})`);
      }
    }
  };

  const handleTabStart = (pageX: number) => {
    if (!tabsRef.current) return;
    isDraggingTabRef.current = true;
    hasMovedRef.current = false;
    startXRef.current = pageX - tabsRef.current.offsetLeft;
    scrollLeftRef.current = tabsRef.current.scrollLeft;
  };

  const handleTabMove = (pageX: number) => {
    if (!isDraggingTabRef.current || !tabsRef.current) return;
    const x = pageX - tabsRef.current.offsetLeft;
    const walk = (x - startXRef.current) * 1.5;
    if (Math.abs(walk) > 4) {
      hasMovedRef.current = true;
    }
    tabsRef.current.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleTabEnd = () => {
    isDraggingTabRef.current = false;
  };

  const handleTabClick = (tabId: string) => {
    if (hasMovedRef.current) return;
    setActiveTab(tabId);
  };

  const handleTabWheel = (e: React.WheelEvent) => {
    if (!tabsRef.current) return;
    if (e.deltaY !== 0) {
      tabsRef.current.scrollLeft += e.deltaY;
    }
  };

  const themeStyles = THEME_STYLES[currentTheme];

  const getFireRemainingDays = (work: Work) => {
    if (!work.has_fire_emoji) return null;
    const dateStr = work.created_at || work.updated_at;
    if (!dateStr) return null;

    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
    const now = new Date().getTime();
    const workTime = new Date(dateStr).getTime();
    const diffMs = (workTime + SEVEN_DAYS_MS) - now;

    if (diffMs <= 0) return null;

    const remainingDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
    return remainingDays;
  };

  // 커스텀 필터 조건 평가 함수
  const matchesCustomFilter = (work: Work, filter: CustomFilter): boolean => {
    const myEp = work.my_episode || 0;
    const totalEp = work.episode || 0;
    const unreadEp = totalEp - myEp;
    const memoText = (work.memo || '').toLowerCase();
    const titleText = (work.title || '').toLowerCase();
    const numVal = Number(filter.value) || 0;
    const strVal = filter.value.toLowerCase().trim();
    const readTime = new Date(work.last_read_at || work.updated_at || work.created_at || 0).getTime();
    const daysElapsed = (Date.now() - readTime) / (24 * 60 * 60 * 1000);

    switch (filter.type) {
      case 'unread_gte':
        return unreadEp >= numVal;
      case 'total_gte':
        return totalEp >= numVal;
      case 'total_lte':
        return totalEp <= numVal;
      case 'my_eq_zero':
        return myEp === 0;
      case 'title_includes':
        return strVal ? titleText.includes(strVal) : true;
      case 'memo_includes':
        return strVal ? memoText.includes(strVal) : true;
      case 'read_within':
        return daysElapsed <= numVal;
      case 'read_older':
        return daysElapsed >= numVal;
      case 'season_gte':
        return (work.season || 0) >= numVal;
      default:
        return true;
    }
  };

  // 1단계: 상태 탭 + 기본 필터 칩 + 커스텀 필터 조합
  // 2단계: 1차 선택 + 2차 자동 보조 다중 정렬
  const filteredAndSortedWorks = useMemo(() => {
    const activeCustomObjects = customFilters.filter((cf) =>
      activeCustomFilterIds.includes(cf.id)
    );

    const filtered = allWorks.filter((work) => {
      const myEp = work.my_episode || 0;
      const totalEp = work.episode || 0;
      const hasMemo = Boolean(work.memo && work.memo.trim().length > 0);

      // 기본 다중 필터
      if (builtInFilters.unread && myEp >= totalEp) return false;
      if (builtInFilters.hasMemo && !hasMemo) return false;
      if (builtInFilters.overRead && myEp <= totalEp) return false;

      // 사용자 커스텀 다중 필터
      for (const cf of activeCustomObjects) {
        if (!matchesCustomFilter(work, cf)) return false;
      }

      // 상단 상태 탭 필터
      if (activeTab === 'NEW') {
        const remaining = getFireRemainingDays(work);
        if (remaining === null) return false;
      } else if (activeTab !== 'ALL') {
        const targetStatus = activeTab.replace(/\s+/g, '');
        const currentWorkStatus = (work.status || '').replace(/\s+/g, '');
        if (currentWorkStatus !== targetStatus) return false;
      }

      return true;
    });

    const getReadTime = (w: Work) => new Date(w.last_read_at || w.updated_at || w.created_at || 0).getTime();
    const getSavedTime = (w: Work) => new Date(w.updated_at || w.created_at || 0).getTime();
    const getUnreadCount = (w: Work) => (w.episode || 0) - (w.my_episode || 0);

    return filtered.sort((a, b) => {
      let primaryDiff = 0;

      if (sortOption === 'read_desc') {
        primaryDiff = getReadTime(b) - getReadTime(a);
        return primaryDiff !== 0 ? primaryDiff : a.title.localeCompare(b.title, 'ko');
      } 
      if (sortOption === 'read_asc') {
        primaryDiff = getReadTime(a) - getReadTime(b);
        return primaryDiff !== 0 ? primaryDiff : a.title.localeCompare(b.title, 'ko');
      } 
      if (sortOption === 'unread_desc') {
        primaryDiff = getUnreadCount(b) - getUnreadCount(a);
        if (primaryDiff !== 0) return primaryDiff;
        const secondaryDiff = getReadTime(b) - getReadTime(a);
        return secondaryDiff !== 0 ? secondaryDiff : a.title.localeCompare(b.title, 'ko');
      }
      if (sortOption === 'unread_asc') {
        primaryDiff = getUnreadCount(a) - getUnreadCount(b);
        if (primaryDiff !== 0) return primaryDiff;
        const secondaryDiff = getReadTime(b) - getReadTime(a);
        return secondaryDiff !== 0 ? secondaryDiff : a.title.localeCompare(b.title, 'ko');
      }
      if (sortOption === 'saved_desc') {
        primaryDiff = getSavedTime(b) - getSavedTime(a);
        return primaryDiff !== 0 ? primaryDiff : a.title.localeCompare(b.title, 'ko');
      } 
      if (sortOption === 'saved_asc') {
        primaryDiff = getSavedTime(a) - getSavedTime(b);
        return primaryDiff !== 0 ? primaryDiff : a.title.localeCompare(b.title, 'ko');
      } 
      if (sortOption === 'title_asc') {
        return a.title.localeCompare(b.title, 'ko');
      } 
      if (sortOption === 'title_desc') {
        return b.title.localeCompare(a.title, 'ko');
      } 
      if (sortOption === 'ep_desc') {
        primaryDiff = (b.episode || 0) - (a.episode || 0);
        return primaryDiff !== 0 ? primaryDiff : a.title.localeCompare(b.title, 'ko');
      } 
      if (sortOption === 'ep_asc') {
        primaryDiff = (a.episode || 0) - (b.episode || 0);
        return primaryDiff !== 0 ? primaryDiff : a.title.localeCompare(b.title, 'ko');
      }

      return 0;
    });
  }, [allWorks, activeTab, sortOption, builtInFilters, customFilters, activeCustomFilterIds]);

  const formatWorkDate = (dateStr?: string) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    const now = new Date();
    
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const isThisYear = d.getFullYear() === now.getFullYear();

    return {
      text: `${month}.${day}`,
      isThisYear
    };
  };

  const getEpisodeBoxStyle = (myEp: number, totalEp: number) => {
    if (myEp > totalEp) {
      return 'bg-rose-100 border-rose-400 text-rose-900';
    } 
    if (myEp > 0 && myEp < totalEp) {
      return 'bg-indigo-50/90 border-indigo-200 text-indigo-900';
    }
    return 'bg-white border-slate-200 text-slate-700';
  };

  const selectedCustomTypeMeta = CUSTOM_FILTER_TYPE_OPTIONS.find((o) => o.type === newFilterType);

  return (
    <div className={`min-h-screen overflow-y-scroll ${themeStyles.bg} text-slate-800 pb-36 transition-colors duration-300 flex flex-col items-center`}>
      
      {/* 상단 헤더 */}
      <header className="w-full sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 py-3 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className={`p-2 ${themeStyles.headerBg} rounded-xl text-white shadow-md transition-colors`}>
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-none">웹툰 관리 시스템</h1>
            <span className="text-[11px] text-slate-500 font-medium">실시간 메타 데이터 관리</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl px-2 py-1">
            <Palette className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={currentTheme}
              onChange={(e) => setCurrentTheme(e.target.value as ThemeType)}
              className="bg-transparent text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="COBALT">🩵 코발트</option>
              <option value="VIOLET">💜 바이올렛</option>
              <option value="NATURE">🌿 네이처</option>
              <option value="CHARCOAL">🩶 차콜</option>
            </select>
          </div>

          <button 
            onClick={handleReset}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-all active:scale-95 border border-slate-200"
            title="초기화 (Esc)"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 메인 컨테이너 */}
      <main className="w-full max-w-xl mx-auto p-3.5 sm:p-6 space-y-4 flex-1 flex flex-col items-stretch relative">
        
        {/* 1. 작품 검색 입력 */}
        <section className={`bg-white border ${themeStyles.cardBorder} rounded-2xl p-4 shadow-sm space-y-3 transition-colors relative z-40`}>
          <div className="flex justify-between items-center">
            <label className={`text-xs font-bold uppercase tracking-wider ${themeStyles.accentText}`}>
              작품 제목 입력
            </label>
            <span className="text-[11px] text-slate-400">타이핑 시 자동완성</span>
          </div>

          <div className="relative" ref={searchBoxRef}>
            <input
              ref={searchInputRef}
              type="text"
              lang="ko"
              className="w-full pl-11 pr-10 py-3.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-200 transition-all"
              placeholder="작품 제목을 입력하세요..."
              value={searchInput}
              onChange={(e) => handleInputChange(e.target.value)}
              onFocus={() => searchInput.trim() && setShowSuggestions(true)}
              onKeyDown={(e) => e.key === 'Enter' && executeSearch(searchInput)}
            />
            <Search className={`w-5 h-5 ${themeStyles.accentText} absolute left-3.5 top-4`} />
            {searchInput && (
              <button 
                onClick={handleReset} 
                className="absolute right-3.5 top-3.5 p-1 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* 자동완성 목록 */}
            {showSuggestions && (suggestions.length > 0 || koConvertSuggestion) && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-300 rounded-xl shadow-2xl z-50 overflow-hidden max-h-[300px] sm:max-h-[320px] overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
                <div className="sticky top-0 z-10 p-2.5 text-xs font-extrabold text-slate-500 bg-slate-100 border-b border-slate-200 flex justify-between items-center shadow-xs">
                  <span>연관 작품 ({suggestions.length}개)</span>
                  <span className="text-[10px] text-slate-400 font-normal">가나다순 정렬됨</span>
                </div>
                {koConvertSuggestion && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      handleInputChange(koConvertSuggestion);
                      searchInputRef.current?.focus();
                    }}
                    className="w-full text-left px-3 py-2.5 bg-emerald-50 hover:bg-emerald-100 border-b border-emerald-100 flex items-center gap-2 transition-colors"
                  >
                    <span className="text-[11px] font-black text-emerald-700 shrink-0">🔤 한글로 바꿔서 검색</span>
                    <span className="text-sm font-bold text-slate-900 truncate min-w-0">{koConvertSuggestion}</span>
                    <span className="ml-auto text-[10px] font-bold text-emerald-600 shrink-0 hidden sm:inline">눌러서 입력칸 바꾸기</span>
                  </button>
                )}
                {suggestions.map((work) => {
                  const myEp = work.my_episode || 0;
                  const totalEp = work.episode || 0;
                  const hasMemo = Boolean(work.memo && work.memo.trim().length > 0);
                  return (
                    <div
                      key={work.id}
                      onClick={() => handleSelectSuggestion(work)}
                      className="p-3 hover:bg-indigo-50/90 cursor-pointer border-b border-slate-100 last:border-none flex items-center justify-between transition-colors gap-1.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-bold text-xs sm:text-sm text-slate-900 line-clamp-2 leading-tight">{work.title}</span>
                        {hasMemo && (
                          <span className="text-[10px] bg-amber-100 text-amber-800 px-1 py-0.2 rounded font-bold shrink-0" title="비고 있음">
                            📝
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <div className={`border px-1.5 py-0.5 rounded text-[11px] font-bold font-mono tabular-nums flex items-center justify-between w-[125px] sm:w-[135px] shrink-0 whitespace-nowrap ${getEpisodeBoxStyle(myEp, totalEp)}`}>
                          <span className={`flex-1 text-right font-black truncate ${myEp > totalEp ? 'text-rose-700' : 'text-amber-900'}`}>
                            <span className="hidden sm:inline mr-0.5">📌</span>{myEp}화
                          </span>
                          <span className="px-1 text-slate-300 font-normal shrink-0">/</span>
                          <span className="flex-1 text-left text-slate-800 truncate">{totalEp}화</span>
                        </div>

                        <span className="w-16 text-center text-[10px] bg-slate-100 text-slate-700 px-1 py-0.5 rounded font-bold border border-slate-200 truncate whitespace-nowrap">
                          {formatStatusLabel(work.status, work.season, true)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 🌐 입력한 제목으로 외부 사이트 검색 (제목을 쳤을 때만 표시 · 새 탭으로 열림) */}
          {searchInput.trim() && (
            <div className="flex items-center gap-1 -mt-1 overflow-x-auto [scrollbar-width:none]">
              <span className="text-[11px] font-bold text-slate-400 shrink-0 mr-0.5">🌐</span>
              {TITLE_SEARCH_SITES.map((site) => (
                <a
                  key={site.label}
                  href={site.url(searchInput.trim())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-100 hover:text-indigo-700 whitespace-nowrap shrink-0 active:scale-95 transition-all"
                  title={`'${searchInput.trim()}'을(를) ${site.label}에서 검색`}
                >
                  {site.label}
                </a>
              ))}
            </div>
          )}

          {/* 상태 안내 영역 + [📝 비고] 인라인 토글 버튼 및 펼쳐지는 메모 입력창 */}
          <div className="min-h-[64px] flex flex-col justify-center space-y-2">
            {loading && (
              <p className={`text-xs font-bold ${themeStyles.accentText} animate-pulse flex items-center gap-1.5 py-1`}>
                <Sparkles className="w-4 h-4" /> DB 스캔 중입니다...
              </p>
            )}

            {!loading && searchState.type === 'IDLE' && (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 px-3 py-2 bg-slate-50/70 rounded-xl border border-slate-100 font-medium">
                <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap flex-1">
                  <span className="inline-flex items-center gap-1">
                    신규: <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[10px] font-mono font-bold text-slate-700">Alt+1</kbd>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="inline-flex items-center gap-1">
                    수정: <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[10px] font-mono font-bold text-slate-700">Alt+2</kbd>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="inline-flex items-center gap-1">
                    초기화: <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-[10px] font-mono font-bold text-slate-700">Esc</kbd>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMemoExpanded((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-extrabold border transition-all shrink-0 active:scale-95 ${
                    isMemoExpanded || memoInput.trim()
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="비고(메모) 입력창 열기/닫기"
                >
                  <FileText className="w-3 h-3" />
                  <span>비고</span>
                  {isMemoExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              </div>
            )}

            {!loading && isTitleEdited && searchState.type === 'EXACT_MATCH' && (
              <div className="bg-amber-50 border border-amber-300 p-2.5 rounded-xl text-[11px] sm:text-xs text-amber-900 space-y-1">
                <div className="font-extrabold text-amber-800 text-xs sm:text-sm">✏️ 제목이 바뀌었습니다</div>
                {typedTitleExists ? (
                  <div>같은 제목의 작품이 이미 있어 신규 등록은 할 수 없습니다.</div>
                ) : (
                  <>
                    <div>
                      <strong>[신규 등록]</strong> '{searchInput.trim()}'을(를) 새 작품으로 추가 (기존 작품은 그대로)
                    </div>
                    <div>
                      <strong>[이동/수정]</strong> '{searchState.work.title}'의 제목을 '{searchInput.trim()}'(으)로 변경
                    </div>
                    <div className="text-amber-700/80">신규 등록 시 지금 입력된 회차·분류·시즌으로 저장됩니다.</div>
                  </>
                )}
              </div>
            )}

            {!loading && searchState.type === 'EXACT_MATCH' && (
              <div className="bg-blue-50 border border-blue-200 p-2.5 rounded-xl text-xs sm:text-sm text-blue-900 space-y-1">
                <div className="font-extrabold text-blue-700 text-sm flex items-center justify-between gap-2">
                  <span className="truncate leading-tight">🔎 '{searchState.work.title}'</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsMemoExpanded((prev) => !prev)}
                      className={`relative inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-extrabold border transition-all active:scale-95 ${
                        isMemoExpanded || memoInput.trim()
                          ? 'bg-amber-100 text-amber-900 border-amber-400 shadow-2xs'
                          : 'bg-white text-slate-700 border-blue-300 hover:bg-blue-100'
                      }`}
                      title="비고(메모) 열기/닫기"
                    >
                      <FileText className="w-3 h-3" />
                      <span>비고</span>
                      {memoInput.trim() && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      )}
                      {isMemoExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>

                    <span className="bg-blue-600 text-white font-bold px-2 py-0.5 rounded text-[11px] shadow-xs">
                      현재: {formatStatusLabel(searchState.work.status, searchState.work.season)}
                    </span>
                  </div>
                </div>
                
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-blue-800 font-medium">
                  <span>
                    📌 본 날짜: <strong>{new Date(searchState.work.last_read_at || searchState.work.updated_at || searchState.work.created_at || '').toLocaleDateString()}</strong>
                  </span>
                  <span className="text-blue-300">|</span>
                  <span>
                    💾 저장: <strong>{new Date(searchState.work.updated_at || searchState.work.created_at || '').toLocaleDateString()}</strong>
                  </span>
                </div>
              </div>
            )}

            {!loading && searchState.type === 'NEW_WORK' && (
              <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-xs sm:text-sm text-emerald-900">
                <div className="font-extrabold text-emerald-800 text-sm flex items-center justify-between gap-2">
                  <span>⭕ 미등록 신규 작품입니다.</span>
                  <button
                    type="button"
                    onClick={() => setIsMemoExpanded((prev) => !prev)}
                    className={`relative inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-extrabold border transition-all active:scale-95 ${
                      isMemoExpanded || memoInput.trim()
                        ? 'bg-amber-100 text-amber-900 border-amber-400 shadow-2xs'
                        : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    <span>비고</span>
                    {memoInput.trim() && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    )}
                    {isMemoExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>
                <p className="text-[11px] text-emerald-700 mt-0.5 flex items-center gap-1">
                  <span>회차 및 분류 선택 후</span>
                  <kbd className="px-1.5 py-0.2 bg-emerald-100 border border-emerald-300 rounded text-[10px] font-mono font-bold text-emerald-800">Alt+1</kbd>
                  <span>을 누르세요.</span>
                </p>
              </div>
            )}

            {/* [비고] 버튼 클릭 시 바로 아래 펼쳐지는 인라인 메모 입력창 */}
            {isMemoExpanded && (
              <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-2.5 space-y-1.5 animate-fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-amber-900 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-amber-600" />
                    <span>작품 비고 (메모)</span>
                  </span>
                  <div className="flex items-center gap-2">
                    {memoInput.trim() && (
                      <button
                        type="button"
                        onClick={() => setMemoInput('')}
                        className="text-[10px] text-slate-500 hover:text-rose-600 font-bold"
                      >
                        비우기
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsMemoExpanded(false)}
                      className="text-[10px] text-amber-800 hover:text-amber-950 font-extrabold px-1.5 py-0.5 bg-amber-200/70 rounded"
                    >
                      접기
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  disabled={searchState.type === 'IDLE'}
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  placeholder={
                    searchState.type === 'IDLE'
                      ? '먼저 위에서 작품을 검색하거나 새 제목을 입력하세요.'
                      : '메모를 입력하세요... (신규 등록 또는 이동/수정 시 함께 저장됩니다)'
                  }
                  className="w-full p-2 bg-white border border-amber-200 rounded-lg text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none leading-relaxed disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
              </div>
            )}
          </div>
        </section>

        {/* 모바일 전용: 첫 번째·두 번째 카드 사이에 플로팅 버튼 자리 확보 (버튼은 두 번째 카드 위쪽 바깥에 표시) */}
        {(searchState.type === 'NEW_WORK' || searchState.type === 'EXACT_MATCH') && (
          <div className="sm:hidden h-7" aria-hidden="true" />
        )}

        {/* 2 & 3. 상단 회차 및 분류 구역 */}
        <section className={`bg-white border ${themeStyles.cardBorder} rounded-2xl p-3.5 sm:p-4 shadow-sm space-y-3 transition-colors relative z-20`}>
          
          <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
            <div>
              <label className="text-[11px] sm:text-xs font-bold text-slate-700 mb-1 flex items-center justify-between whitespace-nowrap">
                <span>최신 회차 (전체)</span>
                <span className="text-[9px] sm:text-[10px] text-slate-400 font-normal hidden sm:inline">🖱️ 휠 조절</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                onWheel={(e) => handleInputWheel(e, 'TOTAL')}
                onFocus={() => {
                  if (episodeInput === '0') setEpisodeInput('');
                }}
                onBlur={() => {
                  if (episodeInput.trim() === '') setEpisodeInput('0');
                }}
                className="w-full p-2.5 border border-slate-300 rounded-xl font-extrabold text-base bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 placeholder-slate-400 transition-all cursor-text"
                placeholder="최신화"
                value={episodeInput}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '');
                  setEpisodeInput(val);
                }}
                title="터치하여 직접 입력하거나 휠로 조절"
              />
            </div>

            <div>
              <label className="text-[11px] sm:text-xs font-bold text-amber-900 mb-1 flex items-center justify-between whitespace-nowrap">
                <span className="flex items-center gap-1">
                  <Bookmark className="w-3.5 h-3.5 fill-amber-500 text-amber-600 shrink-0" />
                  <span>내가 본 회차</span>
                </span>
                <span className="text-[9px] sm:text-[10px] text-amber-700 font-normal hidden sm:inline">🖱️ 휠 조절</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                onWheel={(e) => handleInputWheel(e, 'MY')}
                onFocus={() => {
                  if (myEpisodeInput === '0') setMyEpisodeInput('');
                }}
                onBlur={() => {
                  if (myEpisodeInput.trim() === '') setMyEpisodeInput('0');
                }}
                className="w-full p-2.5 border border-amber-500 bg-amber-50/90 rounded-xl font-black text-base text-amber-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-600 placeholder-amber-400 transition-all cursor-text"
                placeholder="보던 위치"
                value={myEpisodeInput}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '');
                  setMyEpisodeInput(val);
                }}
                title="터치하여 직접 입력하거나 휠로 조절"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-xs font-bold text-slate-700">
                분류 선택 {selectedStatus && <span className="text-indigo-600 font-extrabold">({formatStatusLabel(selectedStatus, seasonInput ? Number(seasonInput) : null)})</span>}
              </label>
              <span className="text-[10px] text-slate-400">버튼 클릭</span>
            </div>

            {searchState.type === 'NEW_WORK' && (
              <div className="grid grid-cols-3 gap-1.5">
                {NEW_WORK_STATUS_OPTIONS.map((opt) => {
                  const isSelected = selectedStatus === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelectedStatus(opt)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 ${
                        isSelected
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm scale-[1.02]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {searchState.type === 'EXACT_MATCH' && (
              <div className="grid grid-cols-3 gap-1.5">
                {UPDATE_STATUS_BUTTONS.map((btn) => {
                  const isBoughtActive = selectedStatus.startsWith('본거_');
                  const isSelected = btn === '본거' ? isBoughtActive : (selectedStatus === btn || selectedStatus === `본거_${btn}`.replace('본거_시즌 완결', '본거_시즌완결'));
                  
                  return (
                    <button
                      key={btn}
                      type="button"
                      onClick={() => handleSelectUpdateStatus(btn)}
                      className={`py-2 px-1.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 ${
                        btn === '본거'
                          ? isBoughtActive
                            ? 'bg-purple-600 text-white border-purple-600 shadow-sm scale-[1.02]'
                            : 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'
                          : isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm scale-[1.02]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span className="truncate">{btn === '본거' ? '⭐ 본거' : btn}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 시즌 번호 입력: 연재중 / 시즌 완결 / 휴재 (본거 포함) 분류일 때만 표시 */}
            {searchState.type !== 'IDLE' && isSeasonStatus(selectedStatus) && (
              <div className="mt-2 flex items-center gap-2 p-2 bg-indigo-50/60 border border-indigo-200 rounded-xl">
                <span className="text-xs font-bold text-indigo-800 shrink-0">시즌</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSeasonInput((prev) => {
                        const next = (Number(prev) || 0) - 1;
                        return next >= 1 ? String(next) : '';
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-black active:scale-95"
                    aria-label="시즌 1 줄이기"
                  >
                    −
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={seasonInput}
                    placeholder="없음"
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9]/g, '').replace(/^0+/, '');
                      setSeasonInput(val);
                    }}
                    className="w-12 h-8 text-center rounded-lg bg-white border border-indigo-200 text-sm font-black text-indigo-900 placeholder:text-slate-300 placeholder:font-bold"
                    aria-label="시즌 번호"
                  />
                  <button
                    type="button"
                    onClick={() => setSeasonInput((prev) => String((Number(prev) || 0) + 1))}
                    className="w-8 h-8 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-black active:scale-95"
                    aria-label="시즌 1 늘리기"
                  >
                    +
                  </button>
                </div>
                <span className="text-[10px] text-slate-500 truncate min-w-0">
                  {seasonInput ? `→ ${formatStatusLabel(selectedStatus, Number(seasonInput))}` : '시즌이 없으면 비워 두세요'}
                </span>
              </div>
            )}

            {searchState.type === 'IDLE' && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-400 text-center">
                작품 검색 완료 후 선택할 수 있는 분류 버튼이 활성화됩니다.
              </div>
            )}
          </div>

          {errorMessage && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 우측 날개 플로팅 버튼
              - PC(sm 이상): 카드 바깥에 글자 버튼을 세로로 펼쳐 둠 (기존과 동일)
              - 모바일 신규: 아이콘만 있는 원형 [신규 등록] 버튼 하나
              - 모바일 기존 작품: ⚡ 버튼을 누르면 왼쪽에 [이동/수정] 아래 [삭제]가 세로로 펼쳐짐 */}
          {searchState.type === 'NEW_WORK' && (
            <aside
              aria-label="빠른 실행 메뉴"
              className="absolute right-1 -top-[50px] sm:-right-24 sm:top-20 z-40 flex flex-col gap-2 pointer-events-auto"
            >
              <button
                type="button"
                onClick={handleRegister}
                aria-label="신규 등록"
                className={`flex items-center justify-center gap-1.5 w-10 h-10 rounded-full sm:w-auto sm:h-auto sm:px-3.5 sm:py-3 sm:rounded-2xl font-bold text-xs shadow-2xl backdrop-blur-md transition-all active:scale-95 border ${themeStyles.secondaryBtn} text-white border-emerald-400/50 shadow-emerald-500/40`}
                title="신규 등록 (Alt+1)"
              >
                <PlusCircle className="w-5 h-5 shrink-0" />
                <span className="hidden sm:inline">신규 등록</span>
              </button>
            </aside>
          )}

          {searchState.type === 'EXACT_MATCH' && (
            <aside
              ref={quickMenuRef}
              aria-label="빠른 실행 메뉴"
              className="absolute right-1 -top-[50px] sm:-right-24 sm:top-20 z-40 flex flex-row-reverse items-start gap-2 sm:flex-col sm:items-stretch pointer-events-auto"
            >
              {/* 모바일 전용 ⚡ 토글 버튼 */}
              <button
                type="button"
                onClick={() => setIsQuickMenuOpen((prev) => !prev)}
                aria-label={isQuickMenuOpen ? '빠른 실행 메뉴 닫기' : '빠른 실행 메뉴 열기'}
                aria-expanded={isQuickMenuOpen}
                className={`sm:hidden flex items-center justify-center w-10 h-10 rounded-full shadow-2xl backdrop-blur-md transition-all active:scale-95 border text-white ${
                  isQuickMenuOpen
                    ? 'bg-slate-700 border-slate-500/50 shadow-slate-500/40'
                    : `${themeStyles.primaryBtn} border-indigo-400/50 shadow-indigo-500/40`
                }`}
              >
                {isQuickMenuOpen ? <X className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
              </button>

              {/* 실행 버튼들: 모바일은 펼쳤을 때만 ⚡ 왼쪽에 세로로(이동/수정 → 삭제), PC는 항상 세로 */}
              <div
                className={`${isQuickMenuOpen ? 'flex animate-fade-in' : 'hidden'} sm:flex flex-col gap-2`}
              >
                {canRegisterNew && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsQuickMenuOpen(false);
                      handleRegister();
                    }}
                    className={`flex items-center gap-1.5 px-3 py-2.5 sm:px-3.5 sm:py-3 rounded-2xl font-bold text-xs shadow-2xl backdrop-blur-md transition-all active:scale-95 border whitespace-nowrap ${themeStyles.secondaryBtn} text-white border-emerald-400/50 shadow-emerald-500/40`}
                    title="고친 제목을 새 작품으로 등록 (Alt+1)"
                  >
                    <PlusCircle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                    <span className="inline">신규 등록</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickMenuOpen(false);
                    handleMoveOrUpdate();
                  }}
                  className={`flex items-center gap-1.5 px-3 py-2.5 sm:px-3.5 sm:py-3 rounded-2xl font-bold text-xs shadow-2xl backdrop-blur-md transition-all active:scale-95 border whitespace-nowrap ${themeStyles.primaryBtn} text-white border-indigo-400/50 shadow-indigo-500/40`}
                  title="이동 / 수정 (Alt+2)"
                >
                  <ArrowRightLeft className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span className="inline">이동/수정</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsQuickMenuOpen(false);
                    handleDeleteWork();
                  }}
                  className="flex items-center gap-1.5 px-3 py-2.5 sm:px-3.5 sm:py-3 rounded-2xl font-bold text-xs shadow-2xl backdrop-blur-md transition-all active:scale-95 border whitespace-nowrap bg-rose-600 hover:bg-rose-700 text-white border-rose-400/50 shadow-rose-500/40"
                  title="데이터베이스에서 완전히 삭제"
                >
                  <Trash2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span className="inline">삭제</span>
                </button>
              </div>
            </aside>
          )}

        </section>

        {logs.length > 0 && (
          <section className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Clock className={`w-3.5 h-3.5 ${themeStyles.accentText}`} />
              <span>최근 검색 기록</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {logs.map((item: string, idx: number) => (
                <button
                  key={idx}
                  onClick={() => { setSearchInput(item); executeSearch(item); }}
                  className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium rounded-lg border border-slate-200 transition-all active:scale-95 shadow-2xs"
                >
                  #{item}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 📚 목록 상자 */}
        <section 
          ref={cardBoxRef}
          style={position ? {
            position: 'fixed',
            left: `${position.x}px`,
            top: `${position.y}px`,
            width: '100%',
            maxWidth: '576px',
            zIndex: 30
          } : {}}
          className={`bg-white border ${themeStyles.cardBorder} rounded-2xl p-3 sm:p-4 shadow-xl space-y-3 transition-colors`}
        >
          {/* 상단 드래그 헤더 + [필터] 팝오버 버튼 + 정렬 드롭다운 */}
          <div 
            onMouseDown={(e) => startDraggingBox(e.clientX, e.clientY, e.target as HTMLElement)}
            onTouchStart={(e) => {
              if (e.touches.length > 0) {
                startDraggingBox(e.touches[0].clientX, e.touches[0].clientY, e.target as HTMLElement);
              }
            }}
            className="flex items-center justify-between text-xs font-bold text-slate-700 cursor-move select-none p-1 -m-1 rounded-t-xl hover:bg-slate-50 transition-colors group touch-none gap-1 relative"
            title="손가락/마우스로 잡고 끌면 원하는 위치로 이동합니다."
          >
            <span className="flex items-center gap-1 shrink-0 whitespace-nowrap text-[11px] sm:text-xs">
              <Move className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 transition-colors hidden sm:inline" />
              <Layers className={`w-3.5 h-3.5 ${themeStyles.accentText}`} />
              <span>전체 목록 ({filteredAndSortedWorks.length})</span>
            </span>

            {/* 오른쪽 버튼 묶음: 남는 폭 안에서만 차지 (정렬 상자가 줄어들어 카드 밖으로 밀려나지 않음) */}
            <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1" data-no-drag="true">
              {/* [필터] 팝오버 트리거 버튼 (평소 높이를 차지하지 않음) */}
              <div className="relative shrink-0" ref={filterPopoverRef}>
                <button
                  ref={filterButtonRef}
                  type="button"
                  onClick={() => setIsFilterOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] sm:text-xs font-extrabold border transition-all active:scale-95 cursor-pointer ${
                    activeFilterCount > 0
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : isFilterOpen
                        ? 'bg-slate-200 text-slate-800 border-slate-300'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="다중 필터 및 내 커스텀 필터 설정"
                >
                  <Filter className="w-3 h-3 shrink-0" />
                  <span>필터</span>
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 py-0.2 bg-white text-indigo-700 rounded-full text-[10px] font-black leading-none">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {/* 클릭 시 아래로 겹쳐서 열리는 필터 설정 팝오버 */}
                {isFilterOpen && filterPopoverStyle && (
                  <div
                    style={filterPopoverStyle}
                    className="bg-white border border-slate-300 rounded-2xl shadow-2xl z-50 p-3.5 space-y-3 text-left cursor-default overflow-y-auto overscroll-contain touch-auto"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                        <Filter className="w-3.5 h-3.5 text-indigo-600" />
                        <span>다중 조건 필터 (중복 선택)</span>
                      </span>
                      <div className="flex items-center gap-2">
                        {activeFilterCount > 0 && (
                          <button
                            type="button"
                            onClick={resetAllFilters}
                            className="text-[11px] font-bold text-rose-600 hover:underline"
                          >
                            전체 해제
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsFilterOpen(false)}
                          className="p-0.5 rounded-full hover:bg-slate-100 text-slate-500"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 1. 기본 필터 칩 */}
                    <div className="space-y-1.5">
                      <span className="block text-[10px] font-bold text-slate-400">기본 필터</span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleBuiltInFilter('unread')}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1 ${
                            builtInFilters.unread
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {builtInFilters.unread && <Check className="w-3 h-3" />}
                          <span>📖 안 본 회차</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleBuiltInFilter('hasMemo')}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1 ${
                            builtInFilters.hasMemo
                              ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {builtInFilters.hasMemo && <Check className="w-3 h-3" />}
                          <span>📝 비고 있음</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleBuiltInFilter('overRead')}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1 ${
                            builtInFilters.overRead
                              ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {builtInFilters.overRead && <Check className="w-3 h-3" />}
                          <span>🚨 회차 초과</span>
                        </button>
                      </div>
                    </div>

                    {/* 2. 내가 만든 커스텀 필터 목록 */}
                    <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400">
                          내 커스텀 필터 ({customFilters.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsAddingCustomFilter((prev) => !prev)}
                          className="text-[11px] font-extrabold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-0.5"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{isAddingCustomFilter ? '닫기' : '새 필터 만들기'}</span>
                        </button>
                      </div>

                      {customFilters.length === 0 && !isAddingCustomFilter && (
                        <p className="text-[11px] text-slate-400 italic py-1">
                          추가된 커스텀 필터가 없습니다. 우측 버튼을 눌러 직접 만들어 보세요.
                        </p>
                      )}

                      {customFilters.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {customFilters.map((cf) => {
                            const isActive = activeCustomFilterIds.includes(cf.id);
                            return (
                              <div
                                key={cf.id}
                                onClick={() => toggleCustomFilter(cf.id)}
                                className={`inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition-all ${
                                  isActive
                                    ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                                    : 'bg-purple-50/70 text-purple-900 border-purple-200 hover:bg-purple-100'
                                }`}
                              >
                                {isActive && <Check className="w-3 h-3 shrink-0" />}
                                <span>{cf.label}</span>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteCustomFilter(cf.id, e)}
                                  className={`p-0.5 rounded-full transition-colors ${
                                    isActive ? 'hover:bg-purple-500 text-purple-200' : 'hover:bg-purple-200 text-purple-400'
                                  }`}
                                  title="커스텀 필터 삭제"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* 3. 새 커스텀 필터 생성 폼 */}
                      {isAddingCustomFilter && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2 mt-1.5">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-1">조건 종류</label>
                            <select
                              value={newFilterType}
                              onChange={(e) => {
                                setNewFilterType(e.target.value as CustomFilterType);
                                setNewFilterValue('');
                              }}
                              className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
                            >
                              {CUSTOM_FILTER_TYPE_OPTIONS.map((opt) => (
                                <option key={opt.type} value={opt.type}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {!selectedCustomTypeMeta?.noValue && (
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-1">조건 값</label>
                              <input
                                type={selectedCustomTypeMeta?.isNumber ? 'number' : 'text'}
                                value={newFilterValue}
                                onChange={(e) => setNewFilterValue(e.target.value)}
                                placeholder={selectedCustomTypeMeta?.placeholder}
                                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500"
                              />
                            </div>
                          )}

                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-1">
                              버튼 이름 (비워두면 자동 생성)
                            </label>
                            <input
                              type="text"
                              value={newFilterLabel}
                              onChange={(e) => setNewFilterLabel(e.target.value)}
                              placeholder="예: 10화 이상 밀림"
                              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-indigo-500"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={handleAddCustomFilter}
                            className={`w-full py-2 rounded-lg text-xs font-extrabold text-white shadow-xs transition-all active:scale-95 ${themeStyles.primaryBtn}`}
                          >
                            + 필터 칩 추가 및 적용
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 📂 제목 파일 비교 버튼 */}
              <button
                type="button"
                onClick={handleCompareButton}
                className={`relative shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] sm:text-xs font-extrabold border transition-all active:scale-95 cursor-pointer ${
                  remainingNewTitles.length > 0
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
                title="제목 텍스트 파일을 올려 아직 없는 제목만 골라냅니다."
              >
                <FileSearch className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">제목 비교</span>
                {remainingNewTitles.length > 0 && (
                  <span className="px-1.5 bg-emerald-600 text-white rounded-full text-[10px] font-black leading-[14px]">
                    {remainingNewTitles.length}
                  </span>
                )}
              </button>
              <input
                ref={compareFileInputRef}
                type="file"
                accept=".txt,text/plain"
                onChange={handleCompareFile}
                className="hidden"
              />

              {/* 1차/2차 스마트 정렬 드롭다운 */}
              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                className="min-w-0 w-full max-w-[230px] truncate bg-slate-50 border border-slate-200 text-slate-700 text-[11px] sm:text-xs rounded-lg px-1.5 sm:px-2 py-1 focus:outline-none focus:border-indigo-500 cursor-pointer font-bold shadow-2xs"
                title="동점일 경우 최근 본 날짜 및 가나다순으로 2차 자동 정렬됩니다"
              >
                <optgroup label="── 내가 본 날짜 ──">
                  <option value="read_desc">📌 최근 본 날짜순 (최신순)</option>
                  <option value="read_asc">⏳ 오래전 본 날짜순 (오래된순)</option>
                </optgroup>
                <optgroup label="── 미열람 회차 (2차: 최근순) ──">
                  <option value="unread_desc">📉 안 본 회차 많은순</option>
                  <option value="unread_asc">📈 안 본 회차 적은순</option>
                </optgroup>
                <optgroup label="── 데이터 저장일 ──">
                  <option value="saved_desc">💾 최근 저장일순 (최신순)</option>
                  <option value="saved_asc">🗄️ 오래된 저장일순 (오래된순)</option>
                </optgroup>
                <optgroup label="── 작품 이름 ──">
                  <option value="title_asc">🔤 이름순 (ㄱ-ㅎ)</option>
                  <option value="title_desc">🔡 이름순 (ㅎ-ㄱ)</option>
                </optgroup>
                <optgroup label="── 전체 회차 ──">
                  <option value="ep_desc">🔼 전체 회차 높은순</option>
                  <option value="ep_asc">🔽 전체 회차 낮은순</option>
                </optgroup>
              </select>

              {position && (
                <button
                  onClick={() => setPosition(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-md transition-all shrink-0"
                  title="기본 중앙 위치로 복원"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 상태 탭 영역 */}
          <div 
            ref={tabsRef}
            onMouseDown={(e) => handleTabStart(e.pageX)}
            onMouseMove={(e) => handleTabMove(e.pageX)}
            onMouseUp={handleTabEnd}
            onMouseLeave={handleTabEnd}
            onTouchStart={(e) => e.touches.length > 0 && handleTabStart(e.touches[0].pageX)}
            onTouchMove={(e) => e.touches.length > 0 && handleTabMove(e.touches[0].pageX)}
            onTouchEnd={handleTabEnd}
            onWheel={handleTabWheel}
            className="flex gap-1.5 overflow-x-auto pb-2 bg-slate-100 p-1.5 rounded-xl text-xs font-bold cursor-grab active:cursor-grabbing select-none"
          >
            {STATUS_TABS.map((tab) => {
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabClick(tab.id)}
                  className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 transition-all ${
                    isActive
                      ? `${themeStyles.headerBg} text-white shadow-xs`
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/50'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* 하단 카드 목록 */}
          <div 
            style={{ height: `${listHeight}px` }} 
            className="space-y-1.5 overflow-y-auto pr-0.5 transition-[height] duration-75"
          >
            {filteredAndSortedWorks.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 italic">
                조건에 해당하는 작품이 없습니다.
              </div>
            ) : (
              filteredAndSortedWorks.map((work) => {
                const myEp = work.my_episode || 0;
                const totalEp = work.episode || 0;
                const isError = myEp > totalEp;
                const remainingFireDays = getFireRemainingDays(work);
                const dateInfo = formatWorkDate(work.last_read_at || work.updated_at || work.created_at);
                const workMemo = (work.memo || '').trim();
                const hasMemo = workMemo.length > 0;

                return (
                  <div 
                    key={work.id}
                    onClick={() => handleSelectSuggestion(work)}
                    className="p-1.5 sm:p-2 bg-slate-50/90 hover:bg-slate-100 border border-slate-200/90 rounded-xl flex flex-col items-stretch gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2 cursor-pointer transition-all active:scale-[0.99] group shadow-2xs min-h-[48px]"
                    title="클릭 시 상단 편집창으로 로드 및 제목 복사"
                  >
                    {/* 제목 + 비고 아이콘 (모바일: 윗줄 전체 폭 · PC: 왼쪽) */}
                    <div className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto sm:flex-1 sm:my-auto sm:pr-1">
                      {/* PC: D-day 배지를 제목 왼쪽에 별도 칸으로 */}
                      {remainingFireDays !== null && (
                        <span 
                          className={`hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${
                            remainingFireDays <= 1 
                              ? 'bg-rose-100 text-rose-700 border border-rose-300 animate-pulse' 
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}
                          title={`신규 탭 유지 기한: ${remainingFireDays}일 남음`}
                        >
                          <Flame className="w-3 h-3 fill-current shrink-0" />
                          <span>{remainingFireDays === 0 ? 'D-Day' : `D-${remainingFireDays}`}</span>
                        </span>
                      )}

                      <span className="font-bold text-sm text-slate-900 group-hover:text-indigo-600 leading-tight min-w-0 flex-1 truncate sm:flex-initial sm:whitespace-normal sm:line-clamp-2">
                        {/* 모바일: D-day 배지를 제목 글자 맨 앞에 붙여서 한 흐름으로 표시 (제목 폭 확보) */}
                        {remainingFireDays !== null && (
                          <span
                            className={`sm:hidden inline-flex items-center gap-0.5 px-1 mr-1 rounded text-[10px] font-black align-[1px] leading-[16px] ${
                              remainingFireDays <= 1
                                ? 'bg-rose-100 text-rose-700 border border-rose-300'
                                : 'bg-amber-100 text-amber-800 border border-amber-300'
                            }`}
                            title={`신규 탭 유지 기한: ${remainingFireDays}일 남음`}
                          >
                            <Flame className="w-2.5 h-2.5 fill-current shrink-0" />
                            {remainingFireDays === 0 ? 'D-Day' : `D-${remainingFireDays}`}
                          </span>
                        )}
                        {work.title}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setQuickMemoModal({
                            isOpen: true,
                            targetWork: work,
                            text: workMemo
                          });
                        }}
                        className={`relative p-1 rounded-md border transition-all shrink-0 active:scale-90 ${
                          hasMemo
                            ? 'bg-amber-100/90 text-amber-800 border-amber-300 hover:bg-amber-200'
                            : 'bg-white/80 text-slate-400 border-slate-200 hover:text-slate-600 hover:bg-slate-200/70'
                        }`}
                        title={hasMemo ? `비고 보기/수정: ${workMemo}` : '비고 추가'}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {hasMemo && (
                          <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-500" />
                        )}
                      </button>

                      <Copy className="w-3.5 h-3.5 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 hidden sm:inline" />
                    </div>

                    {/* 회차 + 상태 (모바일: 아랫줄 한 줄 · PC: 오른쪽 2층, 190px 너비) */}
                    <div className="flex flex-row items-center gap-1 w-full sm:w-auto sm:flex-col sm:items-end sm:gap-0.5 shrink-0 whitespace-nowrap sm:my-auto">
                      
                      {/* 회차 박스 */}
                      <div className={`border rounded-md text-[10px] sm:text-[11px] font-bold shadow-2xs flex items-center font-mono tabular-nums w-[128px] shrink-0 sm:w-[190px] justify-between overflow-hidden select-none pointer-events-none ${getEpisodeBoxStyle(myEp, totalEp)}`}>
                        <div 
                          onWheel={(e) => handleListWheel(e, work, 'MY')}
                          className="px-1.5 py-0.5 bg-amber-50/50 hover:bg-amber-100/80 transition-colors flex-1 text-left pointer-events-auto"
                          title="마우스 휠로 본 회차 조절 / 클릭 시 상단 편집창 로드"
                        >
                          <span className={`font-black truncate ${isError ? 'text-rose-700' : 'text-amber-900'}`}>
                            📌 {myEp}화
                          </span>
                        </div>

                        <span className="text-slate-300 font-normal shrink-0">/</span>

                        <div 
                          onWheel={(e) => handleListWheel(e, work, 'TOTAL')}
                          className="px-1.5 py-0.5 hover:bg-slate-200/60 transition-colors flex-1 text-right pointer-events-auto"
                          title="마우스 휠로 전체 회차 조절 / 클릭 시 상단 편집창 로드"
                        >
                          <span className="truncate text-slate-800 font-extrabold">
                            {totalEp}화
                          </span>
                        </div>
                      </div>
                      
                      {/* +1 버튼 + 상태 태그 (모바일: 남은 폭 전부 사용) */}
                      <div className="flex items-center gap-1 flex-1 min-w-0 sm:flex-none sm:w-[190px] justify-end">
                        <button
                          onClick={(e) => handleQuickIncrementMyEpisode(work, e)}
                          className="px-1.5 py-0.5 bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black rounded border border-amber-600 transition-all flex items-center gap-0.5 shadow-xs shrink-0 active:scale-95"
                          title="내가 본 회차 +1화 빠른 증가"
                        >
                          <Plus className="w-2.5 h-2.5" />1
                        </button>

                        <span className="flex-1 min-w-0 py-0.5 px-1.5 text-[11px] bg-slate-200/90 text-slate-800 rounded font-bold border border-slate-300/60 text-center truncate flex items-center justify-center gap-1">
                          <span className="truncate min-w-0">{formatStatusLabel(work.status, work.season)}</span>
                          {dateInfo && (
                            <span className={`shrink-0 text-[10px] font-mono ${dateInfo.isThisYear ? 'text-indigo-700 font-black' : 'text-amber-700 font-bold'}`}>
                              ({dateInfo.text})
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 높이 조절 손잡이 */}
          <div
            onMouseDown={(e) => startResizing(e.clientY)}
            onTouchStart={(e) => {
              if (e.touches.length > 0) {
                startResizing(e.touches[0].clientY);
              }
            }}
            className="w-full pt-1.5 pb-1 cursor-row-resize flex flex-col items-center justify-center hover:bg-slate-100/80 rounded-b-xl border-t border-slate-100 transition-colors group touch-none"
            title="위아래로 끌면 목록 높이를 늘리거나 줄일 수 있습니다."
          >
            <GripHorizontal className="w-6 h-6 text-slate-400 group-hover:text-indigo-600 transition-colors" />
          </div>
        </section>

      </main>

      {/* 하단 전체 목록에서 [📝] 아이콘 직접 터치 시 열리는 즉시 수정 팝업 */}
      {/* 📂 제목 파일 비교 창 */}
      {isCompareOpen && compareResult && (
        <div
          onClick={() => setIsCompareOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start justify-center px-3 pt-[6dvh] pb-3 sm:px-4 sm:pt-[7vh] animate-fade-in"
        >
          {/* 위쪽 위치를 고정: 제목을 등록·삭제해도 창이 가운데로 움직이지 않고 아래쪽만 줄어듦 */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[520px] h-[86dvh] sm:h-auto sm:max-h-[86vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
          >
            {/* 머리 */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 shrink-0">
              <FileSearch className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold text-slate-900">제목 파일 비교</div>
                <div className="text-[10px] text-slate-400 font-bold truncate">{compareResult.fileName}</div>
              </div>
              <button
                type="button"
                onClick={() => compareFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0"
              >
                <Upload className="w-3 h-3" />새 파일
              </button>
              <button
                type="button"
                onClick={() => setIsCompareOpen(false)}
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 요약 */}
            <div className="grid grid-cols-3 gap-1.5 px-4 pt-3 shrink-0">
              <div className="bg-slate-50 rounded-lg py-1.5 text-center">
                <div className="text-base font-black text-slate-800">{compareResult.totalCount}</div>
                <div className="text-[10px] font-bold text-slate-500">파일 제목</div>
              </div>
              <div className="bg-slate-50 rounded-lg py-1.5 text-center">
                <div className="text-base font-black text-slate-800">
                  {compareResult.totalCount - remainingNewTitles.length - (compareResult.removedCount || 0)}
                </div>
                <div className="text-[10px] font-bold text-slate-500">이미 있음</div>
              </div>
              <div className="bg-emerald-50 rounded-lg py-1.5 text-center">
                <div className="text-base font-black text-emerald-700">{remainingNewTitles.length}</div>
                <div className="text-[10px] font-bold text-emerald-700">새 제목</div>
              </div>
            </div>

            {(compareResult.removedCount || 0) > 0 && (
              <p className="px-4 pt-1.5 text-[10px] font-bold text-slate-400 text-right shrink-0">
                등록하지 않기로 뺀 제목 {compareResult.removedCount}개
              </p>
            )}

            {/* 방식 선택 */}
            <div className="grid grid-cols-2 gap-1 mx-4 mt-2.5 p-1 bg-slate-100 rounded-xl shrink-0 text-xs font-extrabold">
              {([
                ['ONE', '하나씩 확인'],
                ['BULK', '한꺼번에 등록']
              ] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCompareMode(mode)}
                  className={`py-1.5 rounded-lg transition-all ${
                    compareMode === mode ? 'bg-white text-indigo-700 shadow-xs border border-indigo-200' : 'text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* 목록 */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-2.5 space-y-1.5">
              {remainingNewTitles.length === 0 ? (
                <div className="py-10 text-center text-xs font-bold text-slate-400 space-y-2">
                  <div>🎉 새 제목을 모두 등록했습니다.</div>
                  <button
                    type="button"
                    onClick={handleClearCompare}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600"
                  >
                    비교 결과 지우기
                  </button>
                </div>
              ) : compareMode === 'ONE' ? (
                remainingNewTitles.map((title) => (
                  <div
                    key={title}
                    className="border border-slate-200 rounded-xl px-2.5 py-2 flex flex-col gap-1.5"
                  >
                    {/* 윗줄: 제목 + 복사 + 빼기 */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-bold text-slate-900 truncate min-w-0 flex-1" title={title}>
                        {title}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(title, `📋 '${title}' 복사됨`)}
                        className="p-1 rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 shrink-0"
                        aria-label="제목 복사"
                        title="제목 복사"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCompareTitle(title)}
                        className="p-1 rounded-md border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 shrink-0"
                        aria-label="목록에서 빼기"
                        title="등록하지 않음 · 목록에서 빼기"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {/* 아랫줄: 검색 사이트(왼쪽) + 등록(오른쪽 끝) */}
                    <div className="flex items-center gap-1 min-w-0">
                      {TITLE_SEARCH_SITES.map((site) => (
                        <a
                          key={site.label}
                          href={site.url(title)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-1.5 py-1 rounded-md border border-slate-200 text-[10px] font-bold text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                        >
                          {site.label}
                        </a>
                      ))}
                      <button
                        type="button"
                        onClick={() => handleCompareRegisterOne(title)}
                        className="ml-auto shrink-0 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold whitespace-nowrap active:scale-95"
                      >
                        등록
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <>
                  <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-indigo-600"
                      checked={bulkSelectedTitles.length === remainingNewTitles.length}
                      onChange={(e) => setBulkExcluded(e.target.checked ? [] : [...remainingNewTitles])}
                    />
                    전체 선택 ({bulkSelectedTitles.length}/{remainingNewTitles.length})
                  </label>
                  {remainingNewTitles.map((title) => {
                    const checked = !bulkExcluded.includes(title);
                    return (
                      <label
                        key={title}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border cursor-pointer ${
                          checked ? 'border-indigo-200 bg-indigo-50/40' : 'border-slate-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="w-4 h-4 accent-indigo-600 shrink-0"
                          checked={checked}
                          onChange={() =>
                            setBulkExcluded((prev) =>
                              prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title]
                            )
                          }
                        />
                        <span className="text-sm font-bold text-slate-900 truncate min-w-0 flex-1">{title}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleRemoveCompareTitle(title);
                          }}
                          className="p-1 rounded-md border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 shrink-0"
                          aria-label="목록에서 빼기"
                          title="등록하지 않음 · 목록에서 빼기"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </label>
                    );
                  })}
                </>
              )}
            </div>

            {/* 아래 고정 버튼 */}
            {remainingNewTitles.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-100 shrink-0 space-y-1.5">
                {compareMode === 'BULK' && (
                  <p className="text-[10px] font-bold text-slate-400 text-center">
                    회차 0화 · 분류 연재중으로 등록 · 7일간 신규 탭에 모입니다
                  </p>
                )}
                <div className="flex gap-2">
                  {compareMode === 'ONE' && (
                    <button
                      type="button"
                      onClick={() => copyText(remainingNewTitles.join('\n'), `📋 새 제목 ${remainingNewTitles.length}개 복사됨`)}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-extrabold text-slate-700"
                    >
                      <Copy className="w-3.5 h-3.5" />전체 복사
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadNewTitles}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-extrabold text-slate-700"
                  >
                    <Download className="w-3.5 h-3.5" />txt 다운로드
                  </button>
                  {compareMode === 'BULK' && (
                    <button
                      type="button"
                      onClick={handleCompareRegisterBulk}
                      disabled={bulkSelectedTitles.length === 0 || isBulkSaving}
                      className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white text-xs font-extrabold"
                    >
                      {isBulkSaving ? '등록 중…' : `선택한 ${bulkSelectedTitles.length}개 등록`}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {quickMemoModal.isOpen && (
        <div 
          onClick={() => setQuickMemoModal((prev) => ({ ...prev, isOpen: false }))}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                  <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>작품 비고 (메모)</span>
                </div>
                <p className="text-xs font-bold text-indigo-600 truncate mt-0.5">
                  {quickMemoModal.targetWork?.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickMemoModal((prev) => ({ ...prev, isOpen: false }))}
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              autoFocus
              rows={5}
              value={quickMemoModal.text}
              onChange={(e) => setQuickMemoModal((prev) => ({ ...prev, text: e.target.value }))}
              placeholder="작품에 대한 비고나 메모를 입력하세요..."
              className="w-full p-3.5 bg-amber-50/50 border border-amber-300 rounded-2xl text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-amber-500 resize-none leading-relaxed"
            />

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setQuickMemoModal((prev) => ({ ...prev, text: '' }))}
                className="py-3 rounded-xl font-bold text-xs sm:text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all active:scale-95"
              >
                내용 비우기
              </button>
              <button
                type="button"
                onClick={handleSaveQuickMemo}
                className={`py-3 rounded-xl font-extrabold text-xs sm:text-sm text-white shadow-md transition-all active:scale-95 ${themeStyles.primaryBtn}`}
              >
                바로 저장
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 하단 고정 액션 바 */}
      <footer 
        aria-label="화면 하단 고정 메뉴"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xl flex items-center justify-center"
      >
        <div className="w-full max-w-xl grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!canRegisterNew}
            onClick={handleRegister}
            className={`py-3 rounded-xl font-extrabold text-xs sm:text-sm shadow-xs transition-all flex items-center justify-center gap-1.5 border ${
              canRegisterNew
                ? `${themeStyles.secondaryBtn} text-white border-emerald-400/50 shadow-emerald-500/20 active:scale-95 cursor-pointer`
                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
            }`}
          >
            <PlusCircle className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span className="truncate">신규 등록</span>
          </button>

          <button
            type="button"
            disabled={searchState.type !== 'EXACT_MATCH'}
            onClick={handleMoveOrUpdate}
            className={`py-3 rounded-xl font-extrabold text-xs sm:text-sm shadow-xs transition-all flex items-center justify-center gap-1.5 border ${
              searchState.type === 'EXACT_MATCH'
                ? `${themeStyles.primaryBtn} text-white border-indigo-400/50 shadow-indigo-500/20 active:scale-95 cursor-pointer`
                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
            }`}
          >
            <ArrowRightLeft className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span className="truncate">이동/수정</span>
          </button>

          <button
            type="button"
            disabled={searchState.type !== 'EXACT_MATCH'}
            onClick={handleDeleteWork}
            className={`py-3 rounded-xl font-extrabold text-xs sm:text-sm shadow-xs transition-all flex items-center justify-center gap-1.5 border ${
              searchState.type === 'EXACT_MATCH'
                ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-400/50 shadow-rose-500/20 active:scale-95 cursor-pointer'
                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
            }`}
          >
            <Trash2 className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span className="truncate">삭제</span>
          </button>
        </div>
      </footer>

      {/* 토스트 팝업 */}
      {/* ↩️ 되돌리기 스낵바: 하단 고정 바 바로 위 */}
      {undoInfo && (
        <div
          key={undoInfo.key}
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-20 sm:bottom-24 z-40 w-[calc(100%-24px)] max-w-md bg-slate-900/95 text-white px-3.5 py-2.5 rounded-xl shadow-2xl border border-slate-700 animate-fade-in"
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="shrink-0">📌</span>
            <span className="truncate min-w-0 flex-1">
              '{undoInfo.title}' {undoInfo.message}
            </span>
            <button
              type="button"
              onClick={handleUndo}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 active:scale-95 transition-all text-white text-xs font-extrabold"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>되돌리기</span>
            </button>
          </div>
          <UndoProgressBar duration={UNDO_DURATION_MS} />
        </div>
      )}

      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xl z-50 flex items-center gap-2 backdrop-blur-sm border border-slate-700 pointer-events-none animate-fade-in">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

    </div>
  );
}
