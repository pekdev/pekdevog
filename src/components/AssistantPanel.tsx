import { useState, useRef, useEffect } from 'react';
import { MessageCircle, Send, Bot, X } from 'lucide-react';
import { IMAGE_MAP, type AppView } from '../types.ts';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface AssistantPanelProps {
  aiAvailable: boolean;
  onNavigate: (view: AppView) => void;
  onClose: () => void;
  waNumber: string;
}

const QUICK_QUESTIONS = [
  "Qu'est-ce que PEKDEV ?",
  'Quels sont vos services ?',
  'Qui sont les membres ?',
  'Comment demander un devis ?',
];

export function AssistantPanel({
  aiAvailable,
  onNavigate,
  onClose,
  waNumber,
}: AssistantPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: "Bonjour, je suis l'assistant intelligent de PEKDEV. Comment puis-je vous aider ?",
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'ai' | 'faq'>(aiAvailable ? 'ai' : 'faq');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMode(aiAvailable ? 'ai' : 'faq');
  }, [aiAvailable]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    const nextHistory = [...messages, { role: 'user' as const, text: trimmed }];
    const assistantIndex = nextHistory.length;
    setMessages([...nextHistory, { role: 'assistant', text: '' }]);
    setInput('');
    setLoading(true);
    try {
      const res = await fetch('/api/assistant/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          history: nextHistory.slice(-6),
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        setMessages((prev) => {
          const copy = [...prev];
          copy[assistantIndex] = {
            role: 'assistant',
            text: errData.error || 'Une erreur est survenue. Contactez-nous via WhatsApp.',
          };
          return copy;
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const line = rawEvent.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6)) as {
            type?: string;
            text?: string;
            mode?: 'ai' | 'faq';
            error?: string;
          };

          if (payload.type === 'delta' && payload.text) {
            fullText += payload.text;
            setMessages((prev) => {
              const copy = [...prev];
              copy[assistantIndex] = { role: 'assistant', text: fullText };
              return copy;
            });
          } else if (
            payload.type === 'done' &&
            (payload.mode === 'ai' || payload.mode === 'faq')
          ) {
            setMode(payload.mode);
          } else if (payload.type === 'error') {
            setMessages((prev) => {
              const copy = [...prev];
              copy[assistantIndex] = {
                role: 'assistant',
                text: payload.error || 'Une erreur est survenue. Contactez-nous via WhatsApp.',
              };
              return copy;
            });
          }
        }
      }

      if (!fullText) {
        setMessages((prev) => {
          const copy = [...prev];
          if (!copy[assistantIndex]?.text) {
            copy[assistantIndex] = {
              role: 'assistant',
              text: "Aucune réponse reçue. Réessayez ou contactez-nous via WhatsApp.",
            };
          }
          return copy;
        });
      }
    } catch {
      setMessages((prev) => {
        const copy = [...prev];
        copy[assistantIndex] = {
          role: 'assistant',
          text: 'Connexion interrompue. Vous pouvez nous joindre via WhatsApp ou la page Devis.',
        };
        return copy;
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="PEKDEV AI Assistant"
      className="no-print fixed z-40 bottom-[188px] right-3 left-3 sm:left-auto sm:right-4 lg:bottom-[152px] lg:right-5 sm:w-[390px] h-[min(460px,calc(100dvh-204px))] lg:h-[min(520px,calc(100dvh-172px))] flex flex-col rounded-[24px] overflow-hidden bg-gradient-to-br from-[#062b55] via-[#0b3c73] to-[#082d59] text-white border border-white/15 shadow-2xl"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-black/20 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-white p-1 flex items-center justify-center shrink-0">
            <img
              src={IMAGE_MAP.logo}
              alt="PEKDEV AI"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight flex items-center gap-1.5 truncate">
              <Bot className="h-3.5 w-3.5 text-[#ff9d2e] shrink-0" />
              <span className="truncate">
                PEKDEV <span className="text-[#ff9d2e]">AI</span>
              </span>
            </div>
            <div className="text-[10px] text-slate-300 truncate">
              {mode === 'ai' ? 'Assistant rapide · En ligne' : 'Mode FAQ rapide'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer l'assistant"
          className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 p-4 space-y-2.5 overflow-y-auto"
      >
        {messages.map((m, idx) =>
          m.text ? (
            <div
              key={idx}
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                m.role === 'user'
                  ? 'ml-auto bg-[#ff7a00] text-white rounded-br-sm font-medium'
                  : 'mr-auto bg-white/10 border border-white/10 text-slate-100 rounded-bl-sm'
              }`}
            >
              {m.text}
            </div>
          ) : null,
        )}
        {loading && !messages[messages.length - 1]?.text && (
          <div className="mr-auto bg-white/10 border border-white/10 rounded-2xl rounded-bl-sm px-3.5 py-2 text-xs text-slate-200">
            Rédaction…
          </div>
        )}
      </div>

      {/* Quick chips + shortcuts */}
      <div className="px-3.5 pb-2 pt-1 border-t border-white/10 space-y-2 shrink-0">
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => ask(q)}
              disabled={loading}
              className="rounded-lg px-2.5 py-1 text-[11px] font-medium bg-white/8 hover:bg-[#ff7a00]/30 border border-white/10 text-slate-100 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              onNavigate('quote');
              onClose();
            }}
            className="flex-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 font-semibold transition-colors whitespace-nowrap"
          >
            Demander un devis
          </button>
          <a
            href={`https://wa.me/${waNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-[#25D366] hover:bg-[#1ebe5a] px-2.5 py-1.5 text-white font-semibold flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="h-3 w-3" />
            <span>WhatsApp</span>
          </a>
        </div>
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="p-3 bg-black/15 border-t border-white/10 flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Écrivez votre question…"
          className="flex-1 min-w-0 rounded-xl bg-white/15 border border-white/20 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-300 focus:outline-none focus:border-[#ff7a00] focus:ring-2 focus:ring-[#ff7a00]/30"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Envoyer"
          className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-50 text-white flex items-center justify-center transition-colors shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
