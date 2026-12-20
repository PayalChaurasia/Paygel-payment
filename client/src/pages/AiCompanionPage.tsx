import React, { useState } from 'react';
import { Bot, Mic, MicOff, Send, ShieldCheck, Volume2, Wrench } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import type { SupportedLang } from '../types';

interface SupportingCalc {
  label: string;
  value: string;
  formula: string;
  kind: 'FACT' | 'PREDICTION';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: 'gemini' | 'deterministic_fallback';
  fallbackReason?: string;
  toolsUsed?: Array<{ tool: string; summary: string }>;
  supportingCalculations?: SupportingCalc[];
  privacyNotice?: string;
}

const STARTER_PROMPTS: Record<SupportedLang, string[]> = {
  en: [
    'Analyse my financial activity and tell me what I should be careful about this week.',
    'Where did most of my money go this month?',
    'Which refunds are still pending?',
    'Can I afford a ₹5,000 purchase based on my upcoming expenses?',
    'What should I check before paying this unknown merchant?',
  ],
  hi: [
    'इस सप्ताह मेरी वित्तीय गतिविधि का विश्लेषण करें और बताएं कि मुझे किस बात से सावधान रहना चाहिए।',
    'इस महीने मेरा सबसे ज़्यादा पैसा कहाँ खर्च हुआ?',
    'कौन से रिफंड अभी भी लंबित हैं?',
    'क्या मैं अपने आने वाले खर्चों के हिसाब से ₹5,000 की खरीद कर सकता हूँ?',
  ],
  mr: [
    'या आठवड्यातील माझ्या आर्थिक व्यवहारांचे विश्लेषण करा आणि मी कशाबद्दल सावध राहावे ते सांगा.',
    'या महिन्यात माझे पैसे कुठे खर्च झाले?',
    'कोणते रिफंड अजून प्रलंबित आहेत?',
    'माझ्या आगामी खर्चाचा विचार करता मी ₹5,000 ची खरेदी करू शकतो का?',
  ],
};

export function AiCompanionPage() {
  const { lang, setLang, t } = useLanguage();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        lang === 'hi'
          ? 'नमस्ते! मैं Paygle AI Companion हूँ। मैं आपके वास्तविक लेनदेन, जोखिम अलर्ट, लंबित रिफंड और आगामी बिलों की जाँच करके उत्तर देता हूँ।'
          : lang === 'mr'
            ? 'नमस्कार! मी Paygle AI Companion आहे. मी तुमच्या प्रत्यक्ष व्यवहारांची, जोखीम इशाऱ्यांची आणि प्रलंबित रिफंडची माहिती तपासून उत्तरे देतो.'
            : 'Hello! I am Paygle AI Companion. I query your verified transaction ledger, Shield alerts, pending refunds, and upcoming obligations before answering—never fabricating numbers.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);

  const speechRecognitionSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN';
    window.speechSynthesis.speak(utterance);
  };

  const startVoiceInput = () => {
    if (!speechRecognitionSupported) return;
    const SpeechRec =
      (window as unknown as Record<string, new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void }>).SpeechRecognition ||
      (window as unknown as Record<string, new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void }>).webkitSpeechRecognition;

    const recognition = new SpeechRec();
    recognition.lang = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN';
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      if (transcript) setInput(transcript);
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const sendQuery = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{
        reply: string;
        mode: 'gemini' | 'deterministic_fallback';
        fallbackReason?: string;
        toolsUsed: Array<{ tool: string; summary: string }>;
        supportingCalculations?: SupportingCalc[];
        privacyNotice: string;
      }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed, language: lang }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          mode: res.mode,
          fallbackReason: res.fallbackReason,
          toolsUsed: res.toolsUsed,
          supportingCalculations: res.supportingCalculations,
          privacyNotice: res.privacyNotice,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach Paygle AI service.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{t('askAiTitle')}</h1>
          <p className="text-xs text-slate-500">
            Tool-grounded intelligence with PII redaction, prompt-injection isolation, and EN/HI/MR support.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1">
          {(['en', 'hi', 'mr'] as SupportedLang[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`rounded px-3 py-1 text-xs font-medium ${
                lang === code ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {code === 'en' ? 'English' : code === 'hi' ? 'हिन्दी' : 'मराठी'}
            </button>
          ))}
        </div>
      </div>

      {/* Starter Prompt Chips */}
      <div className="flex flex-wrap gap-2">
        {STARTER_PROMPTS[lang].map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => sendQuery(prompt)}
            className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-emerald-600 hover:text-emerald-700 text-left"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Container */}
      <div className="rounded-lg border border-slate-200 bg-white flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-2xl rounded-lg px-4 py-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#0B1220] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-700">
                    <span className="flex items-center gap-1">
                      <Bot className="h-3.5 w-3.5" /> Paygle AI
                      {m.mode && (
                        <span className="ml-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200">
                          {m.mode === 'gemini' ? 'Gemini Tool-Calling' : 'Local Deterministic Engine'}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakText(m.text)}
                      className="text-slate-500 hover:text-slate-900"
                      title="Read aloud"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="whitespace-pre-wrap">{m.text}</div>

                {m.supportingCalculations && m.supportingCalculations.length > 0 && (
                  <div className="mt-3 rounded-md border border-slate-200 bg-white p-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Supporting Ledger Data & Calculations
                    </div>
                    <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                      {m.supportingCalculations.map((calc, idx) => (
                        <div key={idx} className="rounded bg-slate-50 px-2 py-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-slate-800">{calc.label}</span>
                            <span
                              className={`rounded px-1 py-0.5 text-[9px] font-semibold ${
                                calc.kind === 'PREDICTION'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {calc.kind === 'PREDICTION' ? 'Estimate' : 'Fact'}
                            </span>
                          </div>
                          <div className="font-bold tabular-nums text-slate-900">{calc.value}</div>
                          <div className="text-[10px] text-slate-500">{calc.formula}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {m.toolsUsed && m.toolsUsed.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-200 pt-2">
                    {m.toolsUsed.map((tool, i) => (
                      <span
                        key={i}
                        title={tool.summary}
                        className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200"
                      >
                        <Wrench className="h-2.5 w-2.5 text-emerald-600" />
                        {tool.tool}
                      </span>
                    ))}
                  </div>
                )}

                {m.fallbackReason && (
                  <div className="mt-1.5 text-[10px] text-amber-700">{m.fallbackReason}</div>
                )}

                {m.privacyNotice && (
                  <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-500">
                    <ShieldCheck className="h-3 w-3 text-emerald-600 shrink-0" />
                    <span>{m.privacyNotice}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="text-xs text-slate-500 animate-pulse">
              Querying verified transaction tools and preparing answer...
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuery(input);
          }}
          className="border-t border-slate-200 p-3 flex items-center gap-2"
        >
          {speechRecognitionSupported && (
            <button
              type="button"
              onClick={startVoiceInput}
              className={`rounded-md border p-2 ${
                listening
                  ? 'border-red-300 bg-red-50 text-red-600'
                  : 'border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
              title="Voice input"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your spending, risk alerts, pending refunds, or affordability..."
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" /> Send
          </button>
        </form>
      </div>
    </div>
  );
}
