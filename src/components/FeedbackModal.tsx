import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Star, Send, Loader2, MessageSquare, Mail, User } from 'lucide-react';
import { db, auth } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';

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
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme?: 'dark' | 'light' | 'high-contrast';
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose, theme = 'dark' }) => {
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [message, setMessage] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) {
      setError('Please provide a rating');
      return;
    }
    if (!message.trim()) {
      setError('Please provide a message');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const feedbackData = {
      message,
      rating,
      contactInfo: contactInfo.trim() || null,
      userId: auth.currentUser?.uid || null,
      createdAt: serverTimestamp(),
    };

    try {
      await addDoc(collection(db, 'feedback'), feedbackData);
      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        setRating(0);
        setMessage('');
        setContactInfo('');
        onClose();
      }, 2000);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'feedback');
    } finally {
      setIsSubmitting(false);
    }
  };

  const colors = {
    dark: {
      bg: 'bg-[#0f172a]',
      card: 'bg-white/5 border-white/10',
      text: 'text-white',
      muted: 'text-gray-400',
      input: 'bg-white/5 border-white/10 text-white focus:border-indigo-500',
    },
    light: {
      bg: 'bg-white',
      card: 'bg-gray-50 border-gray-200',
      text: 'text-gray-900',
      muted: 'text-gray-500',
      input: 'bg-white border-gray-200 text-gray-900 focus:border-indigo-500',
    },
    'high-contrast': {
      bg: 'bg-black',
      card: 'bg-black border-[#0f0]',
      text: 'text-[#0f0]',
      muted: 'text-[#0f0]/60',
      input: 'bg-black border-[#0f0] text-[#0f0] focus:border-[#0f0]',
    }
  };

  const activeColors = colors[theme];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className={`relative w-full max-w-lg rounded-3xl border shadow-2xl p-6 sm:p-8 ${activeColors.bg} ${activeColors.card}`}
          >
            <button
              onClick={onClose}
              className={`absolute top-6 right-6 p-2 rounded-full hover:bg-white/10 transition-colors ${activeColors.muted}`}
            >
              <X className="w-5 h-5" />
            </button>

            {isSuccess ? (
              <div className="text-center py-8 space-y-4">
                <div className="w-16 h-16 bg-green-500/20 text-green-500 rounded-full flex items-center justify-center mx-auto">
                  <Star className="w-8 h-8 fill-current" />
                </div>
                <h2 className={`text-2xl font-black italic uppercase tracking-tighter ${activeColors.text}`}>
                  Feedback Submitted!
                </h2>
                <p className={`${activeColors.muted} text-sm`}>
                  Thank you for helping us build the future of architecture.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <h2 className={`text-2xl font-black italic uppercase tracking-tighter mb-2 ${activeColors.text}`}>
                    Architectural Feedback
                  </h2>
                  <p className={`${activeColors.muted} text-sm leading-relaxed mb-6`}>
                    Your insights help refine our AI architectural engine. We'd love to hear your thoughts.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className={`text-[10px] uppercase font-bold tracking-widest mb-3 block ${activeColors.muted}`}>
                      Overall Experience
                    </label>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setHoveredRating(star)}
                          onMouseLeave={() => setHoveredRating(0)}
                          onClick={() => setRating(star)}
                          className="transition-transform active:scale-95"
                        >
                          <Star
                            className={`w-8 h-8 transition-colors ${
                              (hoveredRating || rating) >= star
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-gray-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className={`text-[10px] uppercase font-bold tracking-widest block ${activeColors.muted}`}>
                      Your Message
                    </label>
                    <div className="relative">
                      <MessageSquare className={`absolute left-4 top-4 w-4 h-4 ${activeColors.muted}`} />
                      <textarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="What can we improve? What do you love?"
                        className={`w-full pl-11 pr-4 py-3 rounded-2xl border text-sm min-h-[120px] transition-all outline-none resize-none ${activeColors.input}`}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className={`text-[10px] uppercase font-bold tracking-widest block ${activeColors.muted}`}>
                      Contact Details (Optional)
                    </label>
                    <div className="relative">
                      <Mail className={`absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 ${activeColors.muted}`} />
                      <input
                        type="text"
                        value={contactInfo}
                        onChange={(e) => setContactInfo(e.target.value)}
                        placeholder="email@example.com"
                        className={`w-full pl-11 pr-4 py-3 rounded-2xl border text-sm transition-all outline-none ${activeColors.input}`}
                      />
                    </div>
                  </div>
                </div>

                {error && (
                  <p className="text-red-500 text-xs font-bold bg-red-500/10 p-3 rounded-xl border border-red-500/20">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 bg-indigo-500 hover:bg-indigo-600 text-white rounded-2xl font-black uppercase tracking-widest italic transition-all flex items-center justify-center gap-2 group disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <Send className="w-4 h-4 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                      Transmit Feedback
                    </>
                  )}
                </button>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
