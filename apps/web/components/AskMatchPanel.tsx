'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Loader2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ApiError, askMatchApi } from '@/lib/api';

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SAMPLE_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'What is the current run rate?',
  'Who has taken the most wickets?',
  'What happened in the last ball?',
];

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Voice capabilities
  const [speechSupported, setSpeechSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    setTtsSupported('speechSynthesis' in window);
  }, []);

  async function submitQuestion(qText: string) {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await askMatchApi(matchId, trimmed);
      setAnswer(res.answer);
      if (ttsSupported && typeof window !== 'undefined') {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(res.answer);
        utter.onstart = () => setSpeaking(true);
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utter);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to reach Ask the Match AI.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  function handleStartVoice() {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceStatus('Voice recognition is not supported in this browser.');
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    setVoiceStatus(null);
    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (transcript) {
        setQuestion(transcript);
        setVoiceStatus(`Heard: "${transcript}"`);
        void submitQuestion(transcript);
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed') {
        setVoiceStatus('Microphone permission denied. Please use text input.');
      } else {
        setVoiceStatus(`Voice input error: ${ev.error}`);
      }
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  function handleStopSpeaking() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
  }

  return (
    <section className="rounded-[12px] border border-[#E2E6DF] bg-white shadow-subtle overflow-hidden flex flex-col">
      <div className="flex items-center justify-between border-b border-[#E2E6DF] bg-[#EEF1EB] px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-[#176B45]" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#17241D]">
            Ask the Match AI
          </h3>
        </div>
        <span className="text-[11px] font-medium text-[#66736A]">
          PostgreSQL-Grounded
        </span>
      </div>

      <div className="p-4 space-y-3 flex-1">
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuestion(q);
                void submitQuestion(q);
              }}
              className="rounded-[6px] border border-[#E2E6DF] bg-[#F5F5EF] px-2.5 py-1 text-[11px] font-medium text-[#202820] hover:bg-[#EEF1EB] transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
          <input
            id="ask-match-input"
            name="question"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder="Ask about score, top scorer, run rate, sixes..."
            aria-label="Ask the Match question"
            className="flex-1 rounded-[8px] border border-[#E2E6DF] px-3 py-2 text-xs text-[#202820] focus:border-[#176B45] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleStartVoice}
            disabled={!speechSupported}
            title={
              speechSupported
                ? 'Ask by voice'
                : 'Voice input unsupported in this browser'
            }
            aria-label="Ask by voice"
            className={`inline-flex items-center justify-center rounded-[8px] border px-2.5 py-2 text-xs font-semibold transition-colors ${
              listening
                ? 'border-[#E5484D] bg-[#E5484D] text-white'
                : 'border-[#E2E6DF] bg-[#F5F5EF] text-[#17241D] hover:bg-[#EEF1EB] disabled:opacity-50'
            }`}
          >
            {listening ? (
              <MicOff className="h-3.5 w-3.5" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="submit"
            disabled={loading || !question.trim()}
            aria-label="Submit match question"
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#176B45] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17241D] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Ask
          </button>
        </form>

        {voiceStatus && (
          <p className="text-[11px] text-[#66736A]">{voiceStatus}</p>
        )}

        {error && (
          <p role="alert" className="text-xs text-[#E5484D]">
            {error}
          </p>
        )}

        {answer && (
          <div className="rounded-[8px] border border-[#176B45]/30 bg-[#F5F5EF] p-3 text-xs text-[#202820] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#176B45] uppercase tracking-wider text-[10px]">
                Verified Match Answer
              </span>
              {ttsSupported && (
                <button
                  type="button"
                  onClick={() =>
                    speaking
                      ? handleStopSpeaking()
                      : (() => {
                          const u = new SpeechSynthesisUtterance(answer);
                          u.onstart = () => setSpeaking(true);
                          u.onend = () => setSpeaking(false);
                          window.speechSynthesis.speak(u);
                        })()
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#17241D] hover:text-[#176B45]"
                >
                  {speaking ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-[#E5484D]" />
                      Stop Speaking
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      Read Aloud
                    </>
                  )}
                </button>
              )}
            </div>
            <p className="leading-relaxed">{answer}</p>
          </div>
        )}
      </div>
    </section>
  );
}
