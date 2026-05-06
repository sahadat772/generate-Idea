import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { 
  Sparkles, 
  Send, 
  Cpu, 
  Layout, 
  Code2, 
  Workflow, 
  AlertCircle,
  AlertTriangle,
  HelpCircle,
  ChevronRight,
  Target,
  BarChart3,
  Layers,
  History,
  MessageSquare,
  Terminal,
  Share2,
  Download,
  BookOpen,
  User as UserIcon,
  LogOut,
  LogIn,
  Save,
  FolderOpen,
  Trash2,
  Library,
  Plus,
  Star,
  Copy,
  X,
  Menu,
  FileJson,
  Sun,
  Moon,
  Contrast,
  Search,
  Eye,
  EyeOff,
  ShieldAlert,
  Key,
  Lock,
  Bug,
  WifiOff,
  Clock,
  MapPin,
  ServerCrash,
  Maximize2,
  RefreshCw,
  ChevronDown,
  Check,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
  ShieldCheck,
  FileText,
  Users,
  Activity,
  Database,
  CreditCard,
  ShoppingCart,
  QrCode,
  ClipboardList,
  Briefcase,
  Undo2,
  Redo2,
  GripVertical,
  Play,
  Image as ImageIcon,
  DollarSign,
  Info,
  Package,
  Camera,
  Upload,
  X as CloseIcon,
  Home,
  Bird
} from 'lucide-react';
import * as Lucide from 'lucide-react';
import { LiveProvider, LiveEditor, LiveError, LivePreview } from 'react-live';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import ReactMarkdown from 'react-markdown';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, addDoc, query, where, getDocs, deleteDoc, doc, serverTimestamp, orderBy, onSnapshot, updateDoc } from 'firebase/firestore';
import { auth, signInWithGoogle, logout, db, signUpWithEmail, signInWithEmail } from './lib/firebase';
import { setDoc, getDoc } from 'firebase/firestore';
import { GoogleGenAI } from '@google/genai';
import { generateBlueprint, generateCodeForComponent, analyzeCodeForRefactoring, applyRefactorContribution, RefactorSuggestion, RetryStatus } from './services/geminiService';
import { generateImage } from './services/imageService';
import { AIResponse, BlueprintJSON, BlueprintComponent, UserRole } from './types';
import FlowGraph from './components/FlowGraph';
import MermaidChart from './components/MermaidChart';
import { FeedbackModal } from './components/FeedbackModal';
import { cn } from './lib/utils';
import { TEMPLATES } from './constants';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export default function App() {
  const [idea, setIdea] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [blueprint, setBlueprint] = useState<AIResponse | null>(null);
  const [generatedCode, setGeneratedCode] = useState<Record<number, { code: string; test: string }>>({});
  const [currentBlueprintId, setCurrentBlueprintId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [history, setHistory] = useState<{ 
    past: { blueprint: AIResponse, code: Record<number, { code: string; test: string }> }[],
    future: { blueprint: AIResponse, code: Record<number, { code: string; test: string }> }[]
  }>({ past: [], future: [] });

  const pushToHistory = useCallback(() => {
    if (!blueprint) return;
    setHistory(h => ({
      past: [...h.past.slice(-29), { blueprint, code: generatedCode }],
      future: []
    }));
  }, [blueprint, generatedCode]);

  const undo = useCallback(() => {
    if (history.past.length === 0 || !blueprint) return;
    const current = { blueprint, code: generatedCode };
    const previous = history.past[history.past.length - 1];
    setHistory(h => ({
      past: h.past.slice(0, -1),
      future: [current, ...h.future]
    }));
    setBlueprint(previous.blueprint);
    setGeneratedCode(previous.code);
  }, [history.past, blueprint, generatedCode]);

  const redo = useCallback(() => {
    if (history.future.length === 0 || !blueprint) return;
    const current = { blueprint, code: generatedCode };
    const next = history.future[0];
    setHistory(h => ({
      past: [...h.past, current],
      future: h.future.slice(1)
    }));
    setBlueprint(next.blueprint);
    setGeneratedCode(next.code);
  }, [history.future, blueprint, generatedCode]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  // Wrapper for state updates that pushes to history
  const updateBlueprint = useCallback((updater: AIResponse | null | ((prev: AIResponse | null) => AIResponse | null)) => {
    if (blueprint) {
      setHistory(h => ({
        past: [...h.past.slice(-29), { blueprint, code: generatedCode }],
        future: []
      }));
    }
    setBlueprint(updater);
    setIsDirty(true);
  }, [blueprint, generatedCode]);

  const [view, setView] = useState<'landing' | 'login' | 'signup' | 'admin' | 'app' | 'workspace' | 'blog' | 'blog-post' | 'pricing-plans' | 'payment'>('landing');
  const [adminTab, setAdminTab] = useState<'ecosystem' | 'transactions' | 'users' | 'blueprints'>('ecosystem');
  const [users_list, setUsersList] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [all_blueprints, setAllBlueprints] = useState<any[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<{name: string, price: string} | null>(null);
  const [paymentStep, setPaymentStep] = useState<'method' | 'qr' | 'confirm'>('method');
  const [selectedMFS, setSelectedMFS] = useState<'bkash' | 'nagad' | 'rocket' | null>(null);
  const [selectedPost, setSelectedPost] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'flow' | 'mermaid' | 'json' | 'docs' | 'physical' | 'steps'>('flow');
  const [projectTypeFilter, setProjectTypeFilter] = useState<string>('all');
  const [user, setUser] = useState<User | null>(null);
  const [savedBlueprints, setSavedBlueprints] = useState<any[]>([]);
  const [userTemplates, setUserTemplates] = useState<any[]>([]);
  const [reusableComponents, setReusableComponents] = useState<any[]>([]);
  const [librarySearch, setLibrarySearch] = useState('');

  const filteredLibrary = useMemo(() => {
    return reusableComponents.filter(c => 
      c.name.toLowerCase().includes(librarySearch.toLowerCase()) ||
      c.role.toLowerCase().includes(librarySearch.toLowerCase())
    );
  }, [reusableComponents, librarySearch]);

  const generationProgress = useMemo(() => {
    if (!blueprint?.data?.components) return { total: 0, generated: 0, percentage: 0 };
    const total = blueprint.data.components.length;
    const generated = blueprint.data.components.filter((c, idx) => generatedCode[idx]).length;
    return {
      total,
      generated,
      percentage: total > 0 ? Math.round((generated / total) * 100) : 0
    };
  }, [blueprint?.data?.components, generatedCode]);

  const strategicStats = useMemo(() => {
    if (!blueprint?.data?.components) return { totalHours: 0, highPriority: 0, medPriority: 0, lowPriority: 0 };
    return blueprint.data.components.reduce((acc, comp) => {
      acc.totalHours += comp.hours || 0;
      if (comp.priority === 'high') acc.highPriority++;
      else if (comp.priority === 'med') acc.medPriority++;
      else acc.lowPriority++;
      return acc;
    }, { totalHours: 0, highPriority: 0, medPriority: 0, lowPriority: 0 });
  }, [blueprint?.data?.components]);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [isSavingReusable, setIsSavingReusable] = useState<Record<number, boolean>>({});
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [showWorkspace, setShowWorkspace] = useState(false);
  const [generatingCodeFor, setGeneratingCodeFor] = useState<number | null>(null);
  const [generatingImageFor, setGeneratingImageFor] = useState<number | null>(null);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [generatedImages, setGeneratedImages] = useState<Record<number, string>>({});
  const [loadingStep, setLoadingStep] = useState(0);
  const LOADING_STEPS = [
    { label: "Ingesting Idea", icon: <Sparkles className="w-4 h-4" /> },
    { label: "Analyzing Complexity", icon: <BarChart3 className="w-4 h-4" /> },
    { label: "Architecting Systems", icon: <Layout className="w-4 h-4" /> },
    { label: "Mapping Workflows", icon: <Workflow className="w-4 h-4" /> },
    { label: "Drafting Blueprint", icon: <History className="w-4 h-4" /> }
  ];

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isGenerating) {
      interval = setInterval(() => {
        setLoadingStep(prev => (prev + 1) % LOADING_STEPS.length);
      }, 2500);
    } else {
      setLoadingStep(0);
    }
    return () => clearInterval(interval);
  }, [isGenerating]);

  const [showPreview, setShowPreview] = useState<Record<number, 'code' | 'preview' | 'test'>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [reusableSearchTerm, setReusableSearchTerm] = useState('');
  const [docSearchTerm, setDocSearchTerm] = useState('');

  // Auto-save logic
  useEffect(() => {
    if (!user || !blueprint || !isDirty || isGenerating) return;

    const timer = setInterval(() => {
      handleSave(true); // Silent save
    }, 120000); // 2 minutes

    return () => clearInterval(timer);
  }, [user, blueprint, isDirty, isGenerating, generatedCode, currentBlueprintId]);

  // Navigation guard
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const FEATURED_TEMPLATES = [
    { 
      title: "SaaS Dashboard", 
      desc: "Modern multi-tenant analytics dashboard with dark mode and real-time charts.", 
      icon: <Layout className="w-5 h-5" />, 
      prompt: "A comprehensive SaaS dashboard with user management, analytics graphs, and multi-tenant support." 
    },
    { 
      title: "E-commerce Engine", 
      desc: "Full-stack marketplace with product grids, shopping cart, and checkout flow.", 
      icon: <ShoppingCart className="w-5 h-5" />, 
      prompt: "E-commerce platform with faceted search, product details, and a streamlined payment process." 
    },
    { 
      title: "Modern Architecture", 
      desc: "Sustainable 2-story residence with detailed material lists and cost analysis.", 
      icon: <Home className="w-5 h-5" />, 
      prompt: "Architecture: A modern 2-story sustainable house design with 4 bedrooms, open-plan kitchen, and solar integration." 
    },
    { 
      title: "Poultry Farm", 
      desc: "Automated broiler farm setup with climate control and waste management.", 
      icon: <Bird className="w-5 h-5" />, 
      prompt: "Construction: Design a modern poultry farm for 1000 birds. Include automated feeding systems and climate control." 
    }
  ];

  const handleTemplateClick = (prompt: string) => {
    setIdea(prompt);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [theme, setTheme] = useState<'dark' | 'light' | 'high-contrast'>(() => {
    const saved = localStorage.getItem('app-theme');
    return (saved as 'dark' | 'light' | 'high-contrast') || 'dark';
  });

  useEffect(() => {
    localStorage.setItem('app-theme', theme);
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark', 'high-contrast');
    root.classList.add(theme);
  }, [theme]);

  const [currentUserRole, setCurrentUserRole] = useState<UserRole>(UserRole.VIEWER);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    localStorage.setItem('user-role', currentUserRole);
  }, [currentUserRole]);

  const canEdit = currentUserRole === UserRole.EDITOR || currentUserRole === UserRole.ADMIN;
  const isAdmin = currentUserRole === UserRole.ADMIN;
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [editingComponentIdx, setEditingComponentIdx] = useState<number | null>(null);
  const [tempComponent, setTempComponent] = useState<BlueprintComponent | null>(null);
  const [refactorSuggestions, setRefactorSuggestions] = useState<Record<number, RefactorSuggestion[]>>({});
  const [analyzingRefactorFor, setAnalyzingRefactorFor] = useState<number | null>(null);
  const [applyingRefactorFor, setApplyingRefactorFor] = useState<string | null>(null);
  const [retryStatus, setRetryStatus] = useState<RetryStatus | null>(null);

  // Production Level Polish: Toast & Dialog States
  const [toasts, setToasts] = useState<{ id: string; message: string; type: 'success' | 'error' | 'info' }[]>([]);
  const [confirmation, setConfirmation] = useState<{ 
    isOpen: boolean; 
    title: string; 
    message: string; 
    onConfirm: () => void; 
    confirmText?: string;
    isDestructive?: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const [inputModal, setInputModal] = useState<{
    isOpen: boolean;
    title: string;
    label: string;
    defaultValue: string;
    onSelection: (value: string) => void;
  }>({
    isOpen: false,
    title: '',
    label: '',
    defaultValue: '',
    onSelection: () => {},
  });

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }, []);

  const confirmAction = (options: { 
    title: string; 
    message: string; 
    onConfirm: () => void; 
    confirmText?: string;
    isDestructive?: boolean;
  }) => {
    setConfirmation({ ...options, isOpen: true });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        setAuthLoading(true);
        try {
          // Fetch or initialize user role
          const userRef = doc(db, 'users', currentUser.uid);
          const userSnap = await getDoc(userRef);
          
          if (userSnap.exists()) {
            setCurrentUserRole(userSnap.data()?.role || UserRole.VIEWER);
          } else {
            // New user, default to VIEWER
            const newRole = UserRole.VIEWER;
            await setDoc(userRef, {
              uid: currentUser.uid,
              email: currentUser.email,
              displayName: currentUser.displayName,
              role: newRole,
              createdAt: serverTimestamp()
            });
            setCurrentUserRole(newRole);
          }
        } catch (err) {
          console.error("Error fetching user role:", err);
          setCurrentUserRole(UserRole.VIEWER);
        } finally {
          setAuthLoading(false);
        }
      } else {
        setCurrentUserRole(UserRole.VIEWER);
        setAuthLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user && currentUserRole === UserRole.ADMIN && view === 'admin') {
      if (adminTab === 'transactions') {
        const q = query(collection(db, 'transactions'), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
          const trxs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          setTransactions(trxs);
        });
        return () => unsubscribe();
      } else if (adminTab === 'users') {
        const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
          const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          setUsersList(list);
        });
        return () => unsubscribe();
      } else if (adminTab === 'blueprints') {
        const q = query(collection(db, 'blueprints'), orderBy('createdAt', 'desc'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
          const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          setAllBlueprints(list);
        });
        return () => unsubscribe();
      }
    }
  }, [user, currentUserRole, view, adminTab]);

  const handleUpdateTransactionStatus = async (id: string, status: 'approved' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'transactions', id), { status, updatedAt: serverTimestamp() });
      showToast(`Transaction ${status}`, 'success');
    } catch (err: any) {
      showToast('Update failed: ' + err.message, 'error');
    }
  };

  const handleUpdateUserRole = async (uid: string, newRole: UserRole) => {
    try {
      await updateDoc(doc(db, 'users', uid), { role: newRole });
      showToast(`User role updated to ${newRole}`, 'success');
    } catch (err: any) {
      showToast('Update failed: ' + err.message, 'error');
    }
  };

  const [lastAction, setLastAction] = useState<(() => Promise<void>) | null>(null);

  const getErrorDetails = (errorMsg: string) => {
    const msg = errorMsg.toLowerCase();
    
    if (msg.includes('quota') || msg.includes('429') || msg.includes('limit') || msg.includes('exhausted')) {
      const isProjectLimit = msg.includes('project') || msg.includes('billing');
      const isDailyExceeded = msg.includes('daily');
      return {
        title: isProjectLimit ? 'Project Allocation Limit' : isDailyExceeded ? 'Daily Quota Exhausted' : 'Rate Limit Exceeded',
        icon: <Clock className="w-5 h-5" />,
        guidance: isProjectLimit 
          ? 'This project has hit its total monthly resource allocation or billing limit.' 
          : isDailyExceeded
          ? 'You have reached the maximum daily requests allowed for your free tier.'
          : 'You are sending requests too quickly for your current Gemini API tier.',
        actionGuide: isProjectLimit
          ? 'Check your Google Cloud billing status or consider upgrading to a paid tier in AI Studio.'
          : isDailyExceeded
          ? 'Wait until midnight UTC for your quota to reset, or provide a paid tiered API key.'
          : 'Please pause for 60 seconds. If this persists, verify your tier limits in the Google AI Studio console.',
        color: 'text-amber-500',
        bg: 'bg-amber-500/10',
        border: 'border-amber-500/20',
        canRetry: true
      };
    }
    
    if (msg.includes('safety') || msg.includes('blocked') || msg.includes('finish_reason_safety')) {
      return {
        title: 'Safety Filter Triggered',
        icon: <ShieldAlert className="w-5 h-5" />,
        guidance: 'The Gemini safety filters blocked the response because it may contain sensitive or prohibited content.',
        actionGuide: 'Review your project description for sensitive terms. Try descriptive, professional language to help the AI understand your intent.',
        color: 'text-orange-400',
        bg: 'bg-orange-400/10',
        border: 'border-orange-400/20',
        canRetry: false
      };
    }
    
    if (msg.includes('api_key') || msg.includes('unauthorized') || msg.includes('401')) {
      const isMissing = msg.includes('missing') || msg.includes('not found');
      return {
        title: isMissing ? 'API Key Missing' : 'Invalid API Key',
        icon: <Key className="w-5 h-5" />,
        guidance: isMissing 
          ? 'No GEMINI_API_KEY was found in the environment configuration.' 
          : 'The provided API key is invalid, revoked, or has expired.',
        actionGuide: 'Go to Settings > Secrets and ensure GEMINI_API_KEY is defined with a valid key from aistudio.google.com.',
        color: 'text-red-500',
        bg: 'bg-red-500/10',
        border: 'border-red-500/20',
        canRetry: false
      };
    }

    if (msg.includes('location') || msg.includes('region') || msg.includes('unsupported_location')) {
      return {
        title: 'Region Not Supported',
        icon: <MapPin className="w-5 h-5" />,
        guidance: 'Google AI services are not yet available in your current geographical region.',
        actionGuide: 'Check the official Gemini availability map or consider using a VPN to a supported region like the US or EU.',
        color: 'text-purple-500',
        bg: 'bg-purple-500/10',
        border: 'border-purple-500/20',
        canRetry: false
      };
    }

    if (msg.includes('auth_error') || msg.includes('403') || msg.includes('permission')) {
      return {
        title: 'Access Forbidden',
        icon: <Lock className="w-5 h-5" />,
        guidance: 'Your API key lacks the necessary permissions to access this specific model or feature.',
        actionGuide: 'Check if the Generative Language API is enabled in your Google Cloud Console for this project.',
        color: 'text-red-500',
        bg: 'bg-red-500/10',
        border: 'border-red-500/20',
        canRetry: false
      };
    }
    
    if (msg.includes('network') || msg.includes('fetch') || msg.includes('offline') || msg.includes('503') || msg.includes('overloaded')) {
      const isOverloaded = msg.includes('overloaded') || msg.includes('503');
      return {
        title: isOverloaded ? 'AI Servers Overloaded' : 'Connection Interrupted',
        icon: isOverloaded ? <ServerCrash className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />,
        guidance: isOverloaded 
          ? 'The AI engine is currently experiencing high demand and cannot process your request.' 
          : 'A network timeout occurred while waiting for the blueprint data.',
        actionGuide: 'Wait a few moments and try retrying. If this continues, check your local internet stability.',
        color: 'text-blue-500',
        bg: 'bg-blue-500/10',
        border: 'border-blue-500/20',
        canRetry: true
      };
    }

    if (msg.includes('context') || msg.includes('token') || msg.includes('too long') || msg.includes('limit exceeded')) {
      return {
        title: 'Token Limit Exceeded',
        icon: <Maximize2 className="w-5 h-5" />,
        guidance: 'Your request exceeds the maximum "context window" the AI model can process at once.',
        actionGuide: 'Simplify your prompt or remove unnecessary details. You are trying to pack too much into a single generation.',
        color: 'text-rose-500',
        bg: 'bg-rose-500/10',
        border: 'border-rose-500/20',
        canRetry: true
      };
    }

    if (msg.includes('not found') || msg.includes('unsupported') || msg.includes('model')) {
      return {
        title: 'Model Configuration Issue',
        icon: <HelpCircle className="w-5 h-5" />,
        guidance: 'The requested AI model version is either deprecated or not available in your region.',
        actionGuide: 'Update your project settings to use a supported model like gemini-1.5-flash.',
        color: 'text-cyan-500',
        bg: 'bg-cyan-500/10',
        border: 'border-cyan-500/20',
        canRetry: false
      };
    }

    if (msg.includes('500') || msg.includes('internal error')) {
      return {
        title: 'AI Engine Fault',
        icon: <AlertTriangle className="w-5 h-5" />,
        guidance: 'The Google AI backend experienced an internal failure while generating your blueprint.',
        actionGuide: 'This is usually transient. Wait a moment and try retrying the last action.',
        color: 'text-red-600',
        bg: 'bg-red-600/10',
        border: 'border-red-600/20',
        canRetry: true
      };
    }
    if (msg.includes('invalid_argument') || msg.includes('400') || msg.includes('bad request')) {
      return {
        title: 'Malformed Request',
        icon: <AlertCircle className="w-5 h-5" />,
        guidance: 'The data structure sent to the AI was not in a format it could understand.',
        actionGuide: 'This usually happens with very long inputs. Try shortening your project description.',
        color: 'text-purple-500',
        bg: 'bg-purple-500/10',
        border: 'border-purple-500/20',
        canRetry: true
      };
    }
    
    return {
      title: 'Unexpected System Error',
      icon: <Bug className="w-5 h-5" />,
      guidance: 'An unhandled exception occurred within the application logic.',
      actionGuide: 'Check the browser console for details or try restarting the blueprint generation process.',
      color: 'text-red-500',
      bg: 'bg-red-500/10',
      border: 'border-red-500/20',
      canRetry: true
    };
  };

  const ErrorDisplay = ({ errorMsg }: { errorMsg: string }) => {
    const [showDetails, setShowDetails] = useState(false);
    const details = getErrorDetails(errorMsg);
    
    const [timeLeft, setTimeLeft] = useState<number | null>(null);

    useEffect(() => {
      if (retryStatus?.delay) {
        setTimeLeft(Math.ceil(retryStatus.delay / 1000));
        const timer = setInterval(() => {
          setTimeLeft(prev => (prev && prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
      } else {
        setTimeLeft(null);
      }
    }, [retryStatus]);
    
    return (
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          "max-w-2xl mx-auto mt-8 p-8 rounded-3xl border flex flex-col gap-6 transition-all shadow-2xl backdrop-blur-md relative overflow-hidden",
          details.bg,
          details.border
        )}
      >
        {retryStatus?.delay && timeLeft !== null && (
          <motion.div 
            initial={{ width: '100%' }}
            animate={{ width: '0%' }}
            transition={{ duration: retryStatus.delay / 1000, ease: 'linear' }}
            className="absolute top-0 left-0 h-1 bg-indigo-500 opacity-50"
          />
        )}

        <div className="flex flex-col sm:flex-row items-start gap-6">
          <div className={cn("p-4 rounded-2xl bg-white/10 shrink-0 shadow-inner", details.color)}>
            {retryStatus ? <RefreshCw className="w-5 h-5 animate-spin" /> : details.icon}
          </div>
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-2">
               <h3 className={cn("text-xl font-bold tracking-tight", details.color)}>
                 {retryStatus ? 'Attempting Recovery...' : details.title}
               </h3>
               <span className={cn(
                 "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider",
                 details.bg, details.color, "border border-current/20"
               )}>
                 {retryStatus ? `Retry ${retryStatus.attempt}/${retryStatus.maxAttempts}` : 'Issue Detected'}
               </span>
            </div>
            <p className={cn("text-sm leading-relaxed font-medium", theme === 'dark' ? "text-gray-300" : "text-gray-700")}>
              {retryStatus ? retryStatus.message : details.guidance}
              {timeLeft !== null && timeLeft > 0 && (
                <span className="ml-2 text-indigo-400 font-mono text-xs">Next attempt in {timeLeft}s...</span>
              )}
            </p>
            {!retryStatus && (
              <div className={cn(
                "p-4 rounded-xl flex items-start gap-3 mt-4 border",
                theme === 'dark' ? "bg-black/20 border-white/5" : "bg-white/50 border-gray-100"
              )}>
                <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500 shrink-0">
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
                <p className={cn("text-xs font-semibold leading-relaxed", theme === 'dark' ? "text-gray-400" : "text-gray-600")}>
                  <span className="text-indigo-500 font-bold mr-1">ACTION:</span> {details.actionGuide}
                </p>
              </div>
            )}
          </div>
          <div className="flex flex-row sm:flex-col items-center gap-3 w-full sm:w-auto">
            {!retryStatus && details.canRetry && lastAction && (
              <button 
                onClick={() => {
                  setError(null);
                  lastAction();
                }}
                className={cn(
                  "flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all shadow-lg w-full sm:w-auto active:scale-95 hover:shadow-xl",
                  theme === 'dark' ? "bg-white text-black hover:bg-gray-200" : "bg-gray-900 text-white hover:bg-gray-800"
                )}
              >
                <RefreshCw className="w-4 h-4" />
                Retry
              </button>
            )}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowDetails(!showDetails)}
                className={cn(
                  "p-2.5 rounded-xl border transition-all hover:bg-black/5 active:scale-95",
                  theme === 'dark' ? "border-white/10 text-gray-500 hover:text-white" : "border-gray-200 text-gray-400 hover:text-gray-900"
                )}
                title="Show technical details"
              >
                <Code2 className="w-5 h-5" />
              </button>
              <button 
                onClick={() => setError(null)}
                className={cn(
                  "p-2.5 rounded-xl transition-all shrink-0 hover:bg-white/10 active:scale-90",
                  theme === 'dark' ? "text-gray-500 hover:text-white" : "text-gray-400 hover:text-gray-900"
                )}
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {showDetails && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className={cn(
                "p-6 rounded-2xl font-mono text-[10px] leading-relaxed break-all border",
                theme === 'dark' ? "bg-black/40 text-red-400/80 border-red-500/10 shadow-inner" : "bg-gray-50 text-red-600 border-gray-200"
              )}>
                <div className="flex items-center justify-between mb-2 opacity-50 uppercase tracking-widest font-bold">
                  <span>Raw Error Payload</span>
                  <Bug className="w-3 h-3" />
                </div>
                {errorMsg}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  };

  useEffect(() => {
    if (!user) {
      setSavedBlueprints([]);
      return;
    }

    const q = query(
      collection(db, 'blueprints'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setSavedBlueprints(docs);
    }, (err) => {
      console.error("Failed to fetch blueprints", err);
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUserTemplates([]);
      return;
    }

    const q = query(
      collection(db, 'user_templates'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setUserTemplates(docs);
    }, (err) => {
      console.error("Failed to fetch user templates", err);
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) {
      setReusableComponents([]);
      return;
    }

    const q = query(
      collection(db, 'reusable_components'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setReusableComponents(docs);
    }, (err) => {
      console.error("Failed to fetch reusable components", err);
    });

    return () => unsubscribe();
  }, [user]);

  const handleConnect = (params: { source: string, target: string }) => {
    if (!blueprint?.data || !canEdit) return;

    const sourceNode = blueprint.data.react_flow_nodes.nodes.find(n => n.id === params.source);
    const targetNode = blueprint.data.react_flow_nodes.nodes.find(n => n.id === params.target);

    if (sourceNode && targetNode) {
      const sourceName = sourceNode.data.label;
      const targetName = targetNode.data.label;

      setBlueprint(prev => {
        if (!prev?.data) return prev;
        const newComponents = [...prev.data.components];
        const targetIdx = newComponents.findIndex(c => c.name === targetName);
        
        if (targetIdx !== -1) {
          const comp = { ...newComponents[targetIdx] };
          const deps = comp.dependencies ? [...comp.dependencies] : [];
          if (!deps.includes(sourceName)) {
            deps.push(sourceName);
            newComponents[targetIdx] = { ...comp, dependencies: deps };
            setIsDirty(true);
            return {
              ...prev,
              data: { ...prev.data, components: newComponents }
            };
          }
        }
        return prev;
      });
      showToast(`Added dependency: ${targetName} depends on ${sourceName}`, 'success');
    }
  };

  const insertComponent = (comp: any, position?: { x: number, y: number }) => {
    if (blueprint?.data) {
      // Add to active blueprint
      const newComponent: BlueprintComponent = {
        name: comp.name,
        role: "Reusable Library Component",
        priority: "med",
        hours: 0,
        documentation: comp.documentation,
        isReusableInstance: true,
        style: {
          backgroundColor: theme === 'dark' ? '#1e293b' : '#f1f5f9',
          borderColor: theme === 'dark' ? '#334155' : '#e2e8f0',
          textColor: theme === 'dark' ? '#f8fafc' : '#0f172a',
          glowColor: '#10b981',
          padding: '12px',
          borderRadius: '12px',
          fontFamily: 'Inter',
          fontSize: '11px',
          gap: '4px'
        }
      };

      const newNodeId = `node-${Date.now()}`;
      const newNode = {
        id: newNodeId,
        type: 'default',
        position: position || { x: Math.random() * 400, y: Math.random() * 400 },
        data: { label: comp.name },
        style: {} // Styles will be mapped in FlowGraph render
      };

      const newIdx = blueprint.data.components.length;

      // Restore code if it exists in the library item
      if (comp.code) {
        setGeneratedCode(prev => ({
          ...prev,
          [newIdx]: {
            code: comp.code,
            test: comp.test || '',
            explanation: `Restored from component library: ${comp.name}`
          }
        }));
      }

      updateBlueprint(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          data: {
            ...prev.data,
            components: [...prev.data.components, newComponent],
            react_flow_nodes: {
              ...prev.data.react_flow_nodes,
              nodes: [...prev.data.react_flow_nodes.nodes, newNode]
            }
          }
        };
      });
      
      if (!position) showToast(`Instance of "${comp.name}" added to your workspace!`);
    } else {
      // Add to idea prompt
      const textToInsert = `\nInclude existing reusable component: "${comp.name}". Context: ${comp.documentation}\n`;
      setIdea(prev => prev + textToInsert);
      showToast(`Requirement for "${comp.name}" added to your idea!`);
    }
  };

  const handleDeleteComponent = (label: string) => {
    if (!blueprint?.data) return;

    updateBlueprint(prev => {
      if (!prev) return prev;

      const compIdx = prev.data.components.findIndex(c => c.name === label);
      if (compIdx === -1) return prev;

      const newComponents = prev.data.components.filter(c => c.name !== label);
      const newNodes = prev.data.react_flow_nodes.nodes.filter(n => n.data.label !== label);
      const newEdges = prev.data.react_flow_nodes.edges.filter(e => {
        const sourceNode = prev.data.react_flow_nodes.nodes.find(n => n.id === e.source);
        const targetNode = prev.data.react_flow_nodes.nodes.find(n => n.id === e.target);
        return sourceNode?.data.label !== label && targetNode?.data.label !== label;
      });

      const cleanedComponents = newComponents.map(c => ({
        ...c,
        dependencies: c.dependencies?.filter(dep => dep !== label) || []
      }));

      return {
        ...prev,
        data: {
          ...prev.data,
          components: cleanedComponents,
          react_flow_nodes: {
            ...prev.data.react_flow_nodes,
            nodes: newNodes,
            edges: newEdges
          }
        }
      };
    });

    showToast(`Deleted component ${label}`, 'info');
  };

  const openEditModal = (idx: number) => {
    if (!blueprint?.data.components[idx]) return;
    setEditingComponentIdx(idx);
    const comp = blueprint.data.components[idx];
    setTempComponent({ 
      ...comp,
      style: comp.style || {
        backgroundColor: theme === 'dark' ? '#1e293b' : '#f1f5f9',
        borderColor: theme === 'dark' ? '#334155' : '#e2e8f0',
        textColor: theme === 'dark' ? '#f8fafc' : '#0f172a',
        glowColor: '#6366f1',
        padding: '12px',
        borderRadius: '12px',
        fontFamily: 'Inter',
        fontSize: '11px',
        gap: '4px'
      }
    });
  };

  const openAddModal = () => {
    setEditingComponentIdx(-1);
    setTempComponent({
      name: '',
      role: '',
      priority: 'med',
      hours: 0,
      documentation: '',
      style: {
        backgroundColor: theme === 'dark' ? '#1e293b' : '#f1f5f9',
        borderColor: theme === 'dark' ? '#334155' : '#e2e8f0',
        textColor: theme === 'dark' ? '#f8fafc' : '#0f172a',
        glowColor: '#6366f1',
        padding: '12px',
        borderRadius: '12px',
        fontFamily: 'Inter',
        fontSize: '11px',
        gap: '4px'
      }
    });
  };

  const saveComponentChanges = () => {
    if (!tempComponent || !blueprint?.data) return;

    updateBlueprint(prev => {
      if (!prev) return prev;
      const newComponents = [...prev.data.components];
      
      if (editingComponentIdx === -1) {
        // Adding new
        const newNodeId = `node-${Date.now()}`;
        const newNode = {
          id: newNodeId,
          type: 'default',
          position: { x: Math.random() * 400, y: Math.random() * 400 },
          data: { label: tempComponent.name },
          style: { 
            backgroundColor: tempComponent.style?.backgroundColor,
            borderColor: tempComponent.style?.borderColor,
            color: tempComponent.style?.textColor,
            borderRadius: '12px',
            padding: '10px'
          }
        };

        return {
          ...prev,
          data: {
            ...prev.data,
            components: [...newComponents, tempComponent],
            react_flow_nodes: {
              ...prev.data.react_flow_nodes,
              nodes: [...prev.data.react_flow_nodes.nodes, newNode]
            }
          }
        };
      } else if (editingComponentIdx !== null) {
        // Updating existing
        newComponents[editingComponentIdx] = tempComponent;
        const newNodes = prev.data.react_flow_nodes.nodes.map((n, i) => {
          if (i === editingComponentIdx) return { ...n, data: { ...n.data, label: tempComponent.name } };
          return n;
        });

        return {
          ...prev,
          data: {
            ...prev.data,
            components: newComponents,
            react_flow_nodes: {
              ...prev.data.react_flow_nodes,
              nodes: newNodes
            }
          }
        };
      }
      return prev;
    });

    setEditingComponentIdx(null);
    setTempComponent(null);
  };

  const removeComponentFromBlueprint = (idx: number) => {
    if (!blueprint?.data) return;
    
    confirmAction({
      title: 'Remove Component',
      message: 'Are you sure you want to remove this component from the blueprint? Any generated code for it will be lost if you save.',
      isDestructive: true,
      confirmText: 'Remove',
      onConfirm: () => {
        updateBlueprint(prev => {
          if (!prev) return prev;
          const compToRemove = prev.data.components[idx];
          const newComponents = prev.data.components.filter((_, i) => i !== idx);
          const newNodes = prev.data.react_flow_nodes.nodes.filter(n => n.data.label !== compToRemove.name);
          
          return {
            ...prev,
            data: {
              ...prev.data,
              components: newComponents,
              react_flow_nodes: {
                ...prev.data.react_flow_nodes,
                nodes: newNodes
              }
            }
          };
        });

        // Clean up code/preview state
        setGeneratedCode(prev => {
          const next = { ...prev };
          delete next[idx];
          return next;
        });
      }
    });
  };

  const deleteReusableComponent = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    confirmAction({
      title: 'Delete Component',
      message: 'Permanently delete this component from your shared library?',
      isDestructive: true,
      confirmText: 'Delete',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'reusable_components', id));
          showToast('Component deleted from library');
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `reusable_components/${id}`);
        }
      }
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError("Photo is too large. Max 5MB.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setUploadedImage(reader.result as string);
      showToast("Photo contextualized for AI");
    };
    reader.readAsDataURL(file);
  };

  const removeUploadedImage = () => {
    setUploadedImage(null);
  };

  const handleGenerate = async () => {
    if (!idea.trim()) return;
    
    setLastAction(() => handleGenerate);
    setIsGenerating(true);
    setError(null);
    setBlueprint(null);
    setHistory({ past: [], future: [] });
    setGeneratedCode({});
    setCurrentBlueprintId(null);
    setIsDirty(false);
    setRetryStatus(null);
    try {
      const result = await generateBlueprint(idea, uploadedImage || undefined, (status) => setRetryStatus(status));
      if (result.data && uploadedImage) {
        result.data.context_image = uploadedImage;
      }
      setBlueprint(result);
      
      // Auto-generate main visual for physical projects
      if (result.data?.physical_project_details?.isPhysical) {
        setGeneratingImageFor(-1); // -1 for main project
        try {
          const prompt = `A highly realistic architectural visualization of the project: "${idea}". 
          Domain: ${result.data.domain}. Type: ${result.data.physical_project_details.projectType}.
          Context: ${result.data.physical_project_details.locationContext}.
          Style: Modern, photorealistic, professional arch-viz, sunlight, 8k resolution, cinematic lighting.`;
          const imageUrl = await generateImage({ prompt, aspectRatio: "16:9" });
          setGeneratedImages(prev => ({ ...prev, [-1]: imageUrl }));
        } catch (err) {
          console.error("Auto-visual generation failed:", err);
        } finally {
          setGeneratingImageFor(null);
        }
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || '[SYSTEM_ERROR] Architectural failure: The system encountered an unknown error.');
    } finally {
      setIsGenerating(false);
      setRetryStatus(null);
    }
  };

  const handleSave = async (silent: boolean = false, forceName?: string) => {
    if (!user || !blueprint?.data) return;
    if (!isDirty && silent) return;
    
    // If it's a new blueprint and not silent, we need a name
    if (!currentBlueprintId && !silent && !forceName) {
      setInputModal({
        isOpen: true,
        title: 'Save Blueprint',
        label: 'Enter a name for this blueprint:',
        defaultValue: blueprint.data.idea.slice(0, 50),
        onSelection: (name) => {
          if (name) handleSave(false, name);
        }
      });
      return;
    }

    if (silent) setIsAutoSaving(true);
    else setIsSaving(true);

    try {
      if (currentBlueprintId) {
        // Update existing
        await updateDoc(doc(db, 'blueprints', currentBlueprintId), {
          idea: blueprint.data.idea,
          data: blueprint.data,
          generatedCode: generatedCode,
          updatedAt: serverTimestamp()
        });
      } else {
        // Create new
        const docRef = await addDoc(collection(db, 'blueprints'), {
          userId: user.uid,
          name: forceName || blueprint.data.idea.slice(0, 50),
          idea: blueprint.data.idea,
          data: blueprint.data,
          generatedCode: generatedCode,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        setCurrentBlueprintId(docRef.id);
      }
      
      setIsDirty(false);
      if (!silent) showToast('Blueprint saved to your workspace!', 'success');
    } catch (err) {
      if (!silent) {
        handleFirestoreError(err, OperationType.WRITE, 'blueprints');
        showToast('Failed to save blueprint', 'error');
      }
      else console.error('Auto-save failed:', err);
    } finally {
      if (silent) setIsAutoSaving(false);
      else setIsSaving(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!user || !idea.trim()) return;
    
    setInputModal({
      isOpen: true,
      title: 'Save Template',
      label: 'Enter a title for this template:',
      defaultValue: '',
      onSelection: async (title) => {
        if (!title) return;
        setIsSavingTemplate(true);
        try {
          await addDoc(collection(db, 'user_templates'), {
            userId: user.uid,
            title: title,
            prompt: idea,
            createdAt: serverTimestamp()
          });
          showToast('Template saved to your collection');
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'user_templates');
        } finally {
          setIsSavingTemplate(false);
        }
      }
    });
  };

  const handleSaveReusableComponent = async (idx: number, comp: any) => {
    const data = generatedCode[idx];
    if (!user || !data) return;

    setIsSavingReusable(prev => ({ ...prev, [idx]: true }));
    try {
      await addDoc(collection(db, 'reusable_components'), {
        userId: user.uid,
        name: comp.name,
        documentation: comp.documentation,
        code: data.code,
        test: data.test,
        createdAt: serverTimestamp()
      });
      showToast('Component saved to your library!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'reusable_components');
    } finally {
      setIsSavingReusable(prev => ({ ...prev, [idx]: false }));
    }
  };

  const handleGenerateVisual = async (idx: number, comp: any) => {
    setGeneratingImageFor(idx);
    try {
      const prompt = `A high-fidelity architectural visualization and digital twin mockup for "${comp.name}". 
      System Role: ${comp.role}. 
      Technical Profile: ${comp.documentation || 'Scientific software architecture component'}.
      Visual Aesthetic: Ultra-modern, sleek professional dashboard design, translucent glass textures, glowing indigo and neon violet accents, cinematic depth of field, 8k resolution, photorealistic tech render in a floating 3D perspective.`;
      
      const imageUrl = await generateImage({ prompt, aspectRatio: "16:9" });
      setGeneratedImages(prev => ({ ...prev, [idx]: imageUrl }));
      showToast(`Visual prototype generated for ${comp.name}`, 'success');
    } catch (err) {
      console.error("Error generating visual:", err);
      setError("Strategic visualization failure. The AI architect encountered an imaging bottleneck.");
    } finally {
      setGeneratingImageFor(null);
    }
  };

  const handleGenerateCode = async (idx: number, comp: any) => {
    if (!blueprint?.data?.tech_stack || !blueprint?.data?.react_flow_nodes) return;
    
    setLastAction(() => () => handleGenerateCode(idx, comp));
    setGeneratingCodeFor(idx);
    setError(null);
    setRetryStatus(null);
    try {
      const nodes = blueprint.data.react_flow_nodes.nodes;
      const edges = blueprint.data.react_flow_nodes.edges;
      
      const currentNode = nodes.find(n => n.data.label === comp.name);
      let context = undefined;
      
      if (currentNode) {
        const upstreamNodeIds = edges.filter(e => e.target === currentNode.id).map(e => e.source);
        const downstreamNodeIds = edges.filter(e => e.source === currentNode.id).map(e => e.target);
        
        const upstream = nodes.filter(n => upstreamNodeIds.includes(n.id)).map(n => n.data.label);
        const downstream = nodes.filter(n => downstreamNodeIds.includes(n.id)).map(n => n.data.label);
        
        const fullArchitecture = blueprint.data.components.map(c => ({
          name: c.name,
          role: c.role
        }));
        
        const projectIdea = blueprint.data.idea;

        context = { upstream, downstream, fullArchitecture, projectIdea };
      }

      const data = await generateCodeForComponent(
        comp.name,
        comp.documentation,
        blueprint.data.tech_stack,
        context,
        (status) => setRetryStatus(status)
      );
      pushToHistory();
      setIsDirty(true);
      setGeneratedCode(prev => ({ ...prev, [idx]: data }));
      setShowPreview(prev => ({ ...prev, [idx]: 'code' }));
      setRefactorSuggestions(prev => {
        const next = { ...prev };
        delete next[idx];
        return next;
      });
    } catch (err: any) {
      console.error(err);
      setError(err.message || '[SYSTEM_ERROR] Failed to generate code. Please try again.');
    } finally {
      setGeneratingCodeFor(null);
      setRetryStatus(null);
    }
  };

  const handleBatchGenerate = async () => {
    if (!blueprint?.data?.components) return;
    
    const pendingIndices = blueprint.data.components
      .map((c, i) => ({ c, i }))
      .filter(({ i }) => !generatedCode[i]);

    if (pendingIndices.length === 0) {
      showToast("All components are already generated.", "info");
      return;
    }

    showToast(`Starting sequential batch generation for ${pendingIndices.length} items...`, "info");
    
    for (const { c, i } of pendingIndices) {
      try {
        await handleGenerateCode(i, c);
      } catch (err) {
        console.error(`Batch generation segment failed: ${c.name}`, err);
      }
    }
    
    showToast("System architecture generation verified.", "success");
  };

  const handleUpdateNodeStyle = (nodeId: string, styleUpdates: any) => {
    const node = blueprint.data?.react_flow_nodes.nodes.find((n: any) => n.id === nodeId);
    if (!node) return;

    const compIdx = blueprint.data?.components.findIndex((c: any) => c.name === node.data.label);
    if (compIdx === -1 || compIdx === undefined) return;

    updateBlueprint(prev => {
      if (!prev || !prev.data) return prev;
      const newComponents = [...prev.data.components];
      const comp = { ...newComponents[compIdx] };
      
      comp.style = {
        ...(comp.style || {}),
        ...styleUpdates
      };

      // Normalize numeric values to strings with px if needed for compatibility with existing style mapping
      if (styleUpdates.padding !== undefined) comp.style.padding = `${styleUpdates.padding}px`;
      if (styleUpdates.borderRadius !== undefined) comp.style.borderRadius = `${styleUpdates.borderRadius}px`;

      newComponents[compIdx] = comp;
      return {
        ...prev,
        components: newComponents
      };
    });
  };

  const handleAnalyzeRefactors = async (idx: number, comp: any) => {
    const code = generatedCode[idx]?.code;
    if (!code) return;

    setAnalyzingRefactorFor(idx);
    setRetryStatus(null);
    try {
      const suggestions = await analyzeCodeForRefactoring(code, comp.name, (status) => setRetryStatus(status));
      setRefactorSuggestions(prev => ({ ...prev, [idx]: suggestions }));
      
      if (suggestions.length === 0) {
        showToast("AI analyzed the code and found no immediate improvements. Great job!", "info");
      } else {
        showToast(`Found ${suggestions.length} potential improvements`, "success");
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to analyze code for refactors", "error");
    } finally {
      setAnalyzingRefactorFor(null);
      setRetryStatus(null);
    }
  };

  const handleApplyRefactor = async (idx: number, comp: any, suggestion: RefactorSuggestion) => {
    const code = generatedCode[idx]?.code;
    if (!code) return;

    setApplyingRefactorFor(suggestion.id);
    setRetryStatus(null);
    try {
      const updatedCode = await applyRefactorContribution(code, suggestion, comp.name, (status) => setRetryStatus(status));
      pushToHistory();
      setIsDirty(true);
      setGeneratedCode(prev => ({ 
        ...prev, 
        [idx]: { ...prev[idx], code: updatedCode } 
      }));
      // Clear suggestions after applying
      setRefactorSuggestions(prev => {
        const next = { ...prev };
        delete next[idx];
        return next;
      });
      setShowPreview(prev => ({ ...prev, [idx]: 'code' }));
      showToast("Refactor applied successfully", "success");
    } catch (err) {
      console.error(err);
      showToast("Failed to apply refactor", "error");
    } finally {
      setApplyingRefactorFor(null);
      setRetryStatus(null);
    }
  };

  const deleteTemplate = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this template?')) return;
    try {
      await deleteDoc(doc(db, 'user_templates', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `user_templates/${id}`);
    }
  };

  const deleteBlueprint = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this blueprint?')) return;
    try {
      await deleteDoc(doc(db, 'blueprints', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `blueprints/${id}`);
    }
  };

  const loadBlueprint = (saved: any) => {
    setBlueprint({
      markdown: "Saved Blueprint Loaded. Markdown regeneration not available in workspace view.",
      data: saved.data
    });
    setGeneratedCode(saved.generatedCode || {});
    setCurrentBlueprintId(saved.id);
    setHistory({ past: [], future: [] });
    setShowWorkspace(false);
    // Use a short delay to ensure effects don't set dirty back to true
    setTimeout(() => setIsDirty(false), 200);
  };

  const downloadJson = (data: any, fileName: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const LandingPage = () => (
    <div className="min-h-screen bg-[#050505] text-white selection:bg-indigo-500/30 overflow-x-hidden">
      <SharedNavbar />

      {/* Hero */}
      <section className="relative pt-48 pb-32 px-6">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-[800px] bg-indigo-600/10 blur-[120px] rounded-full -z-10" />
        <div className="max-w-5xl mx-auto text-center">
          {user && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mb-8 p-1 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl inline-flex items-center gap-3 pr-4"
            >
              <div className="flex items-center -space-x-2">
                <img src={user.photoURL || ""} className="w-8 h-8 rounded-full border-2 border-[#050505]" alt="" />
                <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center border-2 border-[#050505] text-[10px] font-bold">AI</div>
              </div>
              <span className="text-xs font-semibold text-gray-300">Welcome back, <span className="text-white font-black uppercase tracking-wider">{user.displayName?.split(' ')[0]}</span></span>
            </motion.div>
          )}
          
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-bold tracking-widest uppercase mb-8"
          >
            <Zap className="w-4 h-4 text-amber-400" /> Next-Gen AI Building Platform
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-6xl md:text-8xl font-bold tracking-tight mb-8 leading-[1.1]"
          >
            Design anything. <br />
            <span className="bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent italic">In seconds.</span>
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-lg text-gray-400 max-w-2xl mx-auto mb-12 leading-relaxed"
          >
            Transform raw concepts into professional software blueprints, construction plans, and interior designs with the world's most advanced AI architect.
          </motion.p>
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-6"
          >
            <button onClick={() => setView(user ? 'app' : 'signup')} className="w-full sm:w-auto px-10 py-5 bg-indigo-600 rounded-3xl font-bold text-lg hover:bg-indigo-500 transition-all shadow-2xl shadow-indigo-600/20 flex items-center justify-center gap-3 group">
              {user ? 'Open Architect' : 'Start Designing'} <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
            <button 
              onClick={() => {
                if (user) {
                  setShowWorkspace(true);
                  setView('workspace');
                } else {
                  setView('login');
                }
              }} 
              className="w-full sm:w-auto px-10 py-5 bg-white/5 border border-white/10 rounded-3xl font-bold text-lg hover:bg-white/10 transition-all flex items-center justify-center gap-2"
            >
              {user ? 'My Workspace' : 'Explore Blueprints'}
            </button>
          </motion.div>

          {/* Recently Modified (User Specific) */}
          {user && savedBlueprints.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="mt-24 text-left"
            >
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold">Continue Architecting</h2>
                <button onClick={() => { setShowWorkspace(true); setView('workspace'); }} className="text-sm font-bold text-indigo-500 hover:text-indigo-400 transition-colors uppercase tracking-widest">View All</button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {savedBlueprints.slice(0, 3).map((bp, i) => (
                      <div 
                        key={`landing-blueprint-${bp.id}-${i}`} 
                    onClick={() => loadBlueprint(bp)}
                    className="p-6 bg-white/5 border border-white/10 rounded-3xl hover:bg-white/[0.07] hover:border-indigo-500/50 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center gap-2 mb-4">
                      <div className="w-2 h-2 rounded-full bg-indigo-500 group-hover:animate-ping" />
                      <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{bp.data?.domain || 'Architecture'}</span>
                    </div>
                    <h3 className="font-bold text-lg mb-2 line-clamp-1">{bp.idea}</h3>
                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <span className="flex items-center gap-1"><Layers className="w-3 h-3" /> {bp.data?.components?.length || 0}</span>
                      <span className="flex items-center gap-1"><History className="w-3 h-3" /> {bp.data?.total_hours || 0}h</span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </section>

      {/* Grid Features */}
      <section id="features" className="py-32 px-6 border-t border-white/5">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { icon: Code2, title: "Software Arch", desc: "Generate full-stack system designs with component mappings and data flows." },
              { icon: Home, title: "Construction", desc: "Detailed structural plans with materials, dimensions, and load calculations." },
              { icon: Layers, title: "Interior Design", desc: "Aesthetic spatial layouts with lighting, furniture, and mood boarding." }
            ].map((feature, i) => (
              <div key={i} className="p-8 rounded-[40px] bg-white/[0.02] border border-white/5 hover:border-indigo-500/30 transition-all group">
                <div className="w-14 h-14 bg-indigo-500/10 rounded-2xl flex items-center justify-center mb-6 border border-indigo-500/20 group-hover:scale-110 transition-transform">
                  <feature.icon className="w-7 h-7 text-indigo-400" />
                </div>
                <h3 className="text-2xl font-bold mb-4">{feature.title}</h3>
                <p className="text-gray-500 leading-relaxed text-sm">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Social Trust */}
      <section className="py-20 border-y border-white/5 bg-white/[0.01]">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-12 text-center">
          {[
            { label: 'Generations', value: '250K+' },
            { label: 'Architects', value: '15K+' },
            { label: 'Uptime', value: '99.9%' },
            { label: 'Regions', value: '120+' },
          ].map((stat, i) => (
            <div key={`landing-stat-${i}`}>
              <div className="text-4xl font-bold mb-1 bg-gradient-to-b from-white to-gray-500 bg-clip-text text-transparent">{stat.value}</div>
              <div className="text-[10px] text-gray-600 font-black uppercase tracking-[0.2em]">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Showcase */}
      <section id="showcase" className="py-32 px-6">
        <div className="max-w-7xl mx-auto">
          <header className="mb-20 text-center">
            <h2 className="text-5xl font-bold mb-6">Built with <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">Architect.AI</span></h2>
            <p className="text-gray-500 text-lg max-w-2xl mx-auto font-medium">Extraordinary projects from around the globe created by our community.</p>
          </header>
          <div className="grid md:grid-cols-2 gap-12">
            <div className="group cursor-pointer">
              <div className="aspect-video rounded-[32px] overflow-hidden border border-white/10 relative shadow-2xl">
                <img src="https://images.unsplash.com/photo-1497366216548-37526070297c?q=80&w=2069&auto=format&fit=crop" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" alt="Workspace" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-10">
                  <div>
                    <h3 className="text-2xl font-bold mb-2 text-white">Quantum Tech Hub</h3>
                    <p className="text-gray-300 text-sm">Full-stack software architecture with distributed data nodes.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="group cursor-pointer">
              <div className="aspect-video rounded-[32px] overflow-hidden border border-white/10 relative shadow-2xl">
                <img src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2070&auto=format&fit=crop" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" alt="Residence" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-10">
                  <div>
                    <h3 className="text-2xl font-bold mb-2 text-white">Neo-Brutalist Villa</h3>
                    <p className="text-gray-300 text-sm">Architectural plans for a sustainable luxury residence.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-32 px-6 border-t border-white/5 bg-white/[0.01]">
        <div className="max-w-7xl mx-auto">
          <header className="mb-20 text-center">
            <h2 className="text-5xl font-bold mb-6 italic tracking-tighter">Choose your <span className="text-indigo-500">Tier</span></h2>
            <p className="text-gray-500 text-lg">Predictable pricing for builders of all scales.</p>
          </header>
          <div className="grid md:grid-cols-3 gap-8">
            {[
              { name: "Draft", price: "$0", features: ["3 Blueprints/mo", "Community Support", "Standard Models", "Public Registry"] },
              { name: "Pro", price: "$49", features: ["Unlimited Blueprints", "Priority Synthesis", "Advanced Models", "Private Repos", "Team Collaboration"], active: true },
              { name: "Enterprise", price: "Custom", features: ["Custom AI Training", "On-Prem Deployment", "SLA Guarantee", "Dedicated Support", "System-Wide Controls"] }
            ].map((tier, i) => (
              <div key={`pricing-tier-${i}`} className={cn(
                "p-12 rounded-[48px] border transition-all relative overflow-hidden group",
                tier.active ? "bg-indigo-600 border-indigo-400 shadow-2xl shadow-indigo-600/30 scale-105 z-10" : "bg-white/[0.02] border-white/5 hover:border-indigo-500/30"
              )}>
                {tier.active && (
                  <div className="absolute top-6 right-6 px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-black uppercase tracking-widest text-white border border-white/20">
                    Recommended
                  </div>
                )}
                <div className="text-xs font-black uppercase tracking-[0.2em] mb-4 opacity-60 italic">{tier.name}</div>
                <div className="text-5xl font-black mb-8">{tier.price}</div>
                <ul className="space-y-4 mb-12">
                  {tier.features.map((f, j) => (
                    <li key={j} className="flex items-center gap-3 text-sm font-medium opacity-80">
                      <div className={cn("w-2 h-2 rounded-full", tier.active ? "bg-white" : "bg-indigo-500")} /> {f}
                    </li>
                  ))}
                </ul>
                <button 
                  onClick={() => {
                    if (!user) {
                      setView('signup');
                    } else if (tier.price === '$0') {
                      setView('app');
                    } else {
                      setSelectedPlan({ name: tier.name, price: tier.price });
                      setPaymentStep('method');
                      setView('payment');
                    }
                  }}
                  className={cn(
                    "w-full py-5 rounded-3xl font-black uppercase tracking-widest text-sm transition-all shadow-xl",
                    tier.active ? "bg-white text-black hover:bg-indigo-50" : "bg-white/5 border border-white/10 hover:bg-white/10"
                  )}
                >
                  Get Started
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-20 border-t border-white/5 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center">
              <Cpu className="w-6 h-6 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tighter">ARCHITECT<span className="text-indigo-500">.AI</span></span>
          </div>
          <div className="flex gap-12 text-[10px] font-black uppercase tracking-[0.2em] text-gray-600">
            <a href="#" className="hover:text-white transition-colors">Privacy</a>
            <a href="#" className="hover:text-white transition-colors">Terms</a>
            <a href="#" className="hover:text-white transition-colors">Society</a>
          </div>
          <div className="text-gray-700 text-xs font-medium">
            © 2026 Architect.AI All Rights Reserved.
          </div>
        </div>
      </footer>
    </div>
  );

  const BLOG_POSTS = [
    {
      id: 1,
      title: "The Future of AI in Modern Architecture",
      date: "May 12, 2026",
      category: "Trends",
      desc: "How generative models are reshaping how we think about structural integrity and spatial aesthetics.",
      content: `Generative AI is no longer just a tool for creating images; it's becoming a foundational layer in architectural design. By processing vast datasets of structural physics, aesthetic patterns, and environmental data, AI can suggest designs that are not only beautiful but 100% carbon-neutral.

      In this article, we explore:
      - The shift from CAD to generative prompting.
      - Real-time structural simulations.
      - How Architects can collaborate with AI rather than fear it.`,
      img: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=2070&auto=format&fit=crop"
    },
    {
      id: 2,
      title: "Optimizing Full-Stack Generation with Design Tokens",
      date: "May 08, 2026",
      category: "Technical",
      desc: "A deep dive into our mapping systems and how we maintain 99.9% semantic accuracy across logic tiers.",
      content: `When we talk about software architecture, consistency is everything. Architect.AI uses a sophisticated design token system that bridges the gap between high-level blueprints and production-ready code.

      Key takeaways:
      - Variable mapping across DB schemas.
      - Automating API endpoints from relationship graphs.
      - Reducing technical debt by 40% through AI-enforced patterns.`,
      img: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?q=80&w=2070&auto=format&fit=crop"
    },
    {
      id: 3,
      title: "Sustainable Building Through Computational Design",
      date: "May 02, 2026",
      category: "Case Study",
      desc: "Exploring how Architect.AI helped design a carbon-negative residential community in northern Europe.",
      content: `Computational design allows us to model every ray of sunlight and every breeze of wind. In our latest project in Norway, we used Architect.AI to optimize solar gain, reducing heating costs by 65%.

      The project demonstrates that high-end architecture and radical sustainability are not mutually exclusive.`,
      img: "https://images.unsplash.com/photo-1518005020251-5965acb974ca?q=80&w=2070&auto=format&fit=crop"
    }
  ];

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'ai'; content: string }[]>([]);
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);

  const handleAiChat = async () => {
    if (!chatInput.trim() || !blueprint) return;
    
    const userMsg = chatInput.trim();
    setChatInput('');
    setChatHistory(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsAiProcessing(true);
    
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API Key Missing");
      
      const ai = new GoogleGenAI({ apiKey });
      
      const promptText = `
        You are an Architect AI. Refine the blueprint below based on the user instruction.
        
        IDEA: ${blueprint.data?.idea}
        COMPONENTS: ${blueprint.data?.components.map(c => c.name).join(', ')}
        
        USER INSTRUCTION: "${userMsg}"
        
        Return a helpful response explaining how the architecture will be refined.
        If the user asks for a specific addition like a database, explain why it's good in this context.
      `;

      const result = await ai.models.generateContent({
        model: "gemini-1.5-flash",
        contents: [
          { role: "user", parts: [{ text: promptText }] }
        ]
      });

      const text = result.text || "";
      setChatHistory(prev => [...prev, { role: 'ai', content: text }]);
    } catch (err) {
      console.error(err);
      setChatHistory(prev => [...prev, { role: 'ai', content: "I encountered an error connecting to my architectural database. Check your API key." }]);
    } finally {
      setIsAiProcessing(false);
    }
  };

  const SharedNavbar = () => (
    <nav className="fixed top-0 w-full z-50 border-b border-white/5 bg-black/50 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => { setView('landing'); setIsMobileMenuOpen(false); }}>
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Cpu className="w-6 h-6 text-white" />
          </div>
          <span className="text-xl font-bold tracking-tighter">ARCHITECT<span className="text-indigo-500">.AI</span></span>
        </div>
        
        {/* Desktop Menu */}
        <div className="hidden md:flex items-center gap-8 text-sm font-medium">
          <button 
            onClick={() => {
              setView('landing');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }} 
            className={cn("transition-colors", view === 'landing' ? "text-white font-bold" : "text-gray-400 hover:text-white")}
          >
            Home
          </button>
          <button 
            onClick={() => setView('blog')} 
            className={cn("transition-colors", view === 'blog' || view === 'blog-post' ? "text-white font-bold" : "text-gray-400 hover:text-white")}
          >
            Blog
          </button>
          <button 
            onClick={() => {
              if (view !== 'landing') setView('landing');
              setTimeout(() => {
                document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });
              }, 100);
            }}
            className="text-gray-400 hover:text-white transition-colors"
          >
            Features
          </button>
          <button 
            onClick={() => {
              if (view !== 'landing') setView('landing');
              setTimeout(() => {
                document.getElementById('showcase')?.scrollIntoView({ behavior: 'smooth' });
              }, 100);
            }}
            className="text-gray-400 hover:text-white transition-colors"
          >
            Showcase
          </button>
          <button 
            onClick={() => setView('pricing-plans')}
            className={cn("transition-colors", view === 'pricing-plans' ? "text-white font-bold" : "text-gray-400 hover:text-white")}
          >
            Pricing
          </button>
        </div>

        <div className="hidden md:flex items-center gap-4">
          <button onClick={() => setView('login')} className="text-sm font-semibold hover:text-indigo-400 transition-colors">Log In</button>
          <button onClick={() => setView('signup')} className="px-5 py-2.5 bg-white text-black rounded-full text-sm font-bold hover:bg-indigo-50 transition-all shadow-xl">Get Started</button>
        </div>

        {/* Mobile menu button */}
        <button 
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="md:hidden p-2 text-gray-400 hover:text-white transition-colors"
        >
          {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Menu Dropdown */}
      <motion.div 
        initial={false}
        animate={isMobileMenuOpen ? "open" : "closed"}
        variants={{
          open: { opacity: 1, height: 'auto', display: 'block' },
          closed: { opacity: 0, height: 0, transitionEnd: { display: 'none' } }
        }}
        className="md:hidden bg-black/90 border-b border-white/5 overflow-hidden"
      >
        <div className="p-6 flex flex-col gap-6 text-lg font-medium text-gray-400">
          <button onClick={() => { setView('landing'); setIsMobileMenuOpen(false); }} className="text-left hover:text-white transition-colors">Home</button>
          <button onClick={() => { setView('blog'); setIsMobileMenuOpen(false); }} className="text-left hover:text-white transition-colors">Blog</button>
          <button onClick={() => { setView('pricing-plans'); setIsMobileMenuOpen(false); }} className="text-left hover:text-white transition-colors">Pricing</button>
          <button onClick={() => { 
            if (view !== 'landing') setView('landing');
            setTimeout(() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }), 100);
            setIsMobileMenuOpen(false);
          }} className="text-left hover:text-white transition-colors">Features</button>
          <div className="pt-6 border-t border-white/5 flex flex-col gap-4">
            <button onClick={() => { setView('login'); setIsMobileMenuOpen(false); }} className="text-left text-sm font-semibold hover:text-indigo-400 transition-colors">Log In</button>
            <button onClick={() => { setView('signup'); setIsMobileMenuOpen(false); }} className="w-full py-4 bg-white text-black rounded-2xl text-center text-sm font-bold hover:bg-indigo-50 transition-all">Get Started</button>
          </div>
        </div>
      </motion.div>
    </nav>
  );

  const BlogPostDetail = () => {
    if (!selectedPost) return null;
    return (
      <div className="min-h-screen bg-[#050505] text-white selection:bg-indigo-500/30 overflow-x-hidden">
        <SharedNavbar />
        <div className="pt-32 pb-20 px-6">
          <div className="max-w-3xl mx-auto">
            <button 
              onClick={() => setView('blog')}
              className="flex items-center gap-2 text-gray-500 hover:text-white transition-colors mb-8 text-sm font-bold uppercase tracking-widest"
            >
              <ArrowRight className="w-4 h-4 rotate-180" /> Back to Blog
            </button>
            <div className="text-indigo-400 text-xs font-black uppercase tracking-widest mb-4">
              {selectedPost.category} — {selectedPost.date}
            </div>
            <h1 className="text-5xl md:text-7xl font-black mb-12 leading-tight">{selectedPost.title}</h1>
            <div className="w-full aspect-video rounded-[40px] overflow-hidden mb-12 border border-white/10 shadow-2xl">
              <img src={selectedPost.img} alt="" className="w-full h-full object-cover" />
            </div>
            <div className="prose prose-invert max-w-none">
              <div className="text-gray-400 text-xl leading-relaxed whitespace-pre-line font-medium">
                {selectedPost.content}
              </div>
            </div>
            <div className="mt-20 pt-12 border-t border-white/5 flex items-center gap-6">
              <div className="w-12 h-12 bg-indigo-500 rounded-full flex items-center justify-center text-xl font-bold">A</div>
              <div>
                <div className="text-white font-bold">Architect Editorial Team</div>
                <div className="text-gray-500 text-sm">Insights into the future of design.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const BlogPage = () => (
    <div className="min-h-screen bg-[#050505] text-white selection:bg-indigo-500/30 overflow-x-hidden">
      <SharedNavbar />

      <div className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto">
          <header className="mb-20 text-center">
            <motion.h1 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-6xl font-black mb-6"
            >
              Architect <span className="text-indigo-500">Insights</span>
            </motion.h1>
            <p className="text-gray-500 text-xl max-w-2xl mx-auto font-medium">Deep dives into AI design patterns, architectural trends, and the future of building.</p>
          </header>

          <div className="grid gap-12">
            {BLOG_POSTS.map((post, i) => (
              <motion.article 
                key={`blog-post-${i}`}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className="group cursor-pointer"
                onClick={() => {
                  setSelectedPost(post);
                  setView('blog-post');
                  window.scrollTo(0, 0);
                }}
              >
                <div className="grid md:grid-cols-2 gap-8 bg-white/[0.02] border border-white/5 rounded-[40px] overflow-hidden hover:border-indigo-500/30 transition-all">
                  <div className="relative h-64 md:h-full overflow-hidden text-white">
                    <img src={post.img} alt="" className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
                    <div className="absolute top-6 left-6 px-4 py-2 bg-black/50 backdrop-blur-md rounded-full text-[10px] font-black uppercase tracking-widest text-indigo-400 border border-white/10">
                      {post.category}
                    </div>
                  </div>
                  <div className="p-10 flex flex-col justify-center">
                    <div className="text-gray-500 text-xs font-bold uppercase tracking-widest mb-4">{post.date}</div>
                    <h2 className="text-3xl font-bold mb-4 group-hover:text-indigo-400 transition-colors">{post.title}</h2>
                    <p className="text-gray-400 leading-relaxed mb-8">{post.desc}</p>
                    <div className="flex items-center gap-2 text-indigo-400 font-bold text-sm uppercase tracking-tighter">
                      Read Full Article <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const AuthPage = ({ type }: { type: 'login' | 'signup' }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [loading, setLoading] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoading(true);
      setAuthError(null);
      try {
        if (type === 'signup') {
          await signUpWithEmail(email, password, name);
        } else {
          await signInWithEmail(email, password);
        }
        setView('app');
        showToast(type === 'login' ? 'Successfully logged in' : 'Account created successfully', 'success');
      } catch (err: any) {
        setAuthError(err.message || 'Authentication failed');
        showToast(err.message || 'Authentication failed', 'error');
      } finally {
        setLoading(false);
      }
    };

    const handleGoogleAuth = async () => {
      setLoading(true);
      setAuthError(null);
      try {
        await signInWithGoogle();
        setView('app');
        showToast('Successfully authenticated with Google', 'success');
      } catch (err: any) {
        setAuthError(err.message || 'Google Auth failed');
        showToast(err.message || 'Google Auth failed', 'error');
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#020202] flex items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_0%,rgba(99,102,241,0.15),transparent_50%)]" />
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md bg-black border border-white/10 rounded-[48px] p-12 relative z-10 shadow-2xl"
        >
          <button onClick={() => setView('landing')} className="absolute top-10 left-10 text-gray-500 hover:text-white transition-colors group">
            <ArrowLeft className="w-6 h-6 group-hover:-translate-x-1 transition-transform" />
          </button>
          <div className="text-center mb-12">
            <div className="w-20 h-20 bg-indigo-500/10 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-indigo-500/20 shadow-inner">
              <UserIcon className="w-10 h-10 text-indigo-500" />
            </div>
            <h2 className="text-4xl font-bold mb-3">{type === 'login' ? 'Welcome Back' : 'Get Started'}</h2>
            <p className="text-gray-500 text-sm font-medium tracking-tight">
              {type === 'login' ? 'Access your blueprint repository' : 'Join the frontier of AI architecture'}
            </p>
          </div>

          <form className="space-y-6" onSubmit={handleSubmit}>
            {type === 'signup' && (
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest pl-1">Full Name</label>
                <input 
                  type="text" 
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Architect"
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-5 focus:outline-none focus:border-indigo-500/50 focus:ring-4 focus:ring-indigo-500/5 transition-all placeholder:text-gray-700 font-medium"
                />
              </div>
            )}
            <div className="space-y-2">
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest pl-1">Email Identifier</label>
              <input 
                type="email" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="architect@nexus.ai"
                required
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-5 focus:outline-none focus:border-indigo-500/50 focus:ring-4 focus:ring-indigo-500/5 transition-all placeholder:text-gray-700 font-medium"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest pl-1">Security Key</label>
              <input 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-5 focus:outline-none focus:border-indigo-500/50 focus:ring-4 focus:ring-indigo-500/5 transition-all placeholder:text-gray-700 font-medium"
              />
            </div>

            {authError && (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold text-center">
                {authError}
              </div>
            )}

            <button 
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black py-5 rounded-2xl transition-all shadow-2xl shadow-indigo-600/30 text-lg uppercase tracking-widest flex items-center justify-center gap-3"
            >
              {loading ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                type === 'login' ? 'Access System' : 'Initialize Account'
              )}
            </button>
          </form>

          <div className="mt-8">
            <button 
              onClick={handleGoogleAuth}
              disabled={loading}
              className="w-full bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold py-4 rounded-2xl transition-all flex items-center justify-center gap-4 text-sm"
            >
              <Users className="w-5 h-5 text-indigo-400" />
              Continue with Global Identity
            </button>
          </div>

          <div className="mt-12 pt-8 border-t border-white/5 text-center">
            <p className="text-gray-500 text-sm font-medium">
              {type === 'login' ? "New to the platform?" : "Already an architect?"}
              <button 
                onClick={() => { setView(type === 'login' ? 'signup' : 'login'); setAuthError(null); }}
                className="ml-2 text-indigo-400 hover:text-indigo-300 font-black uppercase tracking-wider text-xs"
              >
                {type === 'login' ? 'Sign Up' : 'Log In'}
              </button>
            </p>
          </div>
        </motion.div>
      </div>
    );
  };

  const PricingPage = () => {
    const plans = [
      {
        name: "Starter",
        price: "$0",
        description: "Perfect for exploring the possibilities of AI architecture.",
        features: ["3 Blueprints/mo", "Basic Synthesis", "Standard Models", "Community Access"],
        color: "indigo"
      },
      {
        name: "Pro",
        price: "$49",
        description: "For professional architects building production systems.",
        features: ["Unlimited Blueprints", "Priority Synthesis", "Advanced Models (1.5 Pro)", "Private Repository", "Team Collaboration"],
        active: true,
        color: "purple"
      },
      {
        name: "Team",
        price: "$199",
        description: "Enterprise features for high-velocity software teams.",
        features: ["Everything in Pro", "Custom AI Training", "API Access", "SSO & SAML", "Dedicated Support", "SLA Guarantee"],
        color: "blue"
      }
    ];

    return (
      <div className="min-h-screen bg-[#020202] pt-32 pb-20 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h1 className="text-5xl md:text-7xl font-bold mb-6 tracking-tighter">Choose your <span className="text-indigo-500">Tier</span>.</h1>
            <p className="text-gray-400 text-xl font-medium max-w-2xl mx-auto">Scalable solutions for individual architects and the world's most ambitious teams.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {plans.map((plan, i) => (
              <motion.div 
                key={`plan-${i}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className={cn(
                  "p-12 rounded-[48px] border relative overflow-hidden flex flex-col h-full group transition-all",
                  plan.active 
                    ? "bg-indigo-600 border-indigo-400 shadow-2xl shadow-indigo-600/20 scale-105 z-10" 
                    : "bg-white/[0.02] border-white/5 hover:border-indigo-500/30"
                )}
              >
                {plan.active && (
                  <div className="absolute top-6 right-6 px-4 py-1 bg-white text-indigo-600 rounded-full text-[10px] font-black uppercase tracking-widest">Most Popular</div>
                )}
                
                <div className="mb-8">
                  <h3 className="text-2xl font-bold mb-2">{plan.name}</h3>
                  <div className="flex items-baseline gap-1">
                    <span className="text-5xl font-black">{plan.price}</span>
                    <span className="text-gray-400 text-sm font-bold">/mo</span>
                  </div>
                  <p className="mt-4 text-sm font-medium opacity-80 leading-relaxed">{plan.description}</p>
                </div>

                <div className="space-y-4 mb-12 flex-grow">
                  {plan.features.map((f, j) => (
                    <div key={j} className="flex items-center gap-3">
                      <CheckCircle2 className={cn("w-5 h-5", plan.active ? "text-white" : "text-indigo-500")} />
                      <span className="text-sm font-medium opacity-80">{f}</span>
                    </div>
                  ))}
                </div>

                <button 
                  onClick={() => {
                    if (plan.price === "$0") {
                      setView(user ? 'app' : 'signup');
                    } else {
                      if (!user) {
                        setView('signup');
                      } else {
                        setSelectedPlan({ name: plan.name, price: plan.price });
                        setPaymentStep('method');
                        setView('payment');
                      }
                    }
                  }}
                  className={cn(
                    "w-full py-5 rounded-2xl font-bold text-sm uppercase tracking-widest transition-all",
                    plan.active 
                      ? "bg-white text-black hover:bg-gray-100 shadow-xl" 
                      : "bg-white/5 text-white hover:bg-white/10 border border-white/10"
                  )}
                >
                  {plan.price === "$0" ? "Start Free" : "Upgrade Now"}
                </button>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const PaymentGateway = () => {
    const [trxId, setTrxId] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleMFSSelect = (mfs: 'bkash' | 'nagad' | 'rocket') => {
      setSelectedMFS(mfs);
      setPaymentStep('qr');
    };

    const handlePaymentConfirm = async () => {
      if (!user || !selectedPlan || !selectedMFS) return;
      
      setIsSubmitting(true);
      try {
        await addDoc(collection(db, 'transactions'), {
          userId: user.uid,
          userEmail: user.email,
          userName: user.displayName,
          planName: selectedPlan.name,
          planPrice: selectedPlan.price,
          mfs: selectedMFS,
          trxId: trxId || 'PENDING_VERIFICATION',
          status: 'pending',
          createdAt: serverTimestamp()
        });
        
        // Also notify admin via a simple collection
        await addDoc(collection(db, 'admin_notifications'), {
          type: 'PAYMENT_REQUEST',
          message: `${user.displayName} requested ${selectedPlan.name} via ${selectedMFS.toUpperCase()}`,
          read: false,
          createdAt: serverTimestamp()
        });

        setPaymentStep('confirm');
        showToast('Payment notification sent to admin', 'success');
      } catch (err: any) {
        showToast('Failed to log transaction: ' + err.message, 'error');
      } finally {
        setIsSubmitting(false);
      }
    };

    const mfsInfo = {
      bkash: { name: 'bKash', color: '#E2136E', logoColor: 'bg-pink-600', number: '017XXXXXXXX' },
      nagad: { name: 'Nagad', color: '#E41E26', logoColor: 'bg-red-600', number: '018XXXXXXXX' },
      rocket: { name: 'Rocket', color: '#8C3494', logoColor: 'bg-purple-600', number: '019XXXXXXXX' }
    };

    return (
      <div className="min-h-screen bg-[#020202] pt-32 pb-20 px-6 flex items-center justify-center">
        <div className="w-full max-w-xl">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-black border border-white/10 rounded-[48px] p-12 shadow-2xl relative overflow-hidden"
          >
            <button onClick={() => setView('pricing-plans')} className="absolute top-10 left-10 text-gray-500 hover:text-white transition-colors group">
              <ArrowLeft className="w-6 h-6 group-hover:-translate-x-1 transition-transform" />
            </button>
            
            <div className="text-center mb-10 pt-4">
              <h2 className="text-3xl font-bold mb-2">Secure Checkout</h2>
              <p className="text-gray-500 text-sm font-medium tracking-tight">Completing purchase for {selectedPlan?.name} Plan</p>
            </div>

            {paymentStep === 'method' && (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                <div className="p-6 bg-white/5 rounded-3xl border border-white/10 flex justify-between items-center mb-8">
                  <span className="font-bold text-gray-400 uppercase tracking-widest text-xs">Total Amount</span>
                  <span className="text-2xl font-black text-white">{selectedPlan?.price}</span>
                </div>
                
                <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest pl-1 mb-4">Choose Payment Method</h3>
                
                <div className="grid grid-cols-1 gap-4">
                  {(['bkash', 'nagad', 'rocket'] as const).map((mfs) => (
                    <button 
                      key={mfs}
                      onClick={() => handleMFSSelect(mfs)}
                      className="group p-6 bg-white/[0.03] border border-white/10 rounded-2xl hover:border-indigo-500/50 hover:bg-white/[0.06] transition-all flex items-center justify-between"
                    >
                      <div className="flex items-center gap-4">
                        <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center text-white font-black", mfsInfo[mfs].logoColor)}>
                          {mfs[0].toUpperCase()}
                        </div>
                        <span className="text-lg font-bold">{mfsInfo[mfs].name}</span>
                      </div>
                      <ChevronRight className="w-5 h-5 text-gray-600 group-hover:text-white transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {paymentStep === 'qr' && selectedMFS && (
              <div className="text-center space-y-8 animate-in fade-in zoom-in duration-300">
                <div className="flex justify-center">
                  <div className={cn("inline-flex items-center gap-2 px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mb-4", mfsInfo[selectedMFS].logoColor + " text-white")}>
                    {mfsInfo[selectedMFS].name} Payment
                  </div>
                </div>

                <div className="bg-white p-6 rounded-3xl mx-auto w-64 h-64 flex items-center justify-center shadow-2xl relative">
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 border-8 border-black p-4 flex flex-wrap gap-2">
                      <QrCode className="w-full h-full text-black" />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="bg-white/5 border border-white/10 p-4 rounded-2xl">
                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Merchant Number</p>
                    <p className="text-2xl font-black text-indigo-400 tracking-wider font-mono">{mfsInfo[selectedMFS].number}</p>
                  </div>
                  
                  <p className="text-sm text-gray-400 leading-relaxed px-10">
                    Scan QR or send money to the number above.
                  </p>

                  <div className="space-y-4 pt-4">
                    <div className="space-y-2 text-left">
                      <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest pl-1">Transaction ID (Optional)</label>
                      <input 
                        type="text" 
                        value={trxId}
                        onChange={(e) => setTrxId(e.target.value)}
                        placeholder="TRX1234567890"
                        className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 focus:outline-none focus:border-indigo-500/50 transition-all placeholder:text-gray-700 font-medium"
                      />
                    </div>
                    <button 
                      onClick={handlePaymentConfirm}
                      disabled={isSubmitting}
                      className="w-full bg-white text-black font-black py-5 rounded-2xl hover:bg-gray-100 transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-3"
                    >
                      {isSubmitting ? <RefreshCw className="w-5 h-5 animate-spin" /> : "I have paid"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {paymentStep === 'confirm' && (
              <div className="text-center space-y-8 animate-in fade-in zoom-in duration-500">
                <div className="w-24 h-24 bg-green-500/10 rounded-full flex items-center justify-center mx-auto border border-green-500/20 shadow-2xl shadow-green-500/20">
                  <CheckCircle2 className="w-12 h-12 text-green-500" />
                </div>
                
                <div>
                  <h3 className="text-3xl font-bold mb-2">Request Logged</h3>
                  <p className="text-gray-500 text-sm font-medium tracking-tight px-12 leading-relaxed">
                    Agent has notified the nexus core. Your {selectedPlan?.name} protocol will be authorized once verification completes.
                  </p>
                </div>

                <div className="pt-6">
                  <button 
                    onClick={() => setView('app')}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-black py-5 rounded-2xl transition-all shadow-xl shadow-indigo-600/30 uppercase tracking-widest text-sm"
                  >
                    Return to Mission Hub
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    );
  };
  const AdminPanel = () => (
    <div className="min-h-screen bg-[#020202] text-white flex flex-col font-sans">
      <div className="flex flex-1 h-screen overflow-hidden">
        {/* Sidebar */}
        <aside className="w-80 border-r border-white/5 bg-black/50 p-8 flex flex-col">
          <div className="flex items-center gap-4 mb-16">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-600/20">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="font-black tracking-tighter text-lg leading-none">CORE ADMIN</div>
              <div className="text-[10px] font-black text-indigo-500 tracking-[0.2em] uppercase mt-1">Platform Hub</div>
            </div>
          </div>
          
          <nav className="space-y-3 flex-1">
            {[
              { icon: Layout, label: 'Ecosystem', id: 'ecosystem' },
              { icon: FileText, label: 'Global Registry', id: 'blueprints' },
              { icon: CreditCard, label: 'Transactions', id: 'transactions', badge: transactions.filter(t => t.status === 'pending').length },
              { icon: Users, label: 'Identity Management', id: 'users' },
            ].map((item: any) => (
              <button 
                key={item.id} 
                onClick={() => setAdminTab(item.id)}
                className={cn(
                  "w-full flex items-center justify-between px-5 py-4 rounded-2xl text-sm font-bold transition-all group",
                  adminTab === item.id ? "bg-indigo-600 text-white shadow-xl shadow-indigo-600/20" : "text-gray-500 hover:bg-white/5 hover:text-white"
                )}
              >
                <div className="flex items-center gap-4">
                  <item.icon className={cn("w-5 h-5", adminTab === item.id ? "text-white" : "text-gray-600 group-hover:text-indigo-400")} />
                  {item.label}
                </div>
                {item.badge > 0 && (
                  <span className="w-5 h-5 bg-indigo-400 text-black text-[10px] font-black rounded-full flex items-center justify-center animate-pulse">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <button onClick={() => setView('app')} className="mt-8 flex items-center gap-3 px-5 py-4 text-gray-500 hover:text-white transition-all font-bold text-sm bg-white/5 rounded-2xl mb-4">
            <ArrowLeft className="w-5 h-5" /> Back to Architect
          </button>
        </aside>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-12 bg-[radial-gradient(circle_at_100%_0%,rgba(99,102,241,0.05),transparent_40%)]">
          {adminTab === 'ecosystem' && (
            <div className="animate-in fade-in duration-500">
              <header className="flex items-center justify-between mb-16">
                <div>
                  <h1 className="text-5xl font-black mb-3">System Metrics</h1>
                  <p className="text-gray-500 font-medium tracking-tight">Active monitoring of world-wide blueprint operations</p>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-right">
                    <div className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2">Service Status</div>
                    <div className="flex items-center gap-3 bg-green-500/10 px-4 py-2 rounded-full border border-green-500/20">
                      <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_rgba(34,197,94,1)]" />
                      <span className="text-green-500 text-xs font-black uppercase tracking-widest">Operational</span>
                    </div>
                  </div>
                </div>
              </header>

              <div className="grid grid-cols-3 gap-8 mb-16">
                {[
                  { label: 'Project Volume', value: '42,891', trend: '+14.2%', icon: BarChart3, color: 'text-indigo-400' },
                  { label: 'Compute Usage', value: '89.4%', trend: '-2.1%', icon: Cpu, color: 'text-purple-400' },
                  { label: 'Storage Used', value: '1.2 PB', trend: '+0.8%', icon: Database, color: 'text-pink-400' },
                ].map((stat, i) => (
                  <div key={`eco-stat-${i}`} className="bg-white/[0.02] border border-white/5 rounded-[40px] p-10 relative overflow-hidden group hover:border-white/10 transition-all">
                    <stat.icon className="absolute -right-8 -bottom-8 w-40 h-40 text-white/5 group-hover:text-white/[0.08] transition-all" />
                    <div className="relative z-10">
                      <div className="text-[10px] font-black text-gray-500 uppercase tracking-[0.2em] mb-6">{stat.label}</div>
                      <div className={cn("text-5xl font-black mb-4", stat.color)}>{stat.value}</div>
                      <div className={cn(
                        "text-xs font-black flex items-center gap-2",
                        stat.trend.startsWith('+') ? "text-green-500" : "text-amber-500"
                      )}>
                        {stat.trend.startsWith('+') ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                        {stat.trend} vs last cycle
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-8">
                <div className="bg-white/[0.02] border border-white/5 rounded-[40px] p-10">
                  <div className="flex items-center justify-between mb-10">
                    <h2 className="text-2xl font-black">Recent Activity</h2>
                  </div>
                  <div className="space-y-4">
                    {[1, 2, 3, 4].map((_, i) => (
                      <div key={`eco-activity-${i}`} className="flex items-center justify-between p-5 bg-black/40 border border-white/5 rounded-3xl hover:border-indigo-500/30 transition-all cursor-pointer group">
                        <div className="flex items-center gap-5">
                          <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                            <FileText className="w-6 h-6" />
                          </div>
                          <div>
                            <div className="font-bold text-sm">Design Token System</div>
                            <div className="text-[10px] text-gray-600 font-mono tracking-widest uppercase">Author: user_9281 · 2m</div>
                          </div>
                        </div>
                        <div className="px-3 py-1 bg-green-500/10 border border-green-500/20 text-[9px] font-black text-green-500 rounded-lg tracking-widest uppercase">Done</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white/[0.02] border border-white/5 rounded-[40px] p-10 flex flex-col">
                  <h2 className="text-2xl font-black mb-10">System Load</h2>
                  <div className="flex-1 flex flex-col justify-between">
                    {[
                      { label: "AI Translation", val: 88 },
                      { label: "Rendering Pipeline", val: 45 },
                      { label: "Data Integrity", val: 92 },
                      { label: "Response Latency", val: 12 }
                    ].map((l, i) => (
                      <div key={`system-load-${i}`} className="space-y-3">
                        <div className="flex justify-between text-[10px] font-black uppercase tracking-widest">
                          <span className="text-gray-500">{l.label}</span>
                          <span className="text-white">{l.val}%</span>
                        </div>
                        <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${l.val}%` }}
                            transition={{ delay: i * 0.1 }}
                            className={cn(
                              "h-full rounded-full shadow-[0_0_10px_rgba(99,102,241,0.5)]",
                              l.val > 80 ? "bg-indigo-500" : l.val > 40 ? "bg-purple-500" : "bg-pink-500"
                            )}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {adminTab === 'blueprints' && (
            <div className="animate-in fade-in duration-500">
              <header className="flex items-center justify-between mb-16">
                <div>
                  <h1 className="text-5xl font-black mb-3 text-indigo-400">Global Registry</h1>
                  <p className="text-gray-500 font-medium tracking-tight">Active surveillance of all cross-platform architectural artifacts</p>
                </div>
                <div className="bg-indigo-500/10 px-6 py-3 rounded-2xl border border-indigo-500/20">
                  <span className="text-indigo-400 font-black text-sm uppercase tracking-widest">Total Blueprints: {all_blueprints.length}</span>
                </div>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {all_blueprints.map((bp, bpIdx) => (
                  <motion.div 
                    key={`registry-${bp.id}-${bpIdx}`}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-white/[0.02] border border-white/10 rounded-[32px] p-8 hover:border-indigo-500/30 transition-all group relative overflow-hidden"
                  >
                    <div className="absolute -right-8 -top-8 w-32 h-32 bg-indigo-600/5 rounded-full blur-3xl group-hover:bg-indigo-600/10 transition-all" />
                    
                    <div className="flex items-center gap-2 mb-6">
                      <div className="w-2 h-2 rounded-full bg-indigo-500 group-hover:animate-ping" />
                      <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{bp.data?.domain || 'UNCATEGORIZED'}</span>
                    </div>

                    <h3 className="text-xl font-bold mb-4 line-clamp-1">{bp.idea}</h3>
                    
                    <div className="space-y-3 mb-8">
                      <div className="flex items-center justify-between text-[10px] font-black uppercase text-gray-600 tracking-[0.1em]">
                        <span>Architect</span>
                        <span className="text-indigo-400 truncate max-w-[200px]">{bp.userEmail}</span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-black uppercase text-gray-600 tracking-[0.1em]">
                        <span>Complexity</span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3].map((s) => (
                            <div key={s} className={cn("w-2 h-2 rounded-full", bp.complexity > s ? "bg-indigo-500" : "bg-white/5")} />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-6 border-t border-white/5">
                      <div className="flex items-center gap-4 text-xs font-mono text-gray-500">
                        <span className="flex items-center gap-1.5"><Layers className="w-4 h-4" /> {bp.data?.components?.length || 0}</span>
                        <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {bp.data?.total_hours || 0}h</span>
                      </div>
                      <button 
                        onClick={() => {
                          loadBlueprint(bp);
                          setView('app');
                        }}
                        className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                      >
                        Inspect
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          {adminTab === 'transactions' && (
            <div className="animate-in fade-in duration-500">
              <header className="flex items-center justify-between mb-16">
                <div>
                  <h1 className="text-5xl font-black mb-3 text-indigo-400">Transaction Queue</h1>
                  <p className="text-gray-500 font-medium tracking-tight">Verify MFS payments and activate protocol licenses</p>
                </div>
                <div className="bg-indigo-500/10 px-6 py-3 rounded-2xl border border-indigo-500/20">
                  <span className="text-indigo-400 font-black text-sm uppercase tracking-widest">Pending: {transactions.filter(t => t.status === 'pending').length}</span>
                </div>
              </header>

              <div className="space-y-6">
                {transactions.length === 0 ? (
                  <div className="text-center py-32 border-2 border-dashed border-white/5 rounded-[40px]">
                    <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-6 text-gray-700">
                      <CreditCard className="w-8 h-8" />
                    </div>
                    <p className="text-gray-500 font-bold uppercase tracking-widest text-xs">No pending transactions recorded in the nexus</p>
                  </div>
                ) : (
                  transactions.map((t) => (
                    <motion.div 
                      key={`transaction-node-${t.id}`}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="bg-white/[0.02] border border-white/10 rounded-[32px] p-8 hover:border-indigo-500/30 transition-all flex items-center justify-between group"
                    >
                      <div className="flex items-center gap-8">
                        <div className={cn(
                          "w-16 h-16 rounded-2xl flex items-center justify-center text-white font-black text-xl shadow-lg",
                          t.mfs === 'bkash' ? "bg-pink-600" : t.mfs === 'nagad' ? "bg-red-600" : "bg-purple-600"
                        )}>
                          {t.mfs[0].toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-3 mb-1">
                            <span className="text-xl font-bold">{t.userName || t.userEmail}</span>
                            <span className="px-3 py-1 bg-white/5 border border-white/10 text-[9px] font-black text-gray-400 rounded-lg tracking-widest uppercase">{t.planName}</span>
                          </div>
                          <div className="flex items-center gap-4 text-xs font-mono text-gray-500">
                            <span>Amount: <span className="text-white font-bold">{t.planPrice}</span></span>
                            <span>TrxID: <span className="text-indigo-400 font-bold">{t.trxId}</span></span>
                            <span>MFS: <span className="text-white uppercase font-bold">{t.mfs}</span></span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        {t.status === 'pending' ? (
                          <>
                            <button 
                              onClick={() => handleUpdateTransactionStatus(t.id, 'rejected')}
                              className="px-6 py-3 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                            >
                              Reject
                            </button>
                            <button 
                              onClick={() => handleUpdateTransactionStatus(t.id, 'approved')}
                              className="px-6 py-3 bg-green-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-green-400 transition-all shadow-lg shadow-green-500/20"
                            >
                              Approve & Active
                            </button>
                          </>
                        ) : (
                          <div className={cn(
                            "px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest border",
                            t.status === 'approved' ? "bg-green-500/10 border-green-500/20 text-green-500" : "bg-red-500/10 border-red-500/20 text-red-500"
                          )}>
                            {t.status}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </div>
          )}

          {adminTab === 'users' && (
            <div className="animate-in fade-in duration-500">
              <header className="flex items-center justify-between mb-16">
                <div>
                  <h1 className="text-5xl font-black mb-3 text-purple-400">Identity Registry</h1>
                  <p className="text-gray-500 font-medium tracking-tight">Active surveillance of all system architects</p>
                </div>
                <div className="bg-purple-500/10 px-6 py-3 rounded-2xl border border-purple-500/20">
                  <span className="text-purple-400 font-black text-sm uppercase tracking-widest">Total Nodes: {users_list.length}</span>
                </div>
              </header>

              <div className="grid grid-cols-1 gap-6">
                {users_list.map((u) => (
                  <motion.div 
                    key={`user-node-${u.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white/[0.02] border border-white/10 rounded-[32px] p-8 hover:border-purple-500/30 transition-all flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-6">
                      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-white p-4 shadow-xl">
                        <UserIcon className="w-full h-full" />
                      </div>
                      <div>
                        <div className="flex items-center gap-3 mb-1">
                          <span className="text-xl font-bold">{u.displayName || 'Unnamed Architect'}</span>
                          <span className={cn(
                            "px-3 py-1 text-[9px] font-black rounded-lg tracking-widest uppercase border",
                            u.role === UserRole.ADMIN ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400" : "bg-white/5 border-white/10 text-gray-400"
                          )}>
                            {u.role}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-gray-500 flex items-center gap-4">
                          <span>{u.email}</span>
                          <span>UID: {u.id.substring(0, 8)}...</span>
                          {u.createdAt && (
                            <span>Joined: {new Date(u.createdAt.seconds * 1000).toLocaleDateString()}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      {u.uid !== user?.uid && (
                        <button 
                          onClick={() => handleUpdateUserRole(u.id, u.role === UserRole.ADMIN ? UserRole.VIEWER : UserRole.ADMIN)}
                          className={cn(
                            "px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border",
                            u.role === UserRole.ADMIN 
                              ? "bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border-red-500/20" 
                              : "bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/20 border-transparent"
                          )}
                        >
                          {u.role === UserRole.ADMIN ? 'Revoke Admin' : 'Grant Admin'}
                        </button>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#020202] flex items-center justify-center">
        <div className="flex flex-col items-center gap-6">
          <div className="w-16 h-16 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin shadow-[0_0_20px_rgba(99,102,241,0.3)]" />
          <div className="text-indigo-400 font-bold tracking-[0.3em] uppercase text-xs animate-pulse">Initializing Interface...</div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(
      "min-h-screen font-sans transition-all duration-400 selection:bg-indigo-500/30",
      theme === 'dark' ? "bg-[#050505] text-gray-200" :
      theme === 'light' ? "bg-white text-gray-900" :
      "bg-black text-[#0f0] font-mono"
    )}>
      <AnimatePresence mode="wait">
        {view === 'landing' && (
          <motion.div key="landing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.5 }}>
            <LandingPage />
          </motion.div>
        )}

        {view === 'blog' && (
          <motion.div key="blog" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
            <BlogPage />
          </motion.div>
        )}

        {(view === 'login' || view === 'signup') && (
          <motion.div key="auth" initial={{ opacity: 0, scale: 1.05 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ type: "spring", damping: 25, stiffness: 200 }}>
            <AuthPage type={view as 'login' | 'signup'} />
          </motion.div>
        )}

        {view === 'admin' && (
          <motion.div key="admin" initial={{ opacity: 0, x: 100 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -100 }} transition={{ type: "spring", damping: 30, stiffness: 150 }}>
            <AdminPanel />
          </motion.div>
        )}

        {view === 'pricing-plans' && (
          <motion.div key="pricing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <SharedNavbar />
            <PricingPage />
          </motion.div>
        )}

        {view === 'payment' && (
          <motion.div key="payment" initial={{ opacity: 0, scale: 1.1 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
            <SharedNavbar />
            <PaymentGateway />
          </motion.div>
        )}

        {(view === 'app' || view === 'workspace') && (
          <motion.div key="app" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="h-screen flex flex-col overflow-hidden">
            {/* Background Decor */}
            <div className="fixed inset-0 pointer-events-none -z-10">
              <AnimatePresence>
                {theme !== 'high-contrast' && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.2 }}
                    exit={{ opacity: 0 }}
                    className="h-full w-full"
                  >
                    <div className={cn(
                      "absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full blur-[120px]",
                      theme === 'dark' ? "bg-indigo-500" : "bg-indigo-200"
                    )} />
                    <div className={cn(
                      "absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full blur-[120px]",
                      theme === 'dark' ? "bg-purple-500" : "bg-purple-200"
                    )} />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <header className={cn(
              "sticky top-0 z-50 border-b backdrop-blur-md transition-all shrink-0",
              theme === 'dark' ? "border-white/5 bg-[#050505]/80" :
              theme === 'light' ? "border-gray-200 bg-white/80" :
              "border-[#0f0]/20 bg-black/90"
            )}>
              <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div 
                    className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center shadow-lg cursor-pointer transition-transform hover:scale-105",
                      theme === 'dark' ? "bg-gradient-to-br from-indigo-500 to-purple-600 shadow-indigo-500/20" :
                      theme === 'light' ? "bg-indigo-600 shadow-indigo-200" :
                      "bg-[#0f0] animate-pulse"
                    )} 
                    onClick={() => setView('landing')}
                  >
                    <Cpu className={cn("w-5 h-5", theme === 'high-contrast' ? "text-black" : "text-white")} />
                  </div>
                  <h1 
                    className={cn(
                      "font-extrabold text-xl tracking-tighter cursor-pointer",
                      theme === 'dark' ? "text-white" :
                      theme === 'light' ? "text-gray-900" :
                      "text-[#0f0]"
                    )}
                    onClick={() => setView('landing')}
                  >
                    ARCHITECT<span className={theme === 'high-contrast' ? "text-white underline" : "text-indigo-500"}>.AI</span>
                  </h1>
                </div>

                <div className="flex items-center gap-6">
                  <nav className="hidden md:flex items-center gap-1.5 p-1 bg-white/5 rounded-xl border border-white/10">
                    <button 
                      onClick={() => {setShowWorkspace(false); setView('app');}}
                      className={cn(
                        "px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-all",
                        !showWorkspace ? "bg-indigo-600 text-white shadow-lg" : "text-gray-500 hover:text-gray-300"
                      )}
                    >
                      Architect
                    </button>
                    <button 
                      onClick={() => {setShowWorkspace(true); setView('workspace');}}
                      className={cn(
                        "px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-all",
                        showWorkspace ? "bg-indigo-600 text-white shadow-lg" : "text-gray-500 hover:text-gray-300"
                      )}
                    >
                      Workspace
                    </button>
                    <button 
                      onClick={() => setView('blog')}
                      className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-indigo-400 transition-all"
                    >
                      Blog
                    </button>
                    {isAdmin && (
                      <button 
                        onClick={() => setView('admin')}
                        className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest text-gray-500 hover:text-indigo-400 transition-all border border-transparent hover:border-indigo-400/30"
                      >
                        Admin
                      </button>
                    )}
                  </nav>

                  <div className={cn(
                    "flex items-center p-1 rounded-xl transition-all relative overflow-hidden h-9",
                    theme === 'dark' ? "bg-white/5 border border-white/10" :
                    theme === 'light' ? "bg-gray-100 border border-gray-200" :
                    "bg-[#0f0]/10 border border-[#0f0]/30"
                  )}>
                    {[
                      { id: 'light', icon: Sun, label: 'Light' },
                      { id: 'dark', icon: Moon, label: 'Dark' },
                      { id: 'high-contrast', icon: Contrast, label: 'High Contrast' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setTheme(t.id as any)}
                        className={cn(
                          "p-1.5 rounded-lg transition-all relative z-10",
                          theme === t.id 
                            ? (theme === 'dark' ? "text-white" : 
                               theme === 'light' ? "text-indigo-600" :
                               "text-black")
                            : (theme === 'high-contrast' ? "text-[#0f0]/50 hover:text-[#0f0]" : "text-gray-500 hover:text-indigo-500")
                        )}
                        title={t.label}
                      >
                        {theme === t.id && (
                          <motion.div
                            layoutId="active-theme-bg"
                            className={cn(
                              "absolute inset-0 rounded-lg shadow-sm -z-10",
                              theme === 'dark' ? "bg-white/10" :
                              theme === 'light' ? "bg-white" :
                              "bg-[#0f0]"
                            )}
                            transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                          />
                        )}
                        <t.icon className="w-4 h-4" />
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 border-l border-white/10 pl-6">
                    {user ? (
                      <div className="flex items-center gap-3">
                        <div className="text-right hidden sm:block">
                          <div className="text-xs font-bold text-white leading-none mb-1">{user.displayName || 'Architect'}</div>
                          <div className="text-[10px] text-gray-500 font-mono leading-none">{user.email}</div>
                        </div>
                        <img src={user.photoURL || `https://ui-avatars.com/api/?name=${user.email}`} alt="" className="w-8 h-8 rounded-full border border-white/10" />
                        <button onClick={logout} className="p-2 text-gray-500 hover:text-white transition-colors">
                          <LogOut className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => setView('login')} className="px-5 py-2 bg-white text-black text-xs font-black uppercase tracking-widest rounded-lg hover:bg-gray-200 transition-colors">
                        Sign In
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </header>

            <main className="flex-1 flex overflow-hidden w-full relative">
              <div className="flex-1 overflow-y-auto">
                <div className="max-w-7xl mx-auto px-4 py-12">

          {blueprint && (
            <div className={cn(
              "hidden sm:flex items-center gap-2 px-3 py-1 rounded-full text-[10px] uppercase font-bold tracking-widest transition-all",
              isAutoSaving || isSaving ? (theme === 'dark' ? "text-indigo-400 bg-indigo-500/10" : "text-indigo-600 bg-indigo-50") :
              isDirty ? (theme === 'dark' ? "text-amber-400 bg-amber-500/10" : "text-amber-600 bg-amber-50") :
              (theme === 'dark' ? "text-green-400 bg-green-500/10" : "text-green-600 bg-green-50")
            )}>
              {isAutoSaving || isSaving ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : isDirty ? (
                <>
                  <AlertCircle className="w-3 h-3" />
                  <span>Unsaved</span>
                </>
              ) : (
                <>
                  <Check className="w-3 h-3" />
                  <span>Saved</span>
                </>
              )}
            </div>
          )}
        <ErrorBoundary theme={theme}>
          {showWorkspace ? (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <h2 className={cn(
                "text-3xl font-bold",
                theme === 'dark' ? "text-white" : theme === 'light' ? "text-gray-900" : "text-[#0f0]"
              )}>Your Saved Blueprints</h2>
              <div className="flex flex-col md:flex-row items-center gap-4">
                <div className="flex bg-white/5 p-1 rounded-xl border border-white/10 overflow-x-auto max-w-full">
                  {['all', 'architecture', 'construction', 'interior design', 'software'].map((type) => (
                    <button
                      key={type}
                      onClick={() => setProjectTypeFilter(type)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap",
                        projectTypeFilter === type
                          ? "bg-indigo-500 text-white shadow-lg"
                          : "text-gray-500 hover:text-gray-300"
                      )}
                    >
                      {type}
                    </button>
                  ))}
                </div>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search className={cn(
                      "w-4 h-4",
                      theme === 'dark' ? "text-gray-500 group-focus-within:text-indigo-400" :
                      theme === 'light' ? "text-gray-400 group-focus-within:text-indigo-600" :
                      "text-[#0f0]/50 group-focus-within:text-[#0f0]"
                    )} />
                  </div>
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search blueprints..."
                    className={cn(
                      "block w-full md:w-64 pl-10 pr-4 py-2 border rounded-xl text-sm transition-all outline-none",
                      theme === 'dark' ? "bg-[#0a0a0a] border-white/10 text-white placeholder-gray-600 focus:border-indigo-500/50" :
                      theme === 'light' ? "bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:border-indigo-600/50" :
                      "bg-black border-[#0f0]/30 text-[#0f0] placeholder-[#0f0]/30 focus:border-[#0f0]"
                    )}
                  />
                </div>
                <button onClick={() => { setShowWorkspace(false); setSearchTerm(''); setProjectTypeFilter('all'); }} className={cn(
                  "text-sm font-bold uppercase tracking-widest",
                  theme === 'dark' ? "text-gray-500 hover:text-white" : "text-gray-400 hover:text-gray-900"
                )}>
                  Exit Workspace
                </button>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {(() => {
                const filtered = savedBlueprints.filter(b => {
                  const searchLower = searchTerm.toLowerCase();
                  const matchesSearch = b.idea?.toLowerCase().includes(searchLower) || 
                                      b.data?.domain?.toLowerCase().includes(searchLower);
                  const projectType = b.data?.physical_project_details?.projectType?.toLowerCase() || 
                                     (b.data?.domain?.toLowerCase() === 'software' ? 'software' : 'software');
                  
                  // Some blueprints might not have physical_project_details if they are pure software
                  // We treat them as 'software' by default
                  const actualType = b.data?.physical_project_details?.projectType?.toLowerCase() || 'software';
                  
                  const matchesType = projectTypeFilter === 'all' || 
                                     actualType === projectTypeFilter.toLowerCase() ||
                                     (projectTypeFilter === 'interior design' && actualType.includes('interior')) ||
                                     (projectTypeFilter === 'architecture' && actualType.includes('architect')) ||
                                     (projectTypeFilter === 'construction' && actualType.includes('construct'));
                  return matchesSearch && matchesType;
                });

                if (filtered.length === 0) {
                  return (
                    <div className={cn(
                      "col-span-full py-20 text-center border-2 border-dashed rounded-3xl",
                      theme === 'dark' ? "border-white/5" : theme === 'light' ? "border-gray-100" : "border-[#0f0]/20"
                    )}>
                      <FolderOpen className="w-12 h-12 text-gray-700 mx-auto mb-4" />
                      <p className="text-gray-500">
                        {searchTerm || projectTypeFilter !== 'all' 
                          ? `No blueprints matching your filters` 
                          : 'Your workspace is empty. Start architecting!'}
                      </p>
                    </div>
                  );
                }

                return filtered.map((saved, i) => (
                  <div 
                    key={`workspace-blueprint-${saved.id}-${i}`}
                    onClick={() => loadBlueprint(saved)}
                    className={cn(
                      "group border rounded-2xl p-6 transition-all cursor-pointer relative overflow-hidden flex flex-col h-full",
                      theme === 'dark' ? "bg-[#0a0a0a] border-white/10 hover:border-indigo-500/50 hover:shadow-2xl hover:shadow-indigo-500/10" :
                      theme === 'light' ? "bg-white border-gray-200 hover:border-indigo-600 shadow-sm" :
                      "bg-black border-[#0f0]/30 hover:border-[#0f0]"
                    )}
                  >
                      <div className={cn(
                        "absolute top-0 right-0 w-32 h-32 blur-3xl transition-colors",
                        theme === 'dark' ? "bg-indigo-500/5 group-hover:bg-indigo-500/10" :
                        theme === 'light' ? "bg-indigo-50/50 group-hover:bg-indigo-100/50" :
                        "bg-[#0f0]/5 group-hover:bg-[#0f0]/10"
                      )} />
                      <div className="flex justify-between items-start mb-4">
                        <div className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider",
                          saved.data.difficulty === 'advanced' ? 'bg-red-500/10 text-red-400' :
                          saved.data.difficulty === 'intermediate' ? 'bg-amber-500/10 text-amber-400' :
                          'bg-green-500/10 text-green-400'
                        )}>
                          {saved.data.difficulty}
                        </div>
                        {isAdmin && (
                          <button 
                            onClick={(e) => deleteBlueprint(saved.id, e)}
                            className="p-1.5 opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-white mb-1 line-clamp-2">{saved.idea}</h3>
                      <div className="flex flex-wrap gap-2 mb-4">
                        {saved.data?.domain && (
                          <div className="text-[10px] font-mono text-indigo-400 uppercase tracking-widest">{saved.data.domain}</div>
                        )}
                        {saved.data?.physical_project_details?.projectType && (
                          <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/5 border border-white/10">
                            <Briefcase className="w-2.5 h-2.5 text-gray-400" />
                            <span className="text-[9px] text-gray-400 uppercase tracking-wider font-bold">
                              {saved.data.physical_project_details.projectType}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-4 mt-auto pt-4 border-t border-white/5">
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <Layers className="w-3.5 h-3.5" />
                          {saved.data.components.length}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500">
                          <History className="w-3.5 h-3.5" />
                          {saved.data.total_hours}h
                        </div>
                        <div className="text-[10px] text-gray-600 font-mono ml-auto">
                          {saved.createdAt?.toDate?.() ? new Date(saved.createdAt.toDate()).toLocaleDateString() : 'Just now'}
                        </div>
                      </div>
                    </div>
                ));
              })()}
            </div>
          </motion.div>
        ) : (
          <>
            <section className="text-center mb-16">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-medium mb-6"
              >
                <Sparkles className="w-3 h-3" />
                <span>AI-Driven System Architecture</span>
              </motion.div>
              <motion.h2 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                style={{ backgroundColor: '#470000' }}
                className="text-4xl md:text-6xl font-bold text-white mb-6 tracking-tight"
              >
                Any Idea. <span className="bg-gradient-to-r from-white to-gray-500 bg-clip-text text-transparent">Instant Blueprint.</span>
              </motion.h2>
              <motion.p 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="text-gray-400 text-lg max-w-2xl mx-auto leading-relaxed mb-10"
              >
                Convert rough concepts into structured execution roadmaps, technical stacks, 
                and visual system flows in seconds.
              </motion.p>

              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3 }}
                style={{ backgroundColor: '#230000' }}
                className="max-w-3xl mx-auto relative group"
              >
                <div className="absolute -inset-1 bg-gradient-to-r from-indigo-500/30 to-purple-500/30 rounded-2xl blur opacity-25 group-focus-within:opacity-50 transition duration-500" />
                <div className={cn(
                  "relative border rounded-2xl p-2 flex flex-col md:flex-row gap-2 transition-all",
                  theme === 'dark' ? "bg-[#0a0a0a] border-white/10 shadow-2xl" :
                  theme === 'light' ? "bg-white border-gray-200 shadow-xl" :
                  "bg-black border-[#0f0] border-2"
                )} style={{ backgroundColor: '#011d00' }}>
                  <textarea
                    value={idea}
                    onChange={(e) => setIdea(e.target.value)}
                    placeholder="Ex: Build a social media app for retro gamers using React and GraphQL..."
                    style={{ color: '#ffffff' }}
                    className={cn(
                      "flex-1 bg-transparent border-0 ring-0 focus:ring-0 placeholder-gray-600 p-4 resize-none min-h-[120px]",
                      theme === 'dark' ? "text-white" : theme === 'light' ? "text-gray-900" : "text-[#0f0] font-mono"
                    )}
                  />
                  
                  {uploadedImage && (
                    <div className="absolute left-4 bottom-4 z-10">
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="relative group/thumb"
                      >
                        <img 
                          src={uploadedImage} 
                          alt="Context" 
                          className="w-20 h-20 object-cover rounded-lg border-2 border-indigo-500 shadow-lg"
                        />
                        <button 
                          onClick={removeUploadedImage}
                          className="absolute -top-2 -right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover/thumb:opacity-100 transition-opacity"
                        >
                          <CloseIcon className="w-3 h-3" />
                        </button>
                      </motion.div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2 p-2">
                    <div className="flex items-center gap-2 px-2">
                       <label className="cursor-pointer group/img">
                          <input 
                            type="file" 
                            accept="image/*" 
                            className="hidden" 
                            onChange={handlePhotoUpload}
                          />
                          <div className={cn(
                            "p-2 rounded-xl border transition-all flex items-center gap-2",
                            uploadedImage ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-400" : 
                            "bg-white/5 border-white/10 text-gray-500 hover:text-white hover:bg-white/10"
                          )}>
                            <Camera className="w-4 h-4" />
                            <span className="text-[10px] font-bold uppercase tracking-wider">
                              {uploadedImage ? "Change Photo" : "Add Context Photo"}
                            </span>
                          </div>
                       </label>
                    </div>
                    
                    <button
                      onClick={handleGenerate}
                      disabled={!canEdit || isGenerating || !idea.trim()}
                      className={cn(
                        "md:px-8 py-3 font-bold rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap",
                        theme === 'dark' ? "bg-white text-black hover:bg-gray-200" :
                        theme === 'light' ? "bg-indigo-600 text-white hover:bg-indigo-700" :
                        "bg-[#0f0] text-black hover:bg-[#0f0]/80"
                      )}
                    >
                      {!canEdit && !isGenerating && <Lock className="w-4 h-4" />}
                      {isGenerating ? (
                        <>
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                          >
                            <Workflow className="w-5 h-5" />
                          </motion.div>
                          Architecting...
                        </>
                      ) : (
                        <>
                          <Send className="w-5 h-5" />
                          Generate Blueprint
                        </>
                      )}
                    </button>
                    {user && idea.trim() && (
                      <button
                        onClick={handleSaveTemplate}
                        disabled={isSavingTemplate}
                        className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-[10px] font-bold text-gray-400 hover:text-white hover:bg-white/10 transition-all uppercase tracking-wider"
                      >
                        {isSavingTemplate ? <Workflow className="w-3 h-3 animate-spin" /> : <Star className="w-3 h-3" />}
                        Save Prompt as Template
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
              
              <div className="mt-8 flex items-center justify-center gap-2 text-gray-600 text-[10px] uppercase tracking-widest font-mono">
                <Library className="w-3 h-3" />
                <span>Quick Start Patterns</span>
              </div>

              <div 
                className="mt-4 flex flex-wrap justify-center gap-3 max-w-5xl mx-auto px-4 pt-[11px] pb-[11px]"
                style={{ backgroundColor: '#230000' }}
              >
                {TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    onClick={() => setIdea(template.prompt)}
                    className={cn(
                      "group relative flex flex-col items-center p-3 sm:p-4 rounded-xl sm:rounded-2xl transition-all text-center flex-1 min-w-[120px] max-w-[160px]",
                      theme === 'dark' ? "bg-[#0a0a0a] border-white/5 hover:border-indigo-500/50 hover:bg-white/5" :
                      theme === 'light' ? "bg-white border-gray-200 hover:border-indigo-600 shadow-sm" :
                      "bg-black border-[#0f0]/20 hover:border-[#0f0]"
                    )}
                  >
                    <div className={cn(
                      "w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center mb-2 sm:mb-3 transition-transform group-hover:scale-110",
                      template.color === 'indigo' ? 'bg-indigo-500/10 text-indigo-400' :
                      template.color === 'purple' ? 'bg-purple-500/10 text-purple-400' :
                      template.color === 'blue' ? 'bg-blue-500/10 text-blue-400' :
                      template.color === 'pink' ? 'bg-pink-500/10 text-pink-400' :
                      'bg-green-500/10 text-green-400'
                    )}>
                      <template.icon className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 group-hover:text-white transition-colors">{template.title}</span>
                    <div className="absolute inset-0 rounded-xl sm:rounded-2xl ring-1 ring-inset ring-white/5 group-hover:ring-indigo-500/20 pointer-events-none" />
                  </button>
                ))}

                {userTemplates.map((template, utIdx) => (
                  <button
                    key={`user-tmpl-${template.id || utIdx}-${utIdx}`}
                    onClick={() => setIdea(template.prompt)}
                    className="group relative flex flex-col items-center p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-[#0a0a0a] border border-amber-500/10 hover:border-amber-500/50 hover:bg-amber-500/5 transition-all text-center flex-1 min-w-[120px] max-w-[160px]"
                  >
                    <button 
                      onClick={(e) => deleteTemplate(template.id, e)}
                      className="absolute -top-1 -right-1 p-1 bg-black border border-white/10 rounded-full opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition-all z-10"
                    >
                      <Plus className="w-3 h-3 rotate-45" />
                    </button>
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-2 sm:mb-3 transition-transform group-hover:scale-110">
                      <Star className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 group-hover:text-amber-400 transition-colors line-clamp-1">{template.title}</span>
                  </button>
                ))}
              </div>

              {reusableComponents.length > 0 && (
                <>
                  <div className="mt-12 flex flex-col items-center gap-4">
                    <div className="flex items-center justify-center gap-2 text-gray-600 text-[10px] uppercase tracking-widest font-mono pb-[5px] pt-[3px]">
                      <Star className="w-3 h-3 text-green-500" />
                      <span>Your Component Library</span>
                      {reusableSearchTerm && (
                        <span className="text-green-500/50 ml-1">
                          ({reusableComponents.filter(c => 
                            c.name.toLowerCase().includes(reusableSearchTerm.toLowerCase()) || 
                            (c.documentation || '').toLowerCase().includes(reusableSearchTerm.toLowerCase())
                          ).length} results)
                        </span>
                      )}
                    </div>
                    
                    <div className="relative w-full max-w-md">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                      <input 
                        type="text"
                        placeholder="Search your components..."
                        value={reusableSearchTerm}
                        onChange={(e) => setReusableSearchTerm(e.target.value)}
                        className={cn(
                          "w-full pl-10 pr-10 py-2 rounded-xl text-sm transition-all focus:ring-2 outline-none",
                          theme === 'dark' ? "bg-white/5 border-white/10 text-white focus:ring-green-500/50" :
                          theme === 'light' ? "bg-white border-gray-200 text-gray-900 focus:ring-green-500/50 shadow-sm" :
                          "bg-black border-green-500/30 text-green-500 focus:ring-green-500"
                        )}
                      />
                      {reusableSearchTerm && (
                        <button 
                          onClick={() => setReusableSearchTerm('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors"
                        >
                          <Plus className="w-4 h-4 rotate-45" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap justify-center gap-3 max-w-5xl mx-auto px-4">
                    {(() => {
                      const filtered = reusableComponents.filter(comp => {
                        const searchTerm = reusableSearchTerm.toLowerCase();
                        const nameMatch = comp.name.toLowerCase().includes(searchTerm);
                        const docMatch = (comp.documentation || '').toLowerCase().includes(searchTerm);
                        return nameMatch || docMatch;
                      });

                      if (filtered.length === 0) {
                        return (
                          <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="w-full py-12 text-center"
                          >
                            <div className="flex flex-col items-center gap-3 text-gray-500">
                              <Search className="w-8 h-8 opacity-20" />
                              <p className="text-sm italic">No components match "{reusableSearchTerm}"</p>
                              <button 
                                onClick={() => setReusableSearchTerm('')}
                                className="mt-2 px-4 py-1.5 text-xs font-medium bg-white/5 hover:bg-white/10 border border-white/10 rounded-full transition-all"
                              >
                                Clear Search
                              </button>
                            </div>
                          </motion.div>
                        );
                      }

                      return filtered.map((comp, i) => (
                        <motion.div 
                          key={`reusable-comp-${comp.id}-${i}`} 
                          layout
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="relative group/reusable"
                        >
                          <button
                            draggable={canEdit}
                            onDragStart={(e) => {
                              if (!canEdit) return;
                              e.dataTransfer.setData('application/reactflow', JSON.stringify(comp));
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onClick={() => {
                              if (canEdit) insertComponent(comp);
                            }}
                            className={cn(
                              "flex flex-col items-center p-3 sm:p-4 rounded-xl sm:rounded-2xl transition-all text-center flex-1 min-w-[120px] max-w-[160px]",
                              !canEdit && "opacity-60 cursor-not-allowed",
                              theme === 'dark' ? "bg-green-500/5 border-green-500/10 hover:border-green-500/50 hover:bg-green-500/10" :
                              theme === 'light' ? "bg-green-50 border-green-200 hover:border-green-500 shadow-sm" :
                              "bg-black border-green-500/30 hover:border-green-500"
                            )}
                          >
                            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-green-500/10 text-green-500 flex items-center justify-center mb-2 sm:mb-3 transition-transform group-hover:scale-110">
                              <Cpu className="w-4 h-4 sm:w-5 sm:h-5" />
                            </div>
                            <span className={cn(
                              "text-[10px] sm:text-[11px] font-bold transition-colors line-clamp-1",
                              theme === 'dark' ? "text-gray-400 group-hover:text-green-400" :
                              theme === 'light' ? "text-green-700 group-hover:text-green-800" :
                              "text-green-500"
                            )}>{comp.name}</span>
                          </button>
                          {isAdmin && (
                            <button 
                              onClick={(e) => deleteReusableComponent(comp.id, e)}
                              className="absolute -top-1 -right-1 p-1 bg-black border border-white/10 rounded-full opacity-0 group-hover/reusable:opacity-100 text-gray-500 hover:text-red-400 transition-all z-10"
                            >
                              <Plus className="w-3 h-3 rotate-45" />
                            </button>
                          )}
                        </motion.div>
                      ));
                    })()}
                  </div>
                </>
              )}
              
              {(error || retryStatus) && <ErrorDisplay errorMsg={error || retryStatus?.message || ""} />}

              {/* Featured Templates Carousel */}
              {!blueprint && (
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.6 }}
                  className="mt-24 w-full"
                >
                  <div className="flex items-center justify-between mb-8" style={{ paddingLeft: '107px', paddingTop: '1px', marginLeft: '0px', height: '50px', backgroundColor: '#151700' }}>
                    <div>
                      <h3 className={cn(
                        "text-xl font-bold font-sans tracking-tight",
                        theme === 'dark' ? "text-white" : "text-gray-900"
                      )} style={{ color: '#ffbb00' }}>Featured Templates</h3>
                      <p className="text-sm text-gray-500" style={{ color: '#9797bb' }}>Kickstart your next big idea with a pre-configured architecture</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {FEATURED_TEMPLATES.map((tmpl, i) => (
                      <motion.div
                        key={`featured-tmpl-${i}`}
                        whileHover={{ y: -5 }}
                        onClick={() => handleTemplateClick(tmpl.prompt)}
                        className={cn(
                          "group p-6 rounded-3xl border transition-all cursor-pointer relative overflow-hidden",
                          theme === 'dark' ? "bg-white/5 border-white/10 hover:border-indigo-500/50 hover:bg-indigo-500/5" :
                          theme === 'light' ? "bg-white border-gray-200 hover:border-indigo-500 shadow-sm hover:shadow-md" :
                          "bg-black border-[#0f0]/30 hover:border-[#0f0]"
                        )}
                      >
                        <div className={cn(
                          "w-10 h-10 rounded-2xl flex items-center justify-center mb-4 transition-transform group-hover:scale-110",
                          theme === 'dark' ? "bg-indigo-500/20 text-indigo-400" :
                          theme === 'light' ? "bg-indigo-50 text-indigo-600" :
                          "bg-[#0f0]/10 text-[#0f0]"
                        )}>
                          {tmpl.icon}
                        </div>
                        <h4 className={cn(
                          "font-bold mb-2",
                          theme === 'dark' ? "text-white" : "text-gray-900"
                        )}>{tmpl.title}</h4>
                        <p className="text-xs text-gray-500 leading-relaxed mb-4">{tmpl.desc}</p>
                        
                        <div className="mt-auto flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-500">Load Blueprint</span>
                          <ArrowRight className="w-3 h-3 text-indigo-500" />
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              )}
            </section>

            <AnimatePresence>
              {editingComponentIdx !== null && tempComponent && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
                >
                  <motion.div
                    initial={{ scale: 0.95, y: 20 }}
                    animate={{ scale: 1, y: 0 }}
                    className={cn(
                      "w-full max-w-lg rounded-3xl p-8 border shadow-2xl relative",
                      theme === 'dark' ? "bg-[#0a0a0a] border-white/10" :
                      theme === 'light' ? "bg-white border-gray-200" :
                      "bg-black border-[#0f0]/30"
                    )}
                  >
                    <button 
                      onClick={() => { setEditingComponentIdx(null); setTempComponent(null); }}
                      className="absolute top-6 right-6 p-2 hover:bg-white/10 rounded-full transition-colors"
                    >
                      <X className="w-5 h-5 text-gray-500" />
                    </button>
                    
                    <h3 className={cn(
                      "text-xl font-bold mb-6 flex items-center gap-2",
                      theme === 'dark' ? "text-white" : "text-gray-900"
                    )}>
                      <Layout className="w-5 h-5 text-indigo-500" />
                      {editingComponentIdx === -1 ? 'Add New Component' : 'Configure Component'}
                    </h3>

                    <div className="space-y-4">
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 block mb-2">Component Name</label>
                        <input 
                          type="text"
                          placeholder="e.g. NavigationBar"
                          value={tempComponent.name}
                          onChange={(e) => setTempComponent({...tempComponent, name: e.target.value})}
                          disabled={!canEdit}
                          className={cn(
                            "w-full px-4 py-2 rounded-xl text-sm focus:ring-2 outline-none border transition-all",
                            !canEdit && "opacity-60 cursor-not-allowed",
                            theme === 'dark' ? "bg-white/5 border-white/10 text-white focus:ring-indigo-500/50" :
                            theme === 'light' ? "bg-gray-50 border-gray-200 text-gray-900 focus:ring-indigo-500/50" :
                            "bg-black border-[#0f0]/30 text-[#0f0] focus:ring-[#0f0]"
                          )}
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 block mb-2">Development Role</label>
                        <textarea 
                          placeholder="What does this component do?"
                          value={tempComponent.role}
                          onChange={(e) => setTempComponent({...tempComponent, role: e.target.value})}
                          disabled={!canEdit}
                          rows={2}
                          className={cn(
                            "w-full px-4 py-2 rounded-xl text-sm focus:ring-2 outline-none border transition-all resize-none",
                            !canEdit && "opacity-60 cursor-not-allowed",
                            theme === 'dark' ? "bg-white/5 border-white/10 text-white focus:ring-indigo-500/50" :
                            theme === 'light' ? "bg-gray-50 border-gray-200 text-gray-900 focus:ring-indigo-500/50" :
                            "bg-black border-[#0f0]/30 text-[#0f0] focus:ring-[#0f0]"
                          )}
                        />
                      </div>

                      <div>
                        <label className="text-[10px) font-bold uppercase tracking-widest text-gray-500 block mb-2">Technical Documentation</label>
                        <textarea 
                          placeholder="Detailed specifications, props, and logic requirements..."
                          value={tempComponent.documentation || ''}
                          onChange={(e) => setTempComponent({...tempComponent, documentation: e.target.value})}
                          disabled={!canEdit}
                          rows={3}
                          className={cn(
                            "w-full px-4 py-2 rounded-xl text-sm focus:ring-2 outline-none border transition-all resize-none",
                            !canEdit && "opacity-60 cursor-not-allowed",
                            theme === 'dark' ? "bg-white/5 border-white/10 text-white focus:ring-indigo-500/50" :
                            theme === 'light' ? "bg-gray-50 border-gray-200 text-gray-900 focus:ring-indigo-500/50" :
                            "bg-black border-[#0f0]/30 text-[#0f0] focus:ring-[#0f0]"
                          )}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 block mb-2">Priority</label>
                          <select 
                            value={tempComponent.priority}
                            onChange={(e) => setTempComponent({...tempComponent, priority: e.target.value as any})}
                            disabled={!canEdit}
                            className={cn(
                              "w-full px-4 py-2 rounded-xl text-sm focus:ring-2 outline-none border transition-all",
                              !canEdit && "opacity-60 cursor-not-allowed",
                              theme === 'dark' ? "bg-white/5 border-white/10 text-white focus:ring-indigo-500/50" :
                              theme === 'light' ? "bg-gray-50 border-gray-200 text-gray-900 focus:ring-indigo-500/50" :
                              "bg-black border-[#0f0]/30 text-[#0f0] focus:ring-[#0f0]"
                            )}
                          >
                            <option value="high">High</option>
                            <option value="med">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 block mb-2">Est. Hours</label>
                          <input 
                            type="number"
                            value={tempComponent.hours}
                            onChange={(e) => setTempComponent({...tempComponent, hours: parseInt(e.target.value) || 0})}
                            disabled={!canEdit}
                            className={cn(
                              "w-full px-4 py-2 rounded-xl text-sm focus:ring-2 outline-none border transition-all",
                              !canEdit && "opacity-60 cursor-not-allowed",
                              theme === 'dark' ? "bg-white/5 border-white/10 text-white focus:ring-indigo-500/50" :
                              theme === 'light' ? "bg-gray-50 border-gray-200 text-gray-900 focus:ring-indigo-500/50" :
                              "bg-black border-[#0f0]/30 text-[#0f0] focus:ring-[#0f0]"
                            )}
                          />
                        </div>
                      </div>

                      <div className="border-t border-white/5 pt-4">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 block mb-2">Dependencies</label>
                        <p className="text-[9px] text-gray-500 mb-2">Select components that must be completed before this one:</p>
                        <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 border rounded-xl border-white/5 bg-white/5">
                          {blueprint?.data?.components.filter(c => c.name !== tempComponent.name).map((c, cIdx) => (
                            <button
                              key={`dep-sel-${c.name}-${cIdx}`}
                              onClick={() => {
                                const deps = tempComponent.dependencies || [];
                                if (deps.includes(c.name)) {
                                  setTempComponent({ ...tempComponent, dependencies: deps.filter(d => d !== c.name) });
                                } else {
                                  setTempComponent({ ...tempComponent, dependencies: [...deps, c.name] });
                                }
                              }}
                              className={cn(
                                "px-2 py-1 rounded-lg text-[10px] font-bold transition-all border",
                                (tempComponent.dependencies || []).includes(c.name)
                                  ? "bg-indigo-500/20 border-indigo-500 text-indigo-400"
                                  : "bg-white/5 border-white/10 text-gray-500 hover:text-white"
                              )}
                            >
                              {c.name}
                            </button>
                          ))}
                          {blueprint?.data?.components.filter(c => c.name !== tempComponent.name).length === 0 && (
                            <span className="text-[10px] text-gray-600 italic">No other components available yet.</span>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-white/5 pt-4">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 block mb-3">Custom Visuals (CSS)</label>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-4">
                            <div>
                               <label className="text-[9px] text-gray-600 block mb-1">Background Color</label>
                               <div className="flex gap-2">
                                 <input 
                                   type="color" 
                                   value={tempComponent.style?.backgroundColor || '#1e293b'} 
                                   onChange={(e) => setTempComponent({
                                     ...tempComponent, 
                                     style: { ...tempComponent.style, backgroundColor: e.target.value }
                                   })}
                                   className="w-8 h-8 rounded cursor-pointer bg-transparent border-0"
                                 />
                                 <input 
                                   type="text" 
                                   value={tempComponent.style?.backgroundColor || '#1e293b'} 
                                   onChange={(e) => setTempComponent({
                                     ...tempComponent, 
                                     style: { ...tempComponent.style, backgroundColor: e.target.value }
                                   })}
                                   className="flex-1 text-[10px] font-mono bg-white/5 border border-white/10 rounded px-2 text-gray-400"
                                 />
                               </div>
                            </div>
                            <div>
                               <label className="text-[9px] text-gray-600 block mb-1">Border Color</label>
                               <div className="flex gap-2">
                                 <input 
                                   type="color" 
                                   value={tempComponent.style?.borderColor || '#334155'} 
                                   onChange={(e) => setTempComponent({
                                     ...tempComponent, 
                                     style: { ...tempComponent.style, borderColor: e.target.value }
                                   })}
                                   className="w-8 h-8 rounded cursor-pointer bg-transparent border-0"
                                 />
                                 <input 
                                   type="text" 
                                   value={tempComponent.style?.borderColor || '#334155'} 
                                   onChange={(e) => setTempComponent({
                                     ...tempComponent, 
                                     style: { ...tempComponent.style, borderColor: e.target.value }
                                   })}
                                   className="flex-1 text-[10px] font-mono bg-white/5 border border-white/10 rounded px-2 text-gray-400"
                                 />
                               </div>
                            </div>
                          </div>
                          <div className="space-y-4">
                            <div>
                               <label className="text-[9px] text-gray-600 block mb-1">Text Color</label>
                               <div className="flex gap-2">
                                 <input 
                                   type="color" 
                                   value={tempComponent.style?.textColor || '#f8fafc'} 
                                   onChange={(e) => setTempComponent({
                                     ...tempComponent, 
                                     style: { ...tempComponent.style, textColor: e.target.value }
                                   })}
                                   className="w-8 h-8 rounded cursor-pointer bg-transparent border-0"
                                 />
                                 <input 
                                   type="text" 
                                   value={tempComponent.style?.textColor || '#f8fafc'} 
                                   onChange={(e) => setTempComponent({
                                     ...tempComponent, 
                                     style: { ...tempComponent.style, textColor: e.target.value }
                                   })}
                                   className="flex-1 text-[10px] font-mono bg-white/5 border border-white/10 rounded px-2 text-gray-400"
                                 />
                               </div>
                            </div>
                            <div>
                               <label className="text-[9px] text-gray-600 block mb-1">Glow Effect (Priority)</label>
                               <div className="flex gap-2">
                                 <input 
                                   type="color" 
                                   value={tempComponent.style?.glowColor || '#6366f1'} 
                                   onChange={(e) => setTempComponent({
                                     ...tempComponent, 
                                     style: { ...tempComponent.style, glowColor: e.target.value }
                                   })}
                                   className="w-8 h-8 rounded cursor-pointer bg-transparent border-0"
                                 />
                                 <input 
                                   type="text" 
                                   value={tempComponent.style?.glowColor || '#6366f1'} 
                                   onChange={(e) => setTempComponent({
                                     ...tempComponent, 
                                     style: { ...tempComponent.style, glowColor: e.target.value }
                                   })}
                                   className="flex-1 text-[10px] font-mono bg-white/5 border border-white/10 rounded px-2 text-gray-400"
                                 />
                               </div>
                            </div>
                          </div>
                        </div>

                        <div className="pt-4 grid grid-cols-2 gap-6">
                          <div>
                            <div className="flex justify-between items-center mb-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Padding</label>
                              <span className="text-[10px] font-mono text-indigo-400">{tempComponent.style?.padding || '12px'}</span>
                            </div>
                            <input 
                              type="range" 
                              min="4" 
                              max="40" 
                              value={parseInt(tempComponent.style?.padding || '12')} 
                              onChange={(e) => setTempComponent({
                                ...tempComponent, 
                                style: { ...tempComponent.style, padding: `${e.target.value}px` }
                              })}
                              className="w-full h-1.5 bg-indigo-500/20 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between items-center mb-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Corners</label>
                              <span className="text-[10px] font-mono text-indigo-400">{tempComponent.style?.borderRadius || '12px'}</span>
                            </div>
                            <input 
                              type="range" 
                              min="0" 
                              max="32" 
                              value={parseInt(tempComponent.style?.borderRadius || '12')} 
                              onChange={(e) => setTempComponent({
                                ...tempComponent, 
                                style: { ...tempComponent.style, borderRadius: `${e.target.value}px` }
                              })}
                              className="w-full h-1.5 bg-indigo-500/20 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                            />
                          </div>
                        </div>

                        <div className="pt-4 grid grid-cols-2 gap-6 border-t border-white/5 mt-4">
                          <div className="col-span-2">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 block mb-2">Font Family</label>
                            <div className="grid grid-cols-2 gap-2">
                              {['Inter', 'JetBrains Mono', 'Roboto', 'serif'].map(font => (
                                <button
                                  key={font}
                                  onClick={() => setTempComponent({
                                    ...tempComponent,
                                    style: { ...tempComponent.style, fontFamily: font }
                                  })}
                                  className={cn(
                                    "px-3 py-2 rounded-lg text-[10px] font-semibold transition-all border",
                                    (tempComponent.style?.fontFamily || 'Inter') === font
                                      ? "bg-indigo-500/20 border-indigo-500 text-indigo-400"
                                      : "bg-white/5 border-white/10 text-gray-400 hover:bg-white/10"
                                  )}
                                  style={{ fontFamily: font }}
                                >
                                  {font}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between items-center mb-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Text Size</label>
                              <span className="text-[10px] font-mono text-indigo-400">{tempComponent.style?.fontSize || '11px'}</span>
                            </div>
                            <input 
                              type="range" 
                              min="8" 
                              max="24" 
                              value={parseInt(tempComponent.style?.fontSize || '11')} 
                              onChange={(e) => setTempComponent({
                                ...tempComponent, 
                                style: { ...tempComponent.style, fontSize: `${e.target.value}px` }
                              })}
                              className="w-full h-1.5 bg-indigo-500/20 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between items-center mb-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Spacing (Gap)</label>
                              <span className="text-[10px] font-mono text-indigo-400">{tempComponent.style?.gap || '4px'}</span>
                            </div>
                            <input 
                              type="range" 
                              min="0" 
                              max="20" 
                              value={parseInt(tempComponent.style?.gap || '4')} 
                              onChange={(e) => setTempComponent({
                                ...tempComponent, 
                                style: { ...tempComponent.style, gap: `${e.target.value}px` }
                              })}
                              className="w-full h-1.5 bg-indigo-500/20 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="pt-4">
                        {canEdit ? (
                          <button 
                            onClick={saveComponentChanges}
                            className={cn(
                              "w-full py-3 rounded-xl text-sm font-bold shadow-lg transition-all active:scale-95",
                              theme === 'dark' ? "bg-indigo-600 hover:bg-indigo-500 text-white" :
                              theme === 'light' ? "bg-indigo-600 hover:bg-indigo-700 text-white" :
                              "bg-[#0f0] text-black"
                            )}
                          >
                            {editingComponentIdx === -1 ? 'Add Component' : 'Save Changes'}
                          </button>
                        ) : (
                          <div className="text-center">
                            <p className="text-xs text-gray-500 italic p-3 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center gap-2">
                              <Lucide.Lock className="w-3 h-3" />
                              Viewing mode - No permissions to modify
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <ErrorBoundary 
              theme={theme} 
              fallback={
                <div className={cn(
                  "col-span-full p-12 text-center rounded-3xl border animate-in fade-in slide-in-from-bottom-4 duration-500",
                  theme === 'dark' ? "bg-red-500/5 border-red-500/20 text-red-400" :
                  theme === 'light' ? "bg-red-50 border-red-100 text-red-600" :
                  "bg-black border-red-500 text-red-500"
                )}>
                  <div className="flex flex-col items-center gap-4">
                    <ShieldAlert className="w-10 h-10 opacity-50" />
                    <div>
                      <h3 className="text-lg font-bold">Blueprint Display Error</h3>
                      <p className="text-sm opacity-70">There was a problem rendering this architecture view.</p>
                    </div>
                  </div>
                </div>
              }
            >
              <AnimatePresence mode="wait">
                {isGenerating && (
                  <motion.div
                    key="loading-skeleton"
                    initial={{ opacity: 0, y: 40 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -40 }}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-8"
                  >
                    {/* Left Column: Skeleton Report */}
                    <div className="lg:col-span-7 space-y-8">
                      <div className={cn(
                        "border rounded-2xl p-8 min-h-[600px] transition-all relative overflow-hidden",
                        theme === 'dark' ? "bg-[#0a0a0a] border-white/10" :
                        theme === 'light' ? "bg-white border-gray-200" :
                        "bg-black border-[#0f0]/30"
                      )}>
                        <div className="flex items-center gap-4 mb-12">
                          <div className="w-12 h-12 rounded-xl bg-indigo-500/20 animate-pulse" />
                          <div className="space-y-2">
                            <div className="w-48 h-6 rounded bg-indigo-500/10 animate-pulse" />
                            <div className="w-32 h-4 rounded bg-indigo-500/5 animate-pulse" />
                          </div>
                        </div>

                        <div className="space-y-6">
                          {[1, 2, 3, 4, 5].map(i => (
                            <div key={i} className="space-y-3" style={{ opacity: 1 - (i * 0.15) }}>
                              <div className="w-1/4 h-4 rounded bg-white/5 animate-pulse" />
                              <div className="w-full h-2 rounded bg-white/5 animate-pulse" />
                              <div className="w-5/6 h-2 rounded bg-white/5 animate-pulse" />
                              <div className="w-4/6 h-2 rounded bg-white/5 animate-pulse" />
                            </div>
                          ))}
                        </div>

                        {/* Floating Status Indicator */}
                        <div className="absolute inset-0 flex items-center justify-center bg-black/20 backdrop-blur-[2px]">
                          <div className={cn(
                            "px-8 py-4 rounded-2xl border shadow-2xl flex flex-col items-center gap-4 min-w-[280px]",
                            theme === 'dark' ? "bg-[#111] border-white/10" : "bg-white border-gray-200"
                          )}>
                            <div className="relative">
                              <div className="w-16 h-16 rounded-full border-2 border-indigo-500/20" />
                              <div className="absolute inset-0 w-16 h-16 rounded-full border-t-2 border-indigo-500 animate-spin" />
                              <div className="absolute inset-0 flex items-center justify-center">
                                <Cpu className="w-6 h-6 text-indigo-500 animate-pulse" />
                              </div>
                            </div>
                            
                            <div className="text-center">
                              <p className={cn(
                                "text-sm font-bold uppercase tracking-widest flex items-center justify-center gap-2 mb-1",
                                theme === 'dark' ? "text-white" : "text-gray-900"
                              )}>
                                {LOADING_STEPS[loadingStep].icon}
                                <span>{LOADING_STEPS[loadingStep].label}...</span>
                              </p>
                              <p className="text-[10px] text-gray-500 font-mono tracking-tight">AI ARCHITECT IS GENERATING</p>
                            </div>

                            <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden mt-2">
                              <motion.div 
                                className="h-full bg-indigo-500"
                                initial={{ width: "0%" }}
                                animate={{ width: `${((loadingStep + 1) / LOADING_STEPS.length) * 100}%` }}
                                transition={{ duration: 2.5, ease: "linear" }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Skeleton Stack/Sidebar */}
                    <div className="lg:col-span-5 space-y-8">
                       <div className={cn(
                        "p-6 rounded-2xl border min-h-[300px]",
                        theme === 'dark' ? "bg-white/5 border-white/10" : "bg-white border-gray-200"
                      )}>
                        <div className="w-32 h-4 rounded bg-white/10 animate-pulse mb-6" />
                        <div className="grid grid-cols-2 gap-4">
                           {[1, 2, 4, 5, 6, 7].map(i => (
                             <div key={i} className="h-20 rounded-xl bg-white/5 animate-pulse border border-white/5" />
                           ))}
                        </div>
                      </div>

                      <div className={cn(
                        "p-6 rounded-2xl border min-h-[200px]",
                        theme === 'dark' ? "bg-white/5 border-white/10" : "bg-white border-gray-200"
                      )}>
                        <div className="w-40 h-4 rounded bg-white/10 animate-pulse mb-4" />
                        <div className="space-y-3">
                           {[1, 2, 3].map(i => (
                             <div key={i} className="h-12 rounded-xl bg-white/5 animate-pulse" />
                           ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {blueprint && !isGenerating && (
                <motion.div
                  key="blueprint-view"
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8"
                >
                  {/* Left Column: Markdown Report */}
                  <div className="lg:col-span-7 space-y-8">
                    <div className={cn(
                      "border rounded-2xl p-8 prose max-w-none shadow-2xl transition-all",
                      theme === 'dark' ? "bg-[#0a0a0a] border-white/10 prose-invert prose-indigo" :
                      theme === 'light' ? "bg-white border-gray-200 prose-slate prose-indigo" :
                      "bg-black border-[#0f0] prose-invert font-mono prose-headings:text-[#0f0] prose-p:text-[#0f0]/80 prose-strong:text-[#0f0]"
                    )}>
                      <ReactMarkdown 
                        components={{
                          h2: ({node, ...props}) => (
                            <h2 
                              className={cn(
                                "font-bold inline-block mb-6 rounded-r-lg text-[20px] leading-[28px] text-center pl-[17px] pt-[10px] -ml-[30px] mt-[5px] bg-[#918888] text-white"
                              )} 
                              {...props} 
                            />
                          ),
                          table: ({node, ...props}) => (
                            <div className={cn(
                              "overflow-x-auto my-6 border rounded-lg",
                              theme === 'dark' ? "border-white/10" : theme === 'light' ? "border-gray-200" : "border-[#0f0]/30"
                            )}>
                              <table className="w-full text-sm" {...props} />
                            </div>
                          ),
                          th: ({node, ...props}) => (
                            <th 
                              className={cn(
                                "p-3 text-left font-mono text-xs uppercase",
                                theme === 'dark' ? "bg-white/5" : theme === 'light' ? "bg-gray-50" : "bg-[#0f0]/10"
                              )} 
                              {...props} 
                            />
                          ),
                          td: ({node, ...props}) => (
                            <td 
                              className={cn(
                                "p-3 border-t",
                                theme === 'dark' ? "border-white/5" : theme === 'light' ? "border-gray-100" : "border-[#0f0]/10"
                              )} 
                              {...props} 
                            />
                          )
                        }}
                      >
                        {blueprint.markdown}
                      </ReactMarkdown>
                    </div>
                  </div>

                  {/* Right Column: Interactive Visualizers */}
                  <div className="lg:col-span-5 space-y-8 sticky top-24 h-fit">
                    {/* Stats Cards */}
                    {blueprint.data && (
                      <div className="grid grid-cols-2 gap-4">
                        {[
                          { label: 'Confidence', value: `${(blueprint.data.confidence * 100).toFixed(0)}%`, icon: Target },
                          { label: 'Complexity', value: `${blueprint.data.complexity_score}/10`, icon: BarChart3 },
                          { label: 'Total Time', value: `${blueprint.data.total_hours} hrs`, icon: History },
                          { label: 'Modules', value: `${blueprint.data.components.length} Components`, icon: Layers },
                        ].map((stat) => (
                          <div 
                            key={stat.label}
                            className={cn(
                              "border rounded-xl p-4 transition-all",
                              theme === 'dark' ? "bg-[#0a0a0a] border-white/10" :
                              theme === 'light' ? "bg-white border-gray-200 shadow-sm" :
                              "bg-black border-[#0f0]/30"
                            )}
                          >
                            <div className="flex items-center gap-2 text-gray-500 text-xs font-mono uppercase mb-1">
                              <stat.icon className="w-3 h-3" /> {stat.label}
                            </div>
                            <div className={cn(
                              "text-2xl font-bold",
                              theme === 'dark' ? "text-white" : theme === 'light' ? "text-gray-900" : "text-[#0f0]"
                            )}>{stat.value}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Main Visualizer Container */}
                    <div className={cn(
                      "border rounded-2xl overflow-hidden shadow-2xl transition-all",
                      theme === 'dark' ? "bg-[#0a0a0a] border-white/10" :
                      theme === 'light' ? "bg-white border-gray-200" :
                      "bg-black border-[#0f0]/30 shadow-[#0f0]/10"
                    )}>
                      <div className={cn(
                        "flex items-center p-2 gap-1 border-b transition-all",
                        theme === 'dark' ? "bg-white/5 border-white/10" :
                        theme === 'light' ? "bg-gray-50 border-gray-200" :
                        "bg-[#0f0]/5 border-[#0f0]/20"
                      )}>
                        {[
                          { id: 'flow', label: 'Flow Graph', icon: Workflow },
                          { id: 'mermaid', label: 'Architecture', icon: Layout },
                          { id: 'docs', label: 'Documentation', icon: BookOpen },
                          { id: 'steps', label: 'Execution Plan', icon: ClipboardList },
                          ...(blueprint.data?.physical_project_details ? [{ id: 'physical', label: 'Physical Planning', icon: Briefcase }] : []),
                          { id: 'json', label: 'Raw JSON', icon: Code2 },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={cn(
                              "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all",
                              activeTab === tab.id 
                                ? (theme === 'dark' ? "bg-white text-black" : 
                                   theme === 'light' ? "bg-indigo-600 text-white" :
                                   "bg-[#0f0] text-black") 
                                : (theme === 'high-contrast' ? "text-[#0f0]/50 hover:text-[#0f0]" : "text-gray-500 hover:text-gray-200 hover:bg-white/5")
                            )}
                          >
                            <tab.icon className="w-3.5 h-3.5" />
                            {tab.label}
                          </button>
                        ))}

                        <div className="flex-1" />
                        <div className={cn(
                          "flex items-center gap-1 px-2 border-l transition-all",
                          theme === 'dark' ? "border-white/10" : theme === 'light' ? "border-gray-200" : "border-[#0f0]/20"
                        )}>
                          <button 
                            onClick={undo}
                            disabled={history.past.length === 0}
                            className={cn(
                              "p-2 rounded-lg transition-all",
                              history.past.length === 0 ? "opacity-30 cursor-not-allowed" : 
                              (theme === 'dark' ? "text-gray-400 hover:text-white hover:bg-white/5" :
                               theme === 'light' ? "text-gray-500 hover:text-indigo-600 hover:bg-indigo-50" :
                               "text-[#0f0]/50 hover:text-[#0f0] hover:bg-[#0f0]/5")
                            )}
                            title="Undo (Ctrl+Z)"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            onClick={redo}
                            disabled={history.future.length === 0}
                            className={cn(
                              "p-2 rounded-lg transition-all",
                              history.future.length === 0 ? "opacity-30 cursor-not-allowed" : 
                              (theme === 'dark' ? "text-gray-400 hover:text-white hover:bg-white/5" :
                               theme === 'light' ? "text-gray-500 hover:text-indigo-600 hover:bg-indigo-50" :
                               "text-[#0f0]/50 hover:text-[#0f0] hover:bg-[#0f0]/5")
                            )}
                            title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
                          >
                            <Redo2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                      </div>

                      <div className="p-1">
                        <AnimatePresence mode="wait">
                          {activeTab === 'flow' && blueprint.data && (
                            <motion.div
                              key="flow-tab"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="flex flex-col h-full overflow-hidden"
                            >
                              {/* Architecture Progress Header */}
                              <div className={cn(
                                "flex items-center justify-between px-6 py-2 border-b h-12 flex-shrink-0",
                                theme === 'dark' ? "bg-white/5 border-white/5" :
                                theme === 'light' ? "bg-white border-gray-100 shadow-sm" :
                                "bg-black border-[#0f0]/20"
                              )}>
                                <div className="flex items-center gap-4">
                                  <div className="flex items-center gap-2">
                                    <Zap className="w-4 h-4 text-amber-500" />
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">System Readiness</span>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <div className="w-32 sm:w-48 h-1.5 rounded-full bg-gray-200 dark:bg-white/10 overflow-hidden">
                                      <motion.div 
                                        initial={{ width: 0 }}
                                        animate={{ width: `${generationProgress.percentage}%` }}
                                        className="h-full bg-indigo-500"
                                      />
                                    </div>
                                    <span className="text-[10px] font-mono font-bold text-indigo-500">
                                      {generationProgress.percentage}%
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-4">
                                  <div className="hidden md:flex items-center gap-4 text-[10px] text-gray-500 font-medium">
                                    <div className="flex items-center gap-1.5">
                                      <div className="w-2 h-2 rounded-full bg-indigo-500" />
                                      <span>{generationProgress.generated} Complete</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <div className="w-2 h-2 rounded-full bg-gray-300 dark:bg-white/20" />
                                      <span>{generationProgress.total - generationProgress.generated} Pending</span>
                                    </div>
                                  </div>
                                  
                                  {generationProgress.percentage < 100 && (
                                    <button 
                                      onClick={handleBatchGenerate}
                                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 text-white text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-600 transition-all shadow-sm active:scale-95"
                                    >
                                      <Play className="w-3 h-3" />
                                      Batch Generate
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-1 sm:flex-row relative overflow-hidden">
                              {/* Drag-and-Drop Sidebar Palette */}
                              {canEdit && (
                                <div className={cn(
                                  "w-full sm:w-64 border-b sm:border-b-0 sm:border-r p-4 flex flex-col h-full max-h-[300px] sm:max-h-none overflow-hidden z-10",
                                  theme === 'dark' ? "bg-white/5 border-white/10" :
                                  theme === 'light' ? "bg-gray-50 border-gray-200" :
                                  "bg-black border-[#0f0]/30"
                                )}>
                                  <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2">
                                      <Library className="w-3.5 h-3.5 text-indigo-500" />
                                      <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Palette</span>
                                    </div>
                                    <div className="text-[8px] px-1.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 font-bold border border-indigo-500/20">
                                      {reusableComponents.length}
                                    </div>
                                  </div>

                                  <div className="relative mb-3">
                                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-500" />
                                    <input 
                                      type="text"
                                      placeholder="Search components..."
                                      value={librarySearch}
                                      onChange={(e) => setLibrarySearch(e.target.value)}
                                      className={cn(
                                        "w-full pl-7 pr-2 py-1.5 rounded-lg text-[10px] border focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all",
                                        theme === 'dark' ? "bg-black/40 border-white/10 text-white placeholder-gray-600" :
                                        theme === 'light' ? "bg-white border-gray-200 text-gray-900 placeholder-gray-400" :
                                        "bg-black border-[#0f0]/30 text-[#0f0] placeholder-[#0f0]/30"
                                      )}
                                    />
                                  </div>

                                  <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                                    {filteredLibrary.map((comp, compIdx) => (
                                      <div
                                        key={`palette-${comp.id}-${compIdx}`}
                                        draggable
                                        onDragStart={(e) => {
                                          e.dataTransfer.setData('application/reactflow', JSON.stringify(comp));
                                          e.dataTransfer.effectAllowed = 'move';
                                        }}
                                        className={cn(
                                          "p-2 rounded-lg border text-left transition-all cursor-grab active:cursor-grabbing hover:scale-[1.02] group",
                                          theme === 'dark' ? "bg-white/5 border-white/5 hover:border-indigo-500/50" :
                                          theme === 'light' ? "bg-white border-gray-200 hover:border-indigo-500 shadow-sm" :
                                          "bg-black border-[#0f0]/20 hover:border-[#0f0]"
                                        )}
                                      >
                                        <div className="flex items-center gap-2 mb-1">
                                          <Cpu className="w-3 h-3 text-indigo-500 group-hover:animate-pulse" />
                                          <span className={cn(
                                            "text-[10px] font-bold truncate",
                                            theme === 'dark' ? "text-white" : "text-gray-900"
                                          )}>{comp.name}</span>
                                        </div>
                                        <div className="text-[8px] text-gray-500 line-clamp-1">{comp.role}</div>
                                      </div>
                                    ))}
                                    {filteredLibrary.length === 0 && (
                                      <div className="text-[9px] text-gray-500 italic text-center py-8">
                                        {librarySearch ? "No matches found." : "No reusable components yet."}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div className="flex-1 min-h-[500px]">
                                <FlowGraph 
                                nodes={(blueprint.data.react_flow_nodes.nodes as any).map((node: any) => {
                                  const comp = blueprint.data?.components.find(c => c.name === node.data.label);
                                  if (comp) {
                                    const roleLower = comp.role.toLowerCase();
                                    const defaultGlow = comp.priority === 'high' ? '#ef4444' : 
                                                      comp.priority === 'med' ? '#f59e0b' : '#10b981';
                                    
                                    const roleColor = roleLower.includes('api') || roleLower.includes('server') ? '#3b82f6' :
                                                     roleLower.includes('db') || roleLower.includes('data') || roleLower.includes('storage') ? '#8b5cf6' :
                                                     roleLower.includes('ui') || roleLower.includes('view') || roleLower.includes('page') ? '#ec4899' :
                                                     defaultGlow;

                                    const style = comp.style || {
                                      backgroundColor: theme === 'dark' ? '#1e293b' : '#f1f5f9',
                                      borderColor: theme === 'dark' ? '#334155' : '#e2e8f0',
                                      textColor: theme === 'dark' ? '#f8fafc' : '#0f172a',
                                      glowColor: roleColor,
                                      padding: '12px',
                                      borderRadius: '12px',
                                      fontFamily: 'Inter',
                                      fontSize: '11px',
                                      gap: '4px'
                                    };

                                    const compIdx = blueprint.data?.components.findIndex(c => c.name === node.data.label);
                                    const isGenerated = compIdx !== -1 && generatedCode[compIdx];

                                    return {
                                      ...node,
                                      data: { 
                                        ...node.data, 
                                        role: comp.role,
                                        isGenerated: !!isGenerated,
                                        backgroundColor: style.backgroundColor,
                                        borderColor: style.borderColor,
                                        textColor: style.textColor,
                                        padding: typeof style.padding === 'string' ? parseInt(style.padding) : (style.padding || 16),
                                        borderRadius: typeof style.borderRadius === 'string' ? parseInt(style.borderRadius) : (style.borderRadius || 8)
                                      },
                                      style: {
                                        ...node.style,
                                        backgroundColor: style.backgroundColor,
                                        borderColor: comp.priority === 'high' ? (style.glowColor || style.borderColor) : style.borderColor,
                                        color: style.textColor,
                                        boxShadow: (comp.priority === 'high' && style.glowColor) ? `0 0 20px ${style.glowColor}40` : undefined,
                                        borderRadius: style.borderRadius || '12px',
                                        fontSize: style.fontSize || '11px',
                                        fontFamily: style.fontFamily || 'Inter',
                                        fontWeight: 'bold',
                                        padding: style.padding || '10px',
                                        borderWidth: comp.priority === 'high' ? '2px' : '1px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: style.gap || '4px'
                                      }
                                    };
                                  }
                                  return node;
                                })} 
                                edges={(() => {
                                  const baseEdges = (blueprint.data.react_flow_nodes.edges as any[]) || [];
                                  const depEdges: any[] = [];
                                  
                                  blueprint.data.components.forEach(comp => {
                                    const processDeps = (depList: string[] | undefined, isOptional: boolean) => {
                                      if (!depList) return;
                                      depList.forEach(depName => {
                                        const sourceComp = blueprint.data?.components.find(c => c.name === depName);
                                        const sourceNode = blueprint.data?.react_flow_nodes.nodes.find(n => n.data.label === depName);
                                        const targetNode = blueprint.data?.react_flow_nodes.nodes.find(n => n.data.label === comp.name);
                                        
                                        if (sourceNode && targetNode) {
                                          const edgeId = `dep-${sourceNode.id}-${targetNode.id}`;
                                          if (!baseEdges.find(e => e.id === edgeId)) {
                                            // Determine edge color based on source priority
                                            let edgeColor = theme === 'dark' ? '#6366f1' : '#4f46e5';
                                            if (sourceComp?.priority === 'high') edgeColor = '#f43f5e'; // Red-ish for high priority
                                            else if (sourceComp?.priority === 'med') edgeColor = '#f59e0b'; // Amber for med
                                            else if (sourceComp?.priority === 'low') edgeColor = '#10b981'; // Emerald for low

                                            depEdges.push({
                                              id: edgeId,
                                              source: sourceNode.id,
                                              target: targetNode.id,
                                              animated: !isOptional,
                                              style: { 
                                                stroke: edgeColor,
                                                strokeWidth: isOptional ? 1 : 2,
                                                strokeDasharray: isOptional ? '5,5' : undefined,
                                                opacity: isOptional ? 0.6 : 1
                                              },
                                              label: isOptional ? 'optional' : 'required',
                                              labelStyle: { fontSize: '7px', fill: edgeColor, fontWeight: 'bold' }
                                            });
                                          }
                                        }
                                      });
                                    };

                                    processDeps(comp.dependencies, false);
                                    processDeps(comp.optionalDependencies, true);
                                  });
                                  
                                  // Also color-code baseEdges if they correspond to components
                                  const coloredBaseEdges = baseEdges.map(edge => {
                                    const sourceNode = blueprint.data?.react_flow_nodes.nodes.find(n => n.id === edge.source);
                                    const sourceComp = sourceNode ? blueprint.data?.components.find(c => c.name === sourceNode.data.label) : null;
                                    
                                    let edgeColor = edge.style?.stroke || (theme === 'dark' ? '#94a3b8' : '#64748b');
                                    if (sourceComp?.priority === 'high') edgeColor = '#f43f5e';
                                    else if (sourceComp?.priority === 'med') edgeColor = '#f59e0b';
                                    else if (sourceComp?.priority === 'low') edgeColor = '#10b981';

                                    return {
                                      ...edge,
                                      style: {
                                        ...edge.style,
                                        stroke: edgeColor,
                                        strokeWidth: 2
                                      }
                                    };
                                  });

                                  return [...coloredBaseEdges, ...depEdges];
                                })()}
                                theme={theme}
                                onGenerateCode={(nodeId, label) => {
                                  const idx = blueprint.data?.components.findIndex(c => c.name === label);
                                  if (idx !== undefined && idx !== -1) {
                                    handleGenerateCode(idx, blueprint.data.components[idx]);
                                  }
                                }}
                                onDropComponent={(comp, pos) => insertComponent(comp, pos)}
                                onConnect={handleConnect}
                                onUpdateNodeStyle={handleUpdateNodeStyle}
                                onRefactor={(nodeId, label) => {
                                  const idx = blueprint.data?.components.findIndex(c => c.name === label);
                                  if (idx !== undefined && idx !== -1) {
                                    setActiveTab('docs');
                                    handleAnalyzeRefactors(idx, blueprint.data.components[idx]);
                                    showToast(`Analyzing refactors for ${label}...`, 'info');
                                    
                                    setTimeout(() => {
                                      const el = document.getElementById(`comp-${idx}`);
                                      if (el) {
                                        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                      }
                                    }, 100);
                                  }
                                }}
                                isAnalyzing={analyzingRefactorFor !== null}
                                onNodeClick={(_, node) => {
                                  const idx = blueprint.data.components.findIndex(c => c.name === node.data.label);
                                  if (idx !== -1) {
                                    openEditModal(idx);
                                  }
                                }}
                                onEditNode={(nodeId, label) => {
                                  const idx = blueprint.data.components.findIndex(c => c.name === label);
                                  if (idx !== -1) {
                                    openEditModal(idx);
                                  }
                                }}
                                onDeleteNode={(nodeId, label) => handleDeleteComponent(label)}
                              />
                            </div>
                          </div>

                          {/* Strategic Admin Footer */}
                              <div className={cn(
                                "flex items-center px-6 py-2 border-t h-10 flex-shrink-0 gap-8 overflow-x-auto custom-scrollbar no-scrollbar",
                                theme === 'dark' ? "bg-black/40 border-white/5" :
                                theme === 'light' ? "bg-gray-50 border-gray-100" :
                                "bg-black border-[#0f0]/10"
                              )}>
                                <div className="flex items-center gap-2 whitespace-nowrap">
                                  <Clock className="w-3.5 h-3.5 text-indigo-500" />
                                  <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Estimate:</span>
                                  <span className={cn(
                                    "text-[10px] font-mono font-bold",
                                    theme === 'dark' ? "text-white" : "text-gray-900"
                                  )}>{strategicStats.totalHours} Hours</span>
                                </div>

                                <div className="flex items-center gap-6 whitespace-nowrap border-l border-gray-200 dark:border-white/5 pl-6">
                                  <div className="flex items-center gap-2">
                                    <Activity className="w-3.5 h-3.5 text-rose-500" />
                                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-tighter">{strategicStats.highPriority} Critical</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Activity className="w-3.5 h-3.5 text-amber-500" />
                                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-tighter">{strategicStats.medPriority} Core</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Activity className="w-3.5 h-3.5 text-emerald-500" />
                                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-tighter">{strategicStats.lowPriority} Aux</span>
                                  </div>
                                </div>

                                <div className="flex-1" />

                                <div className="flex items-center gap-2 whitespace-nowrap border-l border-gray-200 dark:border-white/5 pl-6">
                                  <button 
                                    onClick={() => {
                                      const manifest = JSON.stringify(blueprint.data, null, 2);
                                      const blob = new Blob([manifest], { type: 'application/json' });
                                      const url = URL.createObjectURL(blob);
                                      const a = document.createElement('a');
                                      a.href = url;
                                      a.download = `architecture-manifest-${Date.now()}.json`;
                                      a.click();
                                      showToast("Architecture manifest exported successfully.", "success");
                                    }}
                                    className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-widest text-indigo-500 hover:text-indigo-400 transition-colors"
                                  >
                                    <Download className="w-3 h-3" />
                                    Export Manifest
                                  </button>
                                </div>
                              </div>
                            </motion.div>
                          )}
                          
                          {activeTab === 'mermaid' && blueprint.data && (
                            <motion.div
                              key="mermaid-tab"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="p-4"
                            >
                              <MermaidChart chart={blueprint.data.mermaid_code} theme={theme} />
                            </motion.div>
                          )}

                          {activeTab === 'steps' && blueprint.data && (
                            <motion.div
                              key="steps-tab"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="p-6 max-h-[600px] overflow-auto space-y-4"
                            >
                              <div className="flex items-center justify-between mb-6">
                                <h3 className={cn(
                                  "text-xl font-bold flex items-center gap-2",
                                  theme === 'dark' ? "text-white" : "text-gray-900"
                                )}>
                                  <ClipboardList className="w-5 h-5 text-indigo-500" />
                                  Execution Roadmap
                                </h3>
                              </div>
                              
                              <div className="space-y-4">
                                {(blueprint.data.steps || []).sort((a, b) => a.order - b.order).map((step, idx) => (
                                  <div 
                                    key={`step-${step.order}-${idx}`}
                                    className={cn(
                                      "p-4 rounded-xl border transition-all flex gap-4",
                                      theme === 'dark' ? "bg-white/5 border-white/10 hover:bg-white/10" :
                                      theme === 'light' ? "bg-white border-gray-100 hover:border-indigo-200 shadow-sm" :
                                      "bg-black border-[#0f0]/20 hover:border-[#0f0]"
                                    )}
                                  >
                                    <div className={cn(
                                      "w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg shrink-0",
                                      theme === 'dark' ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" :
                                      theme === 'light' ? "bg-indigo-50 text-indigo-600 border border-indigo-100" :
                                      "bg-[#0f0]/10 text-[#0f0] border border-[#0f0]/20"
                                    )}>
                                      {step.order}
                                    </div>
                                    <div className="flex-1 space-y-2">
                                      <div className="flex items-center justify-between">
                                        <span className={cn(
                                          "text-xs font-bold uppercase tracking-widest px-2 py-0.5 rounded-md",
                                          theme === 'dark' ? "bg-white/5 text-gray-500" : "bg-gray-50 text-gray-400"
                                        )}>
                                          {step.component || 'General Phase'}
                                        </span>
                                        <span className="text-[10px] font-mono text-gray-500">{step.hours} hours</span>
                                      </div>
                                      <p className={cn(
                                        "text-sm leading-relaxed",
                                        theme === 'dark' ? "text-gray-300" : "text-gray-700"
                                      )}>{step.description}</p>
                                      
                                      {step.dependencies && step.dependencies.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-white/5">
                                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-tighter">Prerequisites:</span>
                                          {step.dependencies.map((depOrder, dIdx) => (
                                            <span key={`step-dep-${idx}-${depOrder}-${dIdx}`} className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
                                              Step {depOrder}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))}
                                {(!blueprint.data.steps || blueprint.data.steps.length === 0) && (
                                  <div className="text-center py-20 text-gray-500 italic">
                                    No steps generated for this blueprint.
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          )}

                          {activeTab === 'physical' && blueprint.data?.physical_project_details && (
                            <motion.div
                              key="physical-tab"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              className="p-6 space-y-8 overflow-auto max-h-[600px]"
                            >
                              {/* Main Project Visual Mockup */}
                              <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                  <h3 className="text-xl font-bold flex items-center gap-2">
                                    <ImageIcon className="w-5 h-5 text-pink-500" />
                                    Project Virtual Walkthrough
                                  </h3>
                                  <button 
                                    onClick={() => handleGenerateVisual(-1, { name: blueprint.data!.idea, role: 'Full Project Concept', documentation: blueprint.data!.idea })}
                                    disabled={generatingImageFor === -1}
                                    className="px-4 py-1.5 rounded-xl bg-pink-500/10 text-pink-400 text-xs font-bold uppercase tracking-wider hover:bg-pink-500/20 transition-all border border-pink-500/20 disabled:opacity-50"
                                  >
                                    {generatingImageFor === -1 ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Regenerate Visual'}
                                  </button>
                                </div>
                                
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  {blueprint.data.context_image && (
                                    <div className="space-y-2">
                                      <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest px-2">Uploaded Context (Reference)</span>
                                      <div className="rounded-2xl overflow-hidden border border-white/5 bg-white/5 aspect-video relative group">
                                        <img 
                                          src={blueprint.data.context_image} 
                                          alt="Original Context" 
                                          className="w-full h-full object-cover grayscale opacity-50 hover:grayscale-0 hover:opacity-100 transition-all duration-700" 
                                        />
                                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20 group-hover:opacity-0 transition-opacity">
                                          <Camera className="w-12 h-12 text-white" />
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  <div className={cn("space-y-2", !blueprint.data.context_image && "md:col-span-2")}>
                                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest px-2">AI Generated Concept (Outcome)</span>
                                    {generatedImages[-1] ? (
                                      <motion.div 
                                        initial={{ opacity: 0, scale: 0.95 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        className="relative rounded-2xl overflow-hidden border border-white/10 shadow-2xl group aspect-video"
                                      >
                                        <img 
                                          src={generatedImages[-1]} 
                                          alt="Arch-viz mockup" 
                                          className="w-full h-full object-cover"
                                          referrerPolicy="no-referrer"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-4">
                                          <div>
                                            <h4 className="text-sm font-black text-white italic uppercase tracking-tighter">CONCEPT MOCKUP</h4>
                                          </div>
                                        </div>
                                        <button 
                                          onClick={() => {
                                            const link = document.createElement('a');
                                            link.href = generatedImages[-1];
                                            link.download = `project_mockup.png`;
                                            link.click();
                                          }}
                                          className="absolute top-4 right-4 p-2 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur-md opacity-0 group-hover:opacity-100 transition-all font-bold"
                                          title="Download Image"
                                        >
                                          <Download className="w-4 h-4" />
                                        </button>
                                      </motion.div>
                                    ) : (
                                      <div className={cn(
                                        "aspect-video rounded-2xl border border-dashed flex flex-col items-center justify-center gap-4 transition-all",
                                        theme === 'dark' ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                                      )}>
                                        <div className="w-12 h-12 rounded-full bg-indigo-500/10 text-indigo-400 flex items-center justify-center animate-pulse">
                                          <Sparkles className="w-6 h-6" />
                                        </div>
                                        <div className="text-center">
                                          <p className="text-gray-500 text-[10px] font-medium">Generating mockup...</p>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Cost Summary Card */}
                                <div className={cn(
                                  "p-6 rounded-2xl border transition-all",
                                  theme === 'dark' ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                                )}>
                                  <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                                    <DollarSign className="w-5 h-5 text-green-500" />
                                    Estimated Budget
                                  </h3>
                                  <div className="space-y-3">
                                    <div className="flex justify-between items-center text-sm">
                                      <span className="text-gray-500">Materials Total</span>
                                      <span className="font-bold">{blueprint.data.physical_project_details.costSummary.currency} {blueprint.data.physical_project_details.costSummary.materialTotal.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                      <span className="text-gray-500">Labor Estimate</span>
                                      <span className="font-bold">{blueprint.data.physical_project_details.costSummary.currency} {blueprint.data.physical_project_details.costSummary.laborTotal.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                      <span className="text-gray-500">Logistics & Permitting</span>
                                      <span className="font-bold">{blueprint.data.physical_project_details.costSummary.currency} {blueprint.data.physical_project_details.costSummary.otherTotal.toLocaleString()}</span>
                                    </div>
                                    <div className="pt-3 mt-3 border-t border-white/10 flex justify-between items-center">
                                      <span className="font-bold text-lg">Total Investment</span>
                                      <span className={cn(
                                        "text-2xl font-black",
                                        theme === 'high-contrast' ? "text-[#0f0]" : "text-green-500"
                                      )}>
                                        {blueprint.data.physical_project_details.costSummary.currency} {blueprint.data.physical_project_details.costSummary.total.toLocaleString()}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                {/* Project Context Card */}
                                <div className={cn(
                                  "p-6 rounded-2xl border transition-all",
                                  theme === 'dark' ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                                )}>
                                  <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                                    <Info className="w-5 h-5 text-indigo-500" />
                                    Project Context
                                  </h3>
                                  <div className="space-y-4">
                                    <div>
                                      <span className="text-[10px] uppercase font-bold text-gray-500 block mb-1">Architecture Type</span>
                                      <span className="text-sm font-semibold capitalize">{blueprint.data.physical_project_details.projectType} Project</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] uppercase font-bold text-gray-500 block mb-1">Location Analysis</span>
                                      <p className="text-sm text-gray-400 leading-relaxed italic">
                                        "{blueprint.data.physical_project_details.locationContext || 'Inferred based on technical requirements and sustainability goals.'}"
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Materials List */}
                              <div className={cn(
                                "p-6 rounded-2xl border transition-all",
                                theme === 'dark' ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                              )}>
                                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                                  <Package className="w-5 h-5 text-amber-500" />
                                  Bill of Materials (BOM)
                                </h3>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-sm">
                                    <thead>
                                      <tr className="text-gray-500 uppercase text-[10px] font-bold tracking-widest border-b border-white/10">
                                        <th className="pb-4">Material / Item</th>
                                        <th className="pb-4">Quantity Required</th>
                                        <th className="pb-4">Estimated Cost</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                      {blueprint.data.physical_project_details.materials.map((m, i) => (
                                        <tr key={`material-${i}`} className="hover:bg-white/5 transition-colors">
                                          <td className="py-4 font-semibold">{m.item}</td>
                                          <td className="py-4 text-gray-400">{m.quantity}</td>
                                          <td className="py-4 font-mono font-bold text-green-400">{m.estimatedCost}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>

                              {/* Timeline/Phases */}
                              <div className={cn(
                                "p-6 rounded-2xl border transition-all",
                                theme === 'dark' ? "bg-white/5 border-white/10" : "bg-gray-50 border-gray-200"
                              )}>
                                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                                  <Clock className="w-5 h-5 text-pink-500" />
                                  Construction Phases
                                </h3>
                                <div className="space-y-6">
                                  {blueprint.data.physical_project_details.architecturalPhases.map((phase, i) => (
                                    <div key={`phase-${i}`} className="flex gap-4 group">
                                      <div className="flex flex-col items-center">
                                        <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs">
                                          {i + 1}
                                        </div>
                                        {i < blueprint.data!.physical_project_details!.architecturalPhases.length - 1 && (
                                          <div className="flex-1 w-0.5 bg-indigo-500/10 my-1" />
                                        )}
                                      </div>
                                      <div className="pb-6">
                                        <div className="flex items-center gap-2 mb-1">
                                          <h4 className="font-bold text-lg">{phase.phase}</h4>
                                          <span className="text-[10px] bg-white/5 px-2 py-0.5 rounded text-gray-400 font-mono italic">
                                            {phase.duration}
                                          </span>
                                        </div>
                                        <p className="text-sm text-gray-400 leading-relaxed">
                                          {phase.description}
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </motion.div>
                          )}

                          {activeTab === 'json' && blueprint.data && (
                            <motion.div
                              key="json-tab"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className={cn(
                                "p-4 font-mono text-[10px] leading-tight max-h-[500px] overflow-auto rounded-xl transition-all",
                                theme === 'dark' ? "bg-black/50 text-indigo-300" :
                                theme === 'light' ? "bg-gray-50 text-indigo-600" :
                                "bg-black text-[#0f0]"
                              )}
                            >
                              <pre>{JSON.stringify(blueprint.data, null, 2)}</pre>
                            </motion.div>
                          )}

                          {activeTab === 'docs' && blueprint.data && (
                            <motion.div
                              key="docs-tab"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="p-6 max-h-[600px] overflow-auto space-y-8"
                            >
                               <div className={cn(
                                "flex flex-wrap items-center gap-3 p-4 rounded-xl border mb-8 transition-all",
                                theme === 'dark' ? "bg-white/5 border-white/10" :
                                theme === 'light' ? "bg-gray-50 border-gray-200" :
                                "bg-black border-[#0f0]/30"
                              )}>
                                <div className="flex-1 min-w-[200px]">
                                  <h3 className={cn(
                                    "font-bold text-sm",
                                    theme === 'dark' ? "text-white" : theme === 'light' ? "text-gray-900" : "text-[#0f0]"
                                  )}>Design Artifacts</h3>
                                  <p className="text-gray-500 text-[10px] uppercase tracking-wider">Export architectural snapshots for implementation</p>
                                </div>
                                 <div className="flex items-center gap-2">
                                  <button 
                                    onClick={openAddModal}
                                    className={cn(
                                      "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all border",
                                      theme === 'dark' ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/20 hover:bg-indigo-500/20 shadow-lg shadow-indigo-500/10" :
                                      theme === 'light' ? "bg-indigo-50 text-indigo-600 border-indigo-200 hover:bg-indigo-100 shadow-sm" :
                                      "bg-black text-[#0f0] border-[#0f0] hover:bg-[#0f0]/10"
                                    )}
                                  >
                                    <Plus className="w-4 h-4" />
                                    New Component
                                  </button>
                                  <button 
                                    onClick={() => downloadJson(blueprint.data, `blueprint-${blueprint.data.idea.slice(0, 20).replace(/\s+/g, '-').toLowerCase()}.json`)}
                                    className={cn(
                                      "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all border",
                                      theme === 'dark' ? "bg-white/10 text-white border-white/10 hover:bg-white/20" :
                                      theme === 'light' ? "bg-white text-gray-900 border-gray-200 hover:bg-gray-50" :
                                      "bg-black text-[#0f0] border-[#0f0] hover:bg-[#0f0]/10"
                                    )}
                                  >
                                    <Download className={cn("w-4 h-4", theme === 'high-contrast' ? "text-[#0f0]" : "text-indigo-400")} />
                                    Export Blueprint JSON
                                  </button>
                                  <button 
                                    onClick={() => downloadJson(blueprint.data.tech_stack, 'tech_stack.json')}
                                    className={cn(
                                      "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all border",
                                      theme === 'dark' ? "bg-white/10 text-white border-white/10 hover:bg-white/20" :
                                      theme === 'light' ? "bg-white text-gray-900 border-gray-200 hover:bg-gray-50" :
                                      "bg-black text-[#0f0] border-[#0f0] hover:bg-[#0f0]/10"
                                    )}
                                  >
                                    <FileJson className={cn("w-4 h-4", theme === 'high-contrast' ? "text-[#0f0]" : "text-purple-400")} />
                                    Export Tech Stack
                                  </button>
                                </div>
                              </div>
                              <div className="flex flex-col gap-4 mb-8">
                                <div className={cn(
                                  "relative group",
                                  theme === 'dark' ? "text-gray-400 focus-within:text-indigo-400" : "text-gray-500 focus-within:text-indigo-600"
                                )}>
                                  <div className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-transform group-focus-within:scale-110">
                                    <Search className="w-4 h-4" />
                                  </div>
                                  <input
                                    type="text"
                                    placeholder="Filter components (name, role, docs)..."
                                    value={docSearchTerm}
                                    onChange={(e) => setDocSearchTerm(e.target.value)}
                                    className={cn(
                                      "w-full pl-11 pr-12 py-4 rounded-2xl border text-sm font-medium transition-all outline-hidden outline-0",
                                      theme === 'dark' ? "bg-white/5 border-white/10 focus:border-indigo-500/50 focus:bg-white/10 placeholder-gray-600 shadow-inner" :
                                      theme === 'light' ? "bg-white border-gray-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 placeholder-gray-400 shadow-sm" :
                                      "bg-black border-[#0f0]/30 text-[#0f0] placeholder-[#0f0]/30 focus:border-[#0f0] shadow-[inset_0_0_10px_rgba(0,255,0,0.1)]"
                                    )}
                                  />
                                  <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
                                    {docSearchTerm && (
                                      <button 
                                        onClick={() => setDocSearchTerm('')}
                                        className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <div className={cn(
                                      "px-2 py-1 rounded text-[9px] font-bold uppercase tracking-tighter border",
                                      theme === 'dark' ? "bg-white/5 border-white/10 text-gray-500" : "bg-gray-100 border-gray-200 text-gray-400"
                                    )}>
                                      CMD+F
                                    </div>
                                  </div>
                                </div>
                                {searchTerm && !docSearchTerm && (
                                  <motion.p 
                                    initial={{ opacity: 0, y: -5 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="text-[10px] text-indigo-500 font-bold px-4"
                                  >
                                    Filtering by global search: <span className="underline italic">"{searchTerm}"</span>
                                  </motion.p>
                                )}
                              </div>

                              {(() => {
                                const activeSearch = docSearchTerm || searchTerm;
                                const searchTerms = activeSearch.toLowerCase().split(/\s+/).filter(Boolean);
                                
                                const componentsWithIndices = blueprint.data.components.map((comp, originalIdx) => ({ comp, originalIdx }));
                                
                                const filtered = componentsWithIndices.filter(({ comp }) => {
                                  if (searchTerms.length === 0) return true;
                                  
                                  const searchableText = `${comp.name} ${comp.role} ${comp.documentation || ''}`.toLowerCase();
                                  return searchTerms.every(term => searchableText.includes(term));
                                });

                                if (filtered.length === 0 && docSearchTerm) {
                                  return (
                                    <div className={cn(
                                      "p-12 text-center rounded-2xl border border-dashed animate-in fade-in zoom-in duration-300",
                                      theme === 'dark' ? "border-white/10 text-gray-400" : "border-gray-200 text-gray-500"
                                    )}>
                                      <Search className="w-10 h-10 opacity-20 mx-auto mb-4" />
                                      <p className="text-sm font-bold">No components match your search</p>
                                      <p className="text-xs opacity-60">Try different keywords or clear the filter</p>
                                      <button 
                                        onClick={() => setDocSearchTerm('')}
                                        className="mt-4 text-xs font-bold text-indigo-500 hover:underline"
                                      >
                                        Clear search
                                      </button>
                                    </div>
                                  );
                                }

                                return filtered.map(({ comp, originalIdx }) => (
                                  <div key={originalIdx} id={`comp-${originalIdx}`} className="space-y-4 group/doc relative">
                                  <div 
                                    className="flex items-center justify-between border-b pb-2 transition-colors group-hover:border-indigo-500/30"
                                    style={{ 
                                      borderBottomColor: comp.style?.borderColor || undefined,
                                    }}
                                  >
                                    <div className="flex items-center gap-3">
                                      {/* Drag Handle */}
                                      <div 
                                        draggable={canEdit}
                                        onDragStart={(e) => {
                                          if (!canEdit) return;
                                          e.dataTransfer.setData('application/reactflow', JSON.stringify({
                                            ...comp,
                                            isReusableInstance: true // Force template behavior to ensure it adds to components if needed or just nodes
                                          }));
                                          e.dataTransfer.effectAllowed = 'move';
                                        }}
                                        className={cn(
                                          "cursor-grab active:cursor-grabbing p-1 -ml-1 rounded-md transition-all",
                                          theme === 'dark' ? "hover:bg-white/5 text-gray-600 hover:text-indigo-400" :
                                          theme === 'light' ? "hover:bg-gray-100 text-gray-400 hover:text-indigo-600" :
                                          "hover:bg-[#0f0]/10 text-[#0f0]/30 hover:text-[#0f0]"
                                        )}
                                        title="Drag to Graph"
                                      >
                                        <GripVertical className="w-4 h-4" />
                                      </div>

                                      <h4 
                                        className="font-bold text-lg transition-colors cursor-default"
                                        style={{ color: comp.style?.textColor || (theme === 'dark' ? 'white' : 'black') }}
                                      >
                                        {comp.name}
                                      </h4>
                                      <span className={cn(
                                        "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shadow-sm",
                                        comp.priority === 'high' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                                        comp.priority === 'med' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                                        'bg-green-500/10 text-green-400 border border-green-500/20'
                                      )}
                                      style={{
                                        backgroundColor: comp.priority === 'high' ? (comp.style?.glowColor ? `${comp.style.glowColor}15` : undefined) : undefined,
                                        color: comp.priority === 'high' ? (comp.style?.glowColor || undefined) : undefined,
                                        borderColor: comp.priority === 'high' ? (comp.style?.glowColor ? `${comp.style.glowColor}30` : undefined) : undefined,
                                        boxShadow: comp.priority === 'high' && comp.style?.glowColor ? `0 0 15px ${comp.style.glowColor}20` : undefined
                                      }}>
                                        {comp.priority}
                                      </span>
                                      
                                      {comp.dependencies && comp.dependencies.length > 0 && (
                                        <div className="flex items-center gap-1">
                                          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-tighter ml-2">Depends on:</span>
                                          {comp.dependencies.map((dep, dIdx) => (
                                            <span key={`comp-dep-${dep}-${dIdx}`} className="text-[9px] px-1.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                              {dep}
                                            </span>
                                          ))}
                                        </div>
                                      )}

                                      <button 
                                        onClick={() => openEditModal(originalIdx)}
                                        className="p-1 px-2 rounded-md bg-white/5 text-gray-500 hover:text-white hover:bg-white/10 text-[9px] font-bold uppercase transition-all"
                                        title="Edit metadata"
                                      >
                                        <Layout className="w-3 h-3" />
                                      </button>
                                      <button 
                                        onClick={() => removeComponentFromBlueprint(originalIdx)}
                                        className="p-1 px-2 rounded-md bg-red-500/5 text-red-500/50 hover:text-red-500 hover:bg-red-500/10 text-[9px] font-bold uppercase transition-all"
                                        title="Remove from blueprint"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                    <button 
                                      onClick={() => handleGenerateCode(originalIdx, comp)}
                                      disabled={generatingCodeFor === originalIdx}
                                      className="flex items-center gap-2 px-3 py-1 rounded-lg bg-indigo-500/10 text-indigo-400 text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-500/20 transition-all border border-indigo-500/20 disabled:opacity-50"
                                    >
                                      {generatingCodeFor === originalIdx ? (
                                        <Workflow className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Code2 className="w-3 h-3" />
                                      )}
                                      {generatedCode[originalIdx] ? 'Regenerate Code' : 'Generate Code'}
                                    </button>
                                    
                                    {generatedCode[originalIdx] && user && (
                                      <button 
                                        onClick={() => handleSaveReusableComponent(originalIdx, comp)}
                                        disabled={isSavingReusable[originalIdx]}
                                        className="flex items-center gap-2 px-3 py-1 rounded-lg bg-green-500/10 text-green-400 text-[10px] font-bold uppercase tracking-wider hover:bg-green-500/20 transition-all border border-green-500/20 disabled:opacity-50"
                                      >
                                        {isSavingReusable[originalIdx] ? (
                                          <Workflow className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Library className="w-3 h-3" />
                                        )}
                                        Save to Library
                                      </button>
                                    )}

                                    {generatedCode[originalIdx] && (
                                      <button 
                                        onClick={() => {
                                          navigator.clipboard.writeText(generatedCode[originalIdx].code);
                                          setCopiedIdx(originalIdx);
                                          setTimeout(() => setCopiedIdx(null), 2000);
                                        }}
                                        className="flex items-center gap-2 px-3 py-1 rounded-lg bg-indigo-500/10 text-indigo-400 text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-500/20 transition-all border border-indigo-500/20"
                                      >
                                        {copiedIdx === originalIdx ? (
                                          <Check className="w-3 h-3 text-green-400" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                        {copiedIdx === originalIdx ? 'Copied' : 'Copy Code'}
                                      </button>
                                    )}

                                    {generatedCode[originalIdx] && (
                                      <button 
                                        onClick={() => handleAnalyzeRefactors(originalIdx, comp)}
                                        disabled={analyzingRefactorFor === originalIdx}
                                        className="flex items-center gap-2 px-3 py-1 rounded-lg bg-purple-500/10 text-purple-400 text-[10px] font-bold uppercase tracking-wider hover:bg-purple-500/20 transition-all border border-purple-500/20 disabled:opacity-50"
                                      >
                                        {analyzingRefactorFor === originalIdx ? (
                                          <RefreshCw className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Sparkles className="w-3 h-3" />
                                        )}
                                        Refactor
                                      </button>
                                    )}

                                    <button 
                                      onClick={() => handleGenerateVisual(originalIdx, comp)}
                                      disabled={generatingImageFor === originalIdx}
                                      className="flex items-center gap-2 px-3 py-1 rounded-lg bg-pink-500/10 text-pink-400 text-[10px] font-bold uppercase tracking-wider hover:bg-pink-500/20 transition-all border border-pink-500/20 disabled:opacity-50"
                                    >
                                      {generatingImageFor === originalIdx ? (
                                        <RefreshCw className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <ImageIcon className="w-3 h-3" />
                                      )}
                                      {generatedImages[originalIdx] ? 'Regenerate Visual' : 'Generate Visual'}
                                    </button>
                                  </div>
                                  <p className="text-gray-500 text-sm italic">{comp.role}</p>
                                  <div className={cn(
                                    "prose prose-sm max-w-none transition-all",
                                    theme === 'dark' ? "prose-invert prose-p:text-gray-300 prose-headings:text-white" :
                                    theme === 'light' ? "prose-slate prose-p:text-gray-600 prose-headings:text-gray-900" :
                                    "prose-invert font-mono prose-p:text-[#0f0]/80 prose-headings:text-[#0f0]"
                                  )}>
                                    <ReactMarkdown>
                                      {comp.documentation || "No specific documentation available for this module."}
                                    </ReactMarkdown>
                                  </div>

                                  {generatedImages[originalIdx] && (
                                    <motion.div 
                                      initial={{ opacity: 0, y: 20 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      className="mt-8 relative group/proto"
                                    >
                                      {/* Prototype Frame */}
                                      <div className={cn(
                                        "rounded-[32px] overflow-hidden border-4 bg-[#050505] shadow-2xl transition-all duration-500",
                                        theme === 'dark' ? "border-white/10 shadow-indigo-500/10" : "border-gray-200 shadow-xl"
                                      )}>
                                        {/* Browser/Device Chrome */}
                                        <div className="flex items-center justify-between px-6 py-4 bg-white/5 border-b border-white/5">
                                          <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-red-500/50" />
                                            <div className="w-2.5 h-2.5 rounded-full bg-amber-500/50" />
                                            <div className="w-2.5 h-2.5 rounded-full bg-green-500/50" />
                                            <div className="ml-4 h-5 w-48 bg-white/5 rounded-full flex items-center px-3">
                                              <span className="text-[10px] text-gray-500 font-mono">nexus://prototype/{comp.name.toLowerCase()}</span>
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-4">
                                            <Maximize2 className="w-3.5 h-3.5 text-gray-500 hover:text-white transition-colors cursor-pointer" />
                                            <Share2 className="w-3.5 h-3.5 text-gray-500 hover:text-white transition-colors cursor-pointer" />
                                          </div>
                                        </div>

                                        <div className="relative aspect-video">
                                          <img 
                                            src={generatedImages[originalIdx]} 
                                            alt={`${comp.name} visual mockup`}
                                            className="w-full h-full object-cover transition-transform duration-700 group-hover/proto:scale-105"
                                            referrerPolicy="no-referrer"
                                          />
                                          
                                          {/* AI Annotation Overlays */}
                                          <div className="absolute inset-0 pointer-events-none p-8 flex flex-col justify-between">
                                            <div className="flex justify-between items-start">
                                              <div className="bg-indigo-600/80 backdrop-blur-md px-3 py-1 rounded-lg border border-indigo-400/30">
                                                <span className="text-[9px] font-black uppercase tracking-widest text-white">High-Fidelity Virtualization</span>
                                              </div>
                                              <div className="bg-black/60 backdrop-blur-md px-3 py-1 rounded-lg border border-white/10">
                                                <span className="text-[9px] font-mono text-gray-300">Res: 8k | Perspective: Isometric</span>
                                              </div>
                                            </div>
                                            
                                            <div className="flex justify-end">
                                              <div className="bg-white/10 backdrop-blur-xl p-4 rounded-2xl border border-white/20 text-white max-w-[240px]">
                                                <div className="text-[10px] font-black uppercase mb-1 flex items-center gap-2">
                                                  <Sparkles className="w-3 h-3 text-amber-400" /> Component Insights
                                                </div>
                                                <p className="text-[9px] leading-relaxed opacity-80">
                                                  Visualizing {comp.role} logic through dynamic indigo data paths and glassmorphism UI layers.
                                                </p>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Export Actions */}
                                      <div className="mt-4 flex items-center justify-between px-6">
                                        <div className="flex items-center gap-2">
                                          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Active Prototype Link</span>
                                        </div>
                                        <div className="flex items-center gap-4">
                                          <button 
                                            onClick={() => {
                                              const link = document.createElement('a');
                                              link.href = generatedImages[originalIdx];
                                              link.download = `${comp.name.toLowerCase()}_prototype.png`;
                                              link.click();
                                            }}
                                            className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-[10px] font-black uppercase tracking-widest transition-all"
                                          >
                                            Export Assets
                                          </button>
                                          <button className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shadow-indigo-600/20">
                                            Interactive Preview
                                          </button>
                                        </div>
                                      </div>
                                    </motion.div>
                                  )}

                                  {generatedCode[originalIdx] && (
                                    <motion.div 
                                      initial={{ opacity: 0, height: 0 }}
                                      animate={{ opacity: 1, height: 'auto' }}
                                      className={cn(
                                        "relative rounded-xl overflow-hidden border transition-all",
                                        theme === 'dark' ? "border-white/5 bg-black/40" :
                                        theme === 'light' ? "border-gray-200 bg-white shadow-sm" :
                                        "border-[#0f0]/30 bg-black"
                                      )}
                                    >
                                      <div className={cn(
                                        "flex items-center justify-between px-4 py-2 transition-all",
                                        theme === 'dark' ? "bg-white/5 border-b border-white/10" :
                                        theme === 'light' ? "bg-gray-50 border-b border-gray-200" :
                                        "bg-[#0f0]/5 border-b border-[#0f0]/20"
                                      )}>
                                        <div className="flex items-center gap-4">
                                          <div className="flex items-center gap-2 text-[10px] font-mono text-gray-500">
                                            <FileJson className="w-3 h-3" /> Implementation
                                          </div>
                                          <div className={cn(
                                            "flex items-center rounded-lg p-0.5 border",
                                            theme === 'dark' ? "bg-black/40 border-white/5" :
                                            theme === 'light' ? "bg-white border-gray-200 shadow-sm" :
                                            "bg-black border-[#0f0]/30"
                                          )}>
                                            {[
                                              { id: 'code', label: 'Code' },
                                              { id: 'preview', label: 'Preview' },
                                              { id: 'test', label: 'Tests' }
                                            ].map((tab) => (
                                              <button 
                                                key={tab.id}
                                                onClick={() => setShowPreview(prev => ({ ...prev, [originalIdx]: tab.id as any }))}
                                                className={cn(
                                                  "px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider transition-all",
                                                  (showPreview[originalIdx] || 'code') === tab.id 
                                                    ? (theme === 'dark' ? "bg-white/10 text-white" : theme === 'light' ? "bg-indigo-600 text-white" : "bg-[#0f0] text-black") 
                                                    : "text-gray-500 hover:text-gray-300"
                                                )}
                                              >
                                                {tab.label}
                                              </button>
                                            ))}
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <button 
                                            onClick={() => handleAnalyzeRefactors(originalIdx, comp)}
                                            disabled={analyzingRefactorFor === originalIdx}
                                            className="flex items-center gap-1.5 p-1 px-2 rounded hover:bg-white/5 text-gray-500 hover:text-white transition-colors disabled:opacity-50"
                                          >
                                            {analyzingRefactorFor === originalIdx ? (
                                              <RefreshCw className="w-3 h-3 animate-spin text-purple-400" />
                                            ) : (
                                              <Sparkles className="w-3 h-3 text-purple-400" />
                                            )}
                                            <span className="text-[10px] sm:hidden lg:inline">Refactor</span>
                                          </button>
                                          <button 
                                            onClick={() => {
                                              const content = (showPreview[originalIdx] || 'code') === 'test' ? generatedCode[originalIdx].test : generatedCode[originalIdx].code;
                                              navigator.clipboard.writeText(content);
                                              setCopiedIdx(originalIdx + 1000); // Use offset for separate feedback
                                              setTimeout(() => setCopiedIdx(null), 2000);
                                            }}
                                            className="flex items-center gap-1.5 p-1 px-2 rounded hover:bg-white/5 text-gray-500 hover:text-white transition-colors relative"
                                          >
                                            {copiedIdx === originalIdx + 1000 ? (
                                              <>
                                                <Check className="w-3 h-3 text-green-400" />
                                                <span className="text-[10px] font-bold text-green-400">Copied!</span>
                                              </>
                                            ) : (
                                              <>
                                                <Copy className="w-3 h-3" />
                                                <span className="text-[10px] sm:hidden lg:inline">Copy</span>
                                              </>
                                            )}
                                          </button>
                                          <button 
                                            onClick={() => setGeneratedCode(prev => {
                                              const next = { ...prev };
                                              delete next[originalIdx];
                                              return next;
                                            })}
                                            className="p-1 px-2 rounded hover:bg-white/5 text-gray-500 hover:text-red-400 transition-colors"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </div>

                                      {refactorSuggestions[originalIdx] && (
                                        <div className={cn(
                                          "px-4 py-4 border-b transition-all",
                                          theme === 'dark' ? "bg-purple-500/[0.03] border-purple-500/10" :
                                          theme === 'light' ? "bg-purple-50/50 border-purple-100" :
                                          "bg-black border-[#0f0]/20"
                                        )}>
                                          <div className="flex items-center justify-between mb-4">
                                            <div className="flex items-center gap-2">
                                              <div className="w-6 h-6 rounded-lg bg-purple-500/20 flex items-center justify-center">
                                                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                                              </div>
                                              <div>
                                                <h4 className="text-[10px] font-black uppercase tracking-widest text-purple-400">Arch.AI Intelligence</h4>
                                                <p className="text-[9px] text-gray-500 font-medium">Refactoring suggestions for code optimization</p>
                                              </div>
                                            </div>
                                            <button 
                                              onClick={() => setRefactorSuggestions(prev => {
                                                const next = { ...prev };
                                                delete next[originalIdx];
                                                return next;
                                              })}
                                              className="p-1 px-2 rounded-lg hover:bg-white/5 text-[10px] font-bold text-gray-500 hover:text-white transition-all uppercase tracking-tighter"
                                            >Dismiss</button>
                                          </div>

                                          {refactorSuggestions[originalIdx].length > 0 ? (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                              {refactorSuggestions[originalIdx].map((suggestion, sIdx) => (
                                                <div 
                                                  key={`refactor-${suggestion.id || sIdx}-${sIdx}`}
                                                  className={cn(
                                                    "p-3 rounded-xl border transition-all flex flex-col gap-3 group relative",
                                                    theme === 'dark' ? "bg-black/40 border-white/5 hover:border-purple-500/30" :
                                                    theme === 'light' ? "bg-white border-gray-100 shadow-sm hover:shadow-md" :
                                                    "bg-black border-[#0f0]/10 hover:border-[#0f0]/40"
                                                  )}
                                                >
                                                  <div className="absolute top-3 right-3 shrink-0">
                                                    <div className={cn(
                                                      "px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-tight",
                                                      suggestion.impact === 'high' ? 'bg-red-500/10 text-red-500 border border-red-500/20' :
                                                      suggestion.impact === 'medium' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                                                      'bg-blue-500/10 text-blue-500 border border-blue-500/20'
                                                    )}>
                                                      {suggestion.impact} Impact
                                                    </div>
                                                  </div>

                                                  <div className="pr-16">
                                                    <div className="flex items-center gap-2 mb-1">
                                                      <div className={cn(
                                                        "w-1.5 h-1.5 rounded-full",
                                                        suggestion.category === 'performance' ? 'bg-blue-400' :
                                                        suggestion.category === 'security' ? 'bg-red-400' :
                                                        suggestion.category === 'readability' ? 'bg-indigo-400' :
                                                        'bg-green-400'
                                                      )} />
                                                      <h5 className={cn(
                                                        "text-[11px] font-bold flex-1",
                                                        theme === 'dark' ? "text-white" : "text-gray-900"
                                                      )}>{suggestion.title}</h5>
                                                    </div>
                                                    <p className="text-[10px] text-gray-500 leading-relaxed line-clamp-3">{suggestion.description}</p>
                                                  </div>
                                                  
                                                  <div className="mt-auto pt-2 border-t border-white/5 flex items-center justify-between">
                                                    <span className={cn(
                                                      "text-[8px] font-black uppercase tracking-widest opacity-50",
                                                      theme === 'dark' ? "text-gray-400" : "text-gray-500"
                                                    )}>{suggestion.category}</span>
                                                    <button 
                                                      onClick={() => handleApplyRefactor(originalIdx, comp, suggestion)}
                                                      disabled={!canEdit || applyingRefactorFor === suggestion.id}
                                                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[9px] font-bold transition-all disabled:opacity-50 shadow-lg shadow-indigo-600/10"
                                                    >
                                                      {applyingRefactorFor === suggestion.id ? (
                                                        <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                                                      ) : (
                                                        <Sparkles className="w-2.5 h-2.5" />
                                                      )}
                                                      Apply Improvement
                                                    </button>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          ) : (
                                            <div className="py-6 text-center bg-white/5 rounded-xl border border-white/5">
                                              <CheckCircle2 className="w-6 h-6 text-green-500 mx-auto mb-2 opacity-50" />
                                              <p className="text-[10px] text-gray-400 font-medium">Optimization complete. This component follows modern best practices.</p>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                      
                                      <div className="relative">
                                        {(showPreview[originalIdx] || 'code') === 'preview' ? (
                                          <div className={cn(
                                            "p-4 min-h-[200px] transition-all",
                                            theme === 'dark' ? "bg-white/5" : theme === 'light' ? "bg-gray-50/50" : "bg-[#0f0]/5"
                                          )}>
                                            <LiveProvider 
                                              code={generatedCode[originalIdx].code} 
                                              scope={{ ...Lucide, motion, AnimatePresence, cn, React }}
                                              noInline={true}
                                            >
                                              <div className="relative space-y-4">
                                                <div className={cn(
                                                  "p-0 border rounded-2xl transition-all overflow-hidden shadow-inner",
                                                  theme === 'dark' ? "bg-black/40 border-white/5" :
                                                  theme === 'light' ? "bg-white border-gray-200" :
                                                  "bg-black border-[#0f0]/20"
                                                )}>
                                                  <ErrorBoundary 
                                                    theme={theme} 
                                                    fallback={
                                                      <div className="p-12 text-center bg-red-500/5 rounded-xl border border-red-500/10 flex flex-col items-center">
                                                        <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mb-4">
                                                          <AlertTriangle className="w-6 h-6 text-red-500" />
                                                        </div>
                                                        <h4 className="text-sm font-bold text-red-400 uppercase tracking-[0.2em] mb-2">Render Error</h4>
                                                        <p className="max-w-[200px] text-[10px] text-gray-500 leading-relaxed">
                                                          The component failed to render. This usually happens due to missing props, hooks usage outside of valid context, or internal exceptions.
                                                        </p>
                                                      </div>
                                                    }
                                                  >
                                                    <div className="p-6">
                                                      <LivePreview />
                                                    </div>
                                                  </ErrorBoundary>
                                                </div>
                                                <LiveError className={cn(
                                                  "p-5 text-xs font-mono rounded-2xl overflow-auto max-h-48 border transition-all animate-in fade-in slide-in-from-top-2",
                                                  theme === 'dark' ? "bg-red-950/20 border-red-500/20 text-red-300" :
                                                  theme === 'light' ? "bg-red-50 border-red-200 text-red-700" :
                                                  "bg-black border-red-500/50 text-red-500"
                                                )} />
                                              </div>
                                            </LiveProvider>
                                          </div>
                                        ) : (showPreview[originalIdx] || 'code') === 'test' ? (
                                          <div className={cn(
                                            "max-h-[400px] overflow-auto border-t",
                                            theme === 'dark' ? "border-white/5" : theme === 'light' ? "border-gray-200" : "border-[#0f0]/20"
                                          )}>
                                            <SyntaxHighlighter
                                              language="typescript"
                                              style={theme === 'light' ? oneLight : vscDarkPlus}
                                              showLineNumbers={true}
                                              customStyle={{
                                                margin: 0,
                                                padding: '1.5rem',
                                                fontSize: '11px',
                                                backgroundColor: 'transparent',
                                              }}
                                              lineNumberStyle={{ 
                                                minWidth: '2.2em', 
                                                paddingRight: '1em', 
                                                color: theme === 'high-contrast' ? '#0f0' : (theme === 'light' ? '#94a3b8' : '#6366f1'), 
                                                opacity: 0.4,
                                                textAlign: 'right',
                                                userSelect: 'none'
                                              }}
                                            >
                                              {generatedCode[originalIdx].test}
                                            </SyntaxHighlighter>
                                          </div>
                                        ) : (
                                          <div className={cn(
                                            "max-h-[400px] overflow-auto border-t",
                                            theme === 'dark' ? "border-white/5" : theme === 'light' ? "border-gray-200" : "border-[#0f0]/20"
                                          )}>
                                            <SyntaxHighlighter
                                              language="tsx"
                                              style={theme === 'light' ? oneLight : vscDarkPlus}
                                              showLineNumbers={true}
                                              customStyle={{
                                                margin: 0,
                                                padding: '1.5rem',
                                                fontSize: '11px',
                                                backgroundColor: 'transparent',
                                              }}
                                              lineNumberStyle={{ 
                                                minWidth: '2.2em', 
                                                paddingRight: '1em', 
                                                color: theme === 'high-contrast' ? '#0f0' : (theme === 'light' ? '#94a3b8' : '#6366f1'), 
                                                opacity: 0.4,
                                                textAlign: 'right',
                                                userSelect: 'none'
                                              }}
                                            >
                                              {generatedCode[originalIdx].code}
                                            </SyntaxHighlighter>
                                          </div>
                                        )}
                                      </div>
                                    </motion.div>
                                  )}
                                </div>
                              ))
                            })()}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    {/* Tech Stack Highlights */}
                    {blueprint.data && (
                      <div className={cn(
                        "border rounded-2xl p-6 transition-all",
                        theme === 'dark' ? "bg-gradient-to-br from-indigo-900/20 to-purple-900/20 border-indigo-500/20" :
                        theme === 'light' ? "bg-white border-gray-200 shadow-sm" :
                        "bg-black border-[#0f0]/30"
                      )}>
                        <div className="flex items-center gap-2 mb-4">
                          <Terminal className={cn("w-4 h-4", theme === 'high-contrast' ? "text-[#0f0]" : "text-indigo-400")} />
                          <h3 className={cn(
                            "text-sm font-bold uppercase tracking-wider",
                            theme === 'dark' ? "text-white" : theme === 'light' ? "text-gray-900" : "text-[#0f0]"
                          )}>Production Stack</h3>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {Object.entries(blueprint.data.tech_stack).map(([key, value]) => (
                            <div key={key} className={cn(
                              "flex items-center justify-between text-xs py-2 border-b last:border-0",
                              theme === 'dark' ? "border-white/5" : theme === 'light' ? "border-gray-100" : "border-[#0f0]/10"
                            )}>
                              <span className="text-gray-500 capitalize">{key.replace('_', ' ')}</span>
                              <span className={cn(
                                "font-mono",
                                theme === 'dark' ? "text-indigo-200" : theme === 'light' ? "text-indigo-600" : "text-[#0f0]"
                              )}>{value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    <div className="flex flex-wrap gap-3">
                      {user && canEdit && (
                        <>
                          <button 
                            onClick={() => handleSave()}
                            disabled={isSaving}
                            className="flex-1 py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors flex items-center justify-center gap-2 text-sm font-bold whitespace-nowrap disabled:opacity-50 shadow-lg shadow-indigo-600/20"
                          >
                            {isSaving ? <Workflow className="w-4 h-4 animate-spin" /> : (isAutoSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />)}
                            {isAutoSaving ? 'Auto-saving...' : 'Save to Workspace'}
                          </button>
                          {isDirty && !isAutoSaving && (
                            <div className={cn(
                              "w-full text-center text-[10px] uppercase tracking-tighter opacity-70",
                              theme === 'dark' ? "text-amber-400" : theme === 'light' ? "text-amber-600" : "text-[#0f0]"
                            )}>
                               Unsaved Changes
                            </div>
                          )}
                        </>
                      )}
                      {!user && (
                        <button 
                          onClick={signInWithGoogle}
                          className="flex-1 py-3 px-4 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 text-indigo-400 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm font-medium whitespace-nowrap"
                        >
                          <LogIn className="w-4 h-4" />
                          Sign in to save
                        </button>
                      )}
                      {user && !canEdit && (
                        <div className="flex-1 py-3 px-4 bg-white/5 border border-white/5 text-gray-500 rounded-xl flex items-center justify-center gap-2 text-sm font-medium italic">
                          <Lock className="w-4 h-4" />
                          Viewer Mode
                        </div>
                      )}
                      
                      <div className="w-full flex gap-3">
                        <button className="flex-1 py-3 px-4 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm font-medium whitespace-nowrap">
                          <Share2 className="w-4 h-4" /> Share
                        </button>
                        <button className="flex-1 py-3 px-4 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm font-medium whitespace-nowrap">
                          <Download className="w-4 h-4" /> Export
                        </button>
                      </div>

                      <div className="w-full flex gap-3">
                        <button 
                          onClick={() => {
                            if (!blueprint?.data) return;
                            const blob = new Blob([JSON.stringify(blueprint.data, null, 2)], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `blueprint-${blueprint.data.domain}-${Date.now()}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="flex-1 py-3 px-4 bg-white/5 border border-white/10 rounded-xl transition-colors flex items-center justify-center gap-2 text-xs font-medium text-gray-400"
                        >
                          <Code2 className="w-4 h-4" /> Blueprint JSON
                        </button>
                        <button 
                          onClick={() => {
                            if (!blueprint?.data?.tech_stack) return;
                            const blob = new Blob([JSON.stringify(blueprint.data.tech_stack, null, 2)], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `tech-stack-${blueprint.data.domain}-${Date.now()}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="flex-1 py-3 px-4 bg-white/5 border border-white/10 rounded-xl transition-colors flex items-center justify-center gap-2 text-xs font-medium text-gray-400"
                        >
                          <Terminal className="w-4 h-4" /> Tech Stack JSON
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </ErrorBoundary>
        </>
      )}
    </ErrorBoundary>

      {/* Footer */}
      <footer className="mt-20 border-t border-white/5 py-12 px-4 text-center" style={{ backgroundColor: '#140010' }}>
        <p className="text-gray-600 text-xs font-mono uppercase tracking-[0.2em]" style={{ color: '#c9c9c9' }}>
          Engineered for Visionaries // &copy; 2026 AI Solution Designer
        </p>
      </footer>
                </div>
              </div>

              {/* AI Chat Sidebar */}
              <AnimatePresence>
                {blueprint && !showWorkspace && (
                  <>
                    {/* Chat Toggle Button */}
                    <motion.button
                      initial={{ scale: 0, x: 20 }}
                      animate={{ scale: 1, x: 0 }}
                      exit={{ scale: 0, x: 20 }}
                      onClick={() => setIsChatOpen(!isChatOpen)}
                      className={cn(
                        "fixed bottom-8 right-8 z-[60] w-14 h-14 rounded-full flex items-center justify-center shadow-2xl transition-all hover:scale-110 active:scale-95 group",
                        theme === 'dark' ? "bg-indigo-600 text-white" : "bg-indigo-600 text-white shadow-lg shadow-indigo-600/30"
                      )}
                    >
                      {isChatOpen ? <X className="w-6 h-6" /> : (
                        <div className="relative">
                          <MessageSquare className="w-6 h-6" />
                          <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-indigo-600 animate-pulse" />
                        </div>
                      )}
                      <div className="absolute -left-32 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-black text-white text-[10px] font-bold rounded-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        AI Architect Chat
                      </div>
                    </motion.button>

                    {/* Sidebar Panel */}
                    {isChatOpen && (
                      <motion.div
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: "spring", damping: 25, stiffness: 200 }}
                        className={cn(
                          "fixed top-16 right-0 bottom-0 w-full md:w-96 z-50 border-l backdrop-blur-xl shadow-2xl flex flex-col",
                          theme === 'dark' ? "bg-black/80 border-white/10" : "bg-white/90 border-gray-200 shadow-2xl"
                        )}
                      >
                        <div className="p-6 border-b border-white/5 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-indigo-500" />
                            <h3 className={cn("font-bold text-lg", theme === 'dark' ? "text-white" : "text-gray-900")}>AI Architect</h3>
                          </div>
                          <button onClick={() => setIsChatOpen(false)} className={cn("p-2 transition-colors", theme === 'dark' ? "text-gray-500 hover:text-white" : "text-gray-400 hover:text-black")}>
                            <ArrowRight className="w-5 h-5" />
                          </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6 space-y-6">
                          {chatHistory.length === 0 ? (
                            <div className="text-center py-12 space-y-4">
                              <div className="w-16 h-16 rounded-full bg-indigo-500/10 flex items-center justify-center mx-auto text-indigo-500 text-2xl">
                                <Sparkles className="w-8 h-8" />
                              </div>
                              <div className="space-y-1">
                                <p className={cn("font-bold", theme === 'dark' ? "text-gray-300" : "text-gray-700")}>Refine Your Architecture</p>
                                <p className="text-xs text-gray-500">Ask me to add components, change tech stacks, or explain concepts.</p>
                              </div>
                              <div className="flex flex-col gap-2">
                                {[
                                  "Add a Redis cache layer",
                                  "Make it more scalable",
                                  "How does security work here?",
                                  "Change backend to Go"
                                ].map(suggestion => (
                                  <button 
                                    key={suggestion}
                                    onClick={() => setChatInput(suggestion)}
                                    className={cn(
                                       "px-4 py-2 border rounded-xl text-xs transition-all text-left",
                                       theme === 'dark' ? "bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10" : 
                                       "bg-gray-50 border-gray-200 text-gray-600 hover:text-indigo-600 hover:border-indigo-600"
                                    )}
                                  >
                                    {suggestion}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            chatHistory.map((msg, i) => (
                              <motion.div 
                                key={`chat-msg-${i}-${msg.role}`}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className={cn(
                                  "flex flex-col gap-2 max-w-[85%]",
                                  msg.role === 'user' ? "ml-auto items-end" : "items-start"
                                )}
                              >
                                <div className={cn(
                                  "px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-sm",
                                  msg.role === 'user' 
                                    ? "bg-indigo-600 text-white rounded-tr-none shadow-indigo-600/20" 
                                    : (theme === 'dark' ? "bg-white/5 border border-white/10 text-gray-300 rounded-tl-none px-4 py-3" : "bg-gray-100 border border-gray-200 text-gray-800 rounded-tl-none")
                                )}>
                                  {msg.content}
                                </div>
                                <span className="text-[10px] text-gray-500 font-mono">
                                  {msg.role === 'user' ? 'YOU' : 'AI ARCHITECT'}
                                </span>
                              </motion.div>
                            ))
                          )}
                          {isAiProcessing && (
                            <div className="flex items-center gap-3 text-gray-500">
                              <div className="flex gap-1">
                                <motion.div animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1 }} className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
                                <motion.div animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
                                <motion.div animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
                              </div>
                              <span className="text-xs font-medium animate-pulse">Architect is thinking...</span>
                            </div>
                          )}
                        </div>

                        <div className={cn("p-6 border-t", theme === 'dark' ? "border-white/5" : "border-gray-100")}>
                          <form 
                            onSubmit={(e) => { e.preventDefault(); handleAiChat(); }}
                            className="relative"
                          >
                            <input 
                              type="text"
                              value={chatInput}
                              onChange={(e) => setChatInput(e.target.value)}
                              placeholder="Type a refinement instruction..."
                              className={cn(
                                "w-full rounded-xl px-4 py-3 pr-12 text-sm focus:ring-2 outline-none transition-all placeholder:text-gray-600 border",
                                theme === 'dark' ? "bg-white/5 border-white/10 text-white focus:ring-indigo-500/50" : 
                                "bg-gray-50 border-gray-200 text-gray-900 focus:ring-indigo-500/50"
                              )}
                            />
                            <button 
                              type="submit"
                              disabled={!chatInput.trim() || isAiProcessing}
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 disabled:opacity-50 transition-all shadow-lg shadow-indigo-600/20"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          </form>
                        </div>
                      </motion.div>
                    )}
                  </>
                )}
              </AnimatePresence>
            </main>
      </motion.div>
    )}

      {/* Persistence Notifications (Toasts) */}
      <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3">
        <AnimatePresence>
          {toasts.map((toast, idx) => (
            <motion.div
              key={`toast-${toast.id}-${idx}`}
              initial={{ opacity: 0, x: 20, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 20, scale: 0.9 }}
              className={cn(
                "px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 min-w-[300px] border",
                toast.type === 'success' ? (theme === 'dark' ? "bg-green-500/10 border-green-500/20 text-green-400" : "bg-green-50 border-green-100 text-green-700") :
                toast.type === 'error' ? (theme === 'dark' ? "bg-red-500/10 border-red-500/20 text-red-400" : "bg-red-50 border-red-100 text-red-700") :
                (theme === 'dark' ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400" : "bg-indigo-50 border-indigo-100 text-indigo-700")
              )}
            >
              {toast.type === 'success' && <Check className="w-5 h-5 shrink-0" />}
              {toast.type === 'error' && <AlertCircle className="w-5 h-5 shrink-0" />}
              {toast.type === 'info' && <HelpCircle className="w-5 h-5 shrink-0" />}
              <span className="text-sm font-medium">{toast.message}</span>
              <button 
                onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
                className="ml-auto opacity-50 hover:opacity-100 transition-opacity"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* System Confirmation Dialog */}
      <AnimatePresence>
        {confirmation.isOpen && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmation(prev => ({ ...prev, isOpen: false }))}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className={cn(
                "relative w-full max-w-sm rounded-3xl p-8 border shadow-2xl overflow-hidden",
                theme === 'dark' ? "bg-[#0f172a] border-white/10" :
                theme === 'light' ? "bg-white border-gray-200" :
                "bg-black border-[#0f0]"
              )}
            >
              {/* Geometric Decoration */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-full blur-3xl -mr-10 -mt-10" />
              
              <div className="relative z-10">
                <div className={cn(
                  "w-12 h-12 rounded-2xl flex items-center justify-center mb-6",
                  confirmation.isDestructive 
                    ? "bg-red-500/10 text-red-500" 
                    : (theme === 'high-contrast' ? "bg-[#0f0]/10 text-[#0f0]" : "bg-indigo-500/10 text-indigo-500")
                )}>
                  {confirmation.isDestructive ? <Trash2 className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
                </div>
                
                <h3 className={cn(
                  "text-xl font-bold mb-2 tracking-tight",
                  theme === 'dark' ? "text-white" :
                  theme === 'light' ? "text-gray-900" :
                  "text-[#0f0]"
                )}>{confirmation.title}</h3>
                
                <p className={cn(
                  "text-sm mb-8 leading-relaxed",
                  theme === 'dark' ? "text-gray-400" :
                  theme === 'light' ? "text-gray-600" :
                  "text-[#0f0]/70"
                )}>{confirmation.message}</p>
                
                <div className="flex gap-3">
                  <button
                    onClick={() => setConfirmation(prev => ({ ...prev, isOpen: false }))}
                    className={cn(
                      "flex-1 py-3 px-4 rounded-xl text-sm font-medium transition-all",
                      theme === 'dark' ? "bg-white/5 hover:bg-white/10 text-white" :
                      theme === 'light' ? "bg-gray-100 hover:bg-gray-200 text-gray-900" :
                      "bg-black border border-[#0f0] text-[#0f0]"
                    )}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      confirmation.onConfirm();
                      setConfirmation(prev => ({ ...prev, isOpen: false }));
                    }}
                    className={cn(
                      "flex-1 py-3 px-4 rounded-xl text-sm font-bold transition-all shadow-lg",
                      confirmation.isDestructive
                        ? "bg-red-600 hover:bg-red-700 text-white shadow-red-600/20"
                        : (theme === 'high-contrast' ? "bg-[#0f0] text-black" : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20")
                    )}
                  >
                    {confirmation.confirmText || 'Confirm'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* System Prompt Dialog (Input) */}
      <AnimatePresence>
        {inputModal.isOpen && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInputModal(prev => ({ ...prev, isOpen: false }))}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className={cn(
                "relative w-full max-w-sm rounded-3xl p-8 border shadow-2xl overflow-hidden",
                theme === 'dark' ? "bg-[#0f172a] border-white/10" :
                theme === 'light' ? "bg-white border-gray-200" :
                "bg-black border-[#0f0]"
              )}
            >
              <div className="relative z-10">
                <h3 className={cn(
                  "text-xl font-bold mb-6 tracking-tight",
                  theme === 'dark' ? "text-white" :
                  theme === 'light' ? "text-gray-900" :
                  "text-[#0f0]"
                )}>{inputModal.title}</h3>
                
                <div className="mb-6">
                  <label className="block text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">{inputModal.label}</label>
                  <input
                    autoFocus
                    type="text"
                    defaultValue={inputModal.defaultValue}
                    id="modal-input-field"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const val = (e.target as HTMLInputElement).value;
                        inputModal.onSelection(val);
                        setInputModal(prev => ({ ...prev, isOpen: false }));
                      }
                    }}
                    className={cn(
                      "w-full px-4 py-3 rounded-xl border focus:ring-2 outline-none transition-all",
                      theme === 'dark' ? "bg-white/5 border-white/10 text-white focus:ring-indigo-500/50" :
                      theme === 'light' ? "bg-gray-50 border-gray-200 text-gray-900 focus:ring-indigo-500/50" :
                      "bg-black border-[#0f0] text-[#0f0] focus:ring-[#0f0]/50"
                    )}
                  />
                </div>
                
                <div className="flex gap-3">
                  <button
                    onClick={() => setInputModal(prev => ({ ...prev, isOpen: false }))}
                    className={cn(
                      "flex-1 py-3 px-4 rounded-xl text-sm font-medium transition-all",
                      theme === 'dark' ? "bg-white/5 hover:bg-white/10 text-white" :
                      theme === 'light' ? "bg-gray-100 hover:bg-gray-200 text-gray-900" :
                      "bg-black border border-[#0f0] text-[#0f0]"
                    )}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      const val = (document.getElementById('modal-input-field') as HTMLInputElement)?.value;
                      inputModal.onSelection(val);
                      setInputModal(prev => ({ ...prev, isOpen: false }));
                    }}
                    className={cn(
                      "flex-1 py-3 px-4 rounded-xl text-sm font-bold transition-all shadow-lg",
                      theme === 'high-contrast' ? "bg-[#0f0] text-black" : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20"
                    )}
                  >
                    Save
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </AnimatePresence>
    </div>
  );
}
