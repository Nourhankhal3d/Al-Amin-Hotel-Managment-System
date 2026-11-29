import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { useLanguage } from '../../../core/i18n/useLanguage';
import { formatClock, formatNumber } from '../../../utils/format';
import { ASSISTANT_I18N, CHAT_PROMPTS, QUESTION_MAX_LENGTH } from '../constants/aiAssistant.constants';
import type { ChatMessage } from '../types/aiAssistant.types';
import { dayLabel } from '../utils/assistantDisplay';
import './ChatPanel.css';

interface ChatPanelProps {
  messages: ChatMessage[];
  /** The question being sent: shown right away, with "typing" under it */
  pendingQuestion: string | null;
  isLoading: boolean;
  onSend: (question: string) => void;
}

/** Detects if a text string contains Arabic characters */
function isArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

/** Safely parses bold (**...**) and italic (*...*) without dangerouslySetInnerHTML */
function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*.*?\*\*|\*.*?\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      parts.push(<strong key={match.index}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      parts.push(<em key={match.index}>{token.slice(1, -1)}</em>);
    } else {
      parts.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : [text];
}

/** Safely formats Markdown blocks (headings, lists, dividers, paragraphs) into React elements */
function renderFormattedContent(content: string): React.ReactNode {
  if (!content) return null;
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let currentList: React.ReactNode[] = [];

  function flushList() {
    if (currentList.length > 0) {
      elements.push(
        <ul key={`ul-${elements.length}`} className="ai-chat__list">
          {currentList}
        </ul>
      );
      currentList = [];
    }
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();

    if (!line) {
      flushList();
      return;
    }

    // Horizontal rules (--- or ***)
    if (/^[-*_]{3,}$/.test(line)) {
      flushList();
      elements.push(<hr key={`hr-${index}`} className="ai-chat__divider" />);
      return;
    }

    // Headings (###, ##, #)
    if (/^#{1,6}\s+/.test(line)) {
      flushList();
      const headingText = line.replace(/^#{1,6}\s+/, '');
      elements.push(
        <h4 key={`h-${index}`} className="ai-chat__heading">
          {renderInlineMarkdown(headingText)}
        </h4>
      );
      return;
    }

    // List items (*, -, •, or 1.)
    const bulletMatch = line.match(/^([*\-•]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      const itemText = bulletMatch[2];
      currentList.push(
        <li key={`li-${index}`} className="ai-chat__list-item">
          {renderInlineMarkdown(itemText)}
        </li>
      );
      return;
    }

    // Regular paragraph
    flushList();
    elements.push(
      <p key={`p-${index}`} className="ai-chat__paragraph">
        {renderInlineMarkdown(line)}
      </p>
    );
  });

  flushList();

  return elements;
}

export function ChatPanel({ messages, pendingQuestion, isLoading, onSend }: ChatPanelProps) {
  const { language, t: translate } = useLanguage();
  const t = useCallback((key: string) => translate(`${ASSISTANT_I18N}.${key}`), [translate]);
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const isSending = pendingQuestion !== null;
  // Same arrow as the design in both languages
  const SendIcon = ChevronRight;
  const tooLong = draft.trim().length > QUESTION_MAX_LENGTH;

  // Keep the newest message in view
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, pendingQuestion]);

  function send(text: string) {
    const question = text.trim();
    if (!question || isSending || question.length > QUESTION_MAX_LENGTH) return;
    onSend(question);
    setDraft('');
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    send(draft);
  }

  // Enter sends, Shift+Enter starts a new line
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(draft);
    }
  }

  const firstAt = messages[0]?.createdAt ?? (isSending ? new Date().toISOString() : null);

  return (
    <section className="ai-chat" aria-label={t('chatTitle')}>
      <header className="ai-chat__header">
        <span className="ai-chat__avatar" aria-hidden="true"><Search /></span>
        <div>
          <h2>{t('chatTitle')}</h2>
          <span className="ai-chat__status"><span aria-hidden="true" />{t('ready')}</span>
        </div>
      </header>

      <div className="ai-chat__messages" ref={listRef} aria-live="polite" aria-busy={isSending || isLoading}>
        {isLoading ? (
          <p className="ai-chat__placeholder">{t('loadingConversation')}</p>
        ) : messages.length === 0 && !isSending ? (
          <div className="ai-chat__welcome">
            <strong>{t('welcomeTitle')}</strong>
            <p>{t('welcomeText')}</p>
          </div>
        ) : (
          <>
            {firstAt && (
              <span className="ai-chat__day">
                {dayLabel(firstAt, t, language)} · {formatClock(new Date(firstAt), language)}
              </span>
            )}
            {messages.map((message) => {
              const msgIsAr = isArabic(message.content);
              return message.role === 'USER' ? (
                <div key={message.id} className="ai-chat__bubble" dir={msgIsAr ? 'rtl' : 'ltr'}>
                  <div className="ai-chat__bubble-content">
                    {renderFormattedContent(message.content)}
                  </div>
                  <time dateTime={message.createdAt}>{formatClock(new Date(message.createdAt), language)}</time>
                </div>
              ) : (
                <article key={message.id} className="ai-chat__answer" dir={msgIsAr ? 'rtl' : 'ltr'}>
                  <h3><Search aria-hidden="true" />{t('chatTitle')}</h3>
                  <div className="ai-chat__answer-content">
                    {renderFormattedContent(message.content)}
                  </div>
                  <time dateTime={message.createdAt}>{formatClock(new Date(message.createdAt), language)}</time>
                </article>
              );
            })}
            {isSending && (
              <>
                <div className="ai-chat__bubble" dir={pendingQuestion && isArabic(pendingQuestion) ? 'rtl' : 'ltr'}>
                  <div className="ai-chat__bubble-content">
                    {renderFormattedContent(pendingQuestion)}
                  </div>
                </div>
                <article className="ai-chat__answer ai-chat__answer--typing" dir={language === 'ar' ? 'rtl' : 'ltr'}>
                  <h3><Search aria-hidden="true" />{t('chatTitle')}</h3>
                  <p className="ai-chat__typing">
                    <span className="ai-chat__dots" aria-hidden="true"><span /><span /><span /></span>
                    {t('thinking')}
                  </p>
                </article>
              </>
            )}
          </>
        )}
      </div>

      <div className="ai-chat__composer">
        <div className="ai-chat__prompts">
          {CHAT_PROMPTS.map((prompt) => (
            <button key={prompt} type="button" className="ai-chat__prompt" disabled={isSending} onClick={() => send(t(`prompts.${prompt}`))}>
              {t(`prompts.${prompt}`)}
            </button>
          ))}
        </div>
        <form className="ai-chat__form" onSubmit={handleSubmit}>
          <label className="ai-chat__input">
            <span className="ai-chat__sr">{t('inputLabel')}</span>
            <textarea
              rows={1}
              value={draft}
              placeholder={t('inputPlaceholder')}
              maxLength={QUESTION_MAX_LENGTH + 50}
              aria-invalid={tooLong || undefined}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
            />
          </label>
          <button type="submit" className="ai-chat__send" disabled={isSending || !draft.trim() || tooLong} aria-label={t('send')}>
            <SendIcon aria-hidden="true" />
          </button>
        </form>
        {tooLong && (
          <span className="ai-chat__error" role="alert">
            {t('errors.tooLong').replace('{max}', formatNumber(QUESTION_MAX_LENGTH, language))}
          </span>
        )}
      </div>
    </section>
  );
}
