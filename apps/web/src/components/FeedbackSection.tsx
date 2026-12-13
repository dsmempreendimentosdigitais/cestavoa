'use client';

import { useEffect, useState } from 'react';
import type { AccountStatus, UpgradeModalTheme } from './UpgradeModal';

interface PublicReview {
  id: string;
  authorName: string | null;
  rating: number;
  comment: string | null;
  createdAt: string;
}

interface FeedbackSectionProps {
  theme: UpgradeModalTheme;
  tableHeadBg: string;
  apiBase: string;
  accountStatus: AccountStatus;
  savedEmail: string | null;
  buildAuthHeaders: () => Record<string, string>;
  onRequireLogin: () => void;
}

export function FeedbackSection({
  theme,
  tableHeadBg,
  apiBase,
  accountStatus,
  savedEmail,
  buildAuthHeaders,
  onRequireLogin,
}: FeedbackSectionProps) {
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);

  const [rating, setRating] = useState(5);
  const [authorName, setAuthorName] = useState('');
  const [comment, setComment] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);
  const [reviewErr, setReviewErr] = useState<string | null>(null);
  const [submittedGoodReview, setSubmittedGoodReview] = useState(false);

  const [supportName, setSupportName] = useState('');
  const [supportEmail, setSupportEmail] = useState(savedEmail ?? accountStatus.email ?? '');
  const [supportCategory, setSupportCategory] = useState<'duvida' | 'sugestao' | 'reclamacao'>(
    'duvida'
  );
  const [supportMessage, setSupportMessage] = useState('');
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportFeedback, setSupportFeedback] = useState<string | null>(null);
  const [supportErr, setSupportErr] = useState<string | null>(null);

  const googleReviewUrl = process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL ?? '';

  useEffect(() => {
    if (accountStatus.email && !supportEmail) {
      setSupportEmail(accountStatus.email);
    } else if (savedEmail && !supportEmail) {
      setSupportEmail(savedEmail);
    }
  }, [accountStatus.email, savedEmail, supportEmail]);

  useEffect(() => {
    fetch(`${apiBase}/v1/reviews`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { averageRating?: number; total?: number; reviews?: PublicReview[] } | null) => {
        if (!data) return;
        setAverageRating(data.averageRating ?? 0);
        setTotalReviews(data.total ?? 0);
        setReviews(data.reviews ?? []);
      })
      .catch(() => undefined);
  }, [apiBase]);

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewLoading(true);
    setReviewErr(null);
    setReviewMsg(null);
    try {
      const res = await fetch(`${apiBase}/v1/reviews`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          rating,
          authorName: authorName.trim() || undefined,
          comment: comment.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        review?: PublicReview;
        error?: string;
      };
      if (!res.ok || !data.review) {
        setReviewErr(data.error ?? 'Não foi possível enviar sua avaliação agora.');
        return;
      }
      setReviews((prev) => [data.review!, ...prev]);
      const nextTotal = totalReviews + 1;
      const nextAvg =
        totalReviews > 0
          ? Math.round(((averageRating * totalReviews + rating) / nextTotal) * 10) / 10
          : rating;
      setTotalReviews(nextTotal);
      setAverageRating(nextAvg);
      setComment('');
      setReviewMsg('Obrigado! Sua avaliação foi publicada.');
      if (rating >= 4) setSubmittedGoodReview(true);
    } catch {
      setReviewErr('Erro de conexão ao enviar avaliação.');
    } finally {
      setReviewLoading(false);
    }
  }

  async function handleSubmitSupport(e: React.FormEvent) {
    e.preventDefault();
    setSupportLoading(true);
    setSupportErr(null);
    setSupportFeedback(null);
    try {
      const res = await fetch(`${apiBase}/v1/support`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          name: supportName.trim() || undefined,
          email: supportEmail.trim(),
          category: supportCategory,
          message: supportMessage.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setSupportErr(data.error ?? 'Verifique seu e-mail e escreva pelo menos 5 caracteres.');
        return;
      }
      setSupportMessage('');
      setSupportFeedback(
        data.message ??
          'Mensagem recebida! Responderemos pelo e-mail cestavoa@gmail.com.'
      );
    } catch {
      setSupportErr('Sem conexão com a API agora. Você também pode escrever para cestavoa@gmail.com.');
    } finally {
      setSupportLoading(false);
    }
  }

  return (
    <section id="avaliar" className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
      {/* Avaliações dos usuários */}
      <div className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${theme.border} ${theme.cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${theme.heroPill}`}>
              Avaliações
            </span>
            <h2 className="text-base font-extrabold mt-1">O que acham do Cestavoa</h2>
          </div>
          {totalReviews > 0 && (
            <div className={`px-3 py-1 rounded-xl text-xs font-bold ${tableHeadBg}`}>
              ★ {averageRating.toFixed(1)} ({totalReviews})
            </div>
          )}
        </div>

        {accountStatus.authenticated ? (
          <form onSubmit={handleSubmitReview} className={`rounded-xl border p-3 space-y-2.5 ${theme.border}`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold">Sua nota:</span>
              <div className="flex items-center gap-1" role="group" aria-label="Nota em estrelas">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`${star} estrelas`}
                    className={`text-lg leading-none cursor-pointer transition ${
                      star <= rating ? 'text-[#F59E0B]' : 'opacity-30'
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Seu nome ou bairro (opcional, ex.: Ana • Buritis)"
              className={`w-full rounded-xl border px-3 py-1.5 text-xs ${theme.inputBg}`}
            />
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Conte quanto economizou ou o que achou..."
              className={`w-full rounded-xl border p-2.5 text-xs ${theme.inputBg}`}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={reviewLoading}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition disabled:opacity-60 ${theme.winnerButton}`}
              >
                {reviewLoading ? 'Enviando...' : 'Enviar avaliação'}
              </button>
              {submittedGoodReview && googleReviewUrl && (
                <a
                  href={googleReviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition ${theme.presetBtn}`}
                >
                  Avaliar também no Google →
                </a>
              )}
            </div>
            {reviewErr && <p className="text-xs text-[#DC2626]">{reviewErr}</p>}
            {reviewMsg && <p className="text-xs font-semibold text-[#15803D]">{reviewMsg}</p>}
          </form>
        ) : (
          <div className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${theme.border} ${tableHeadBg}`}>
            <span>Fez uma comparação? Entre com seu e-mail para deixar sua nota e comentário.</span>
            <button
              type="button"
              onClick={onRequireLogin}
              className={`px-3 py-1.5 rounded-lg font-bold transition ${theme.winnerButton}`}
            >
              Entrar para avaliar
            </button>
          </div>
        )}

        {reviews.length > 0 ? (
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {reviews.slice(0, 6).map((rev) => (
              <div key={rev.id} className={`rounded-xl border px-3 py-2 text-xs space-y-0.5 ${theme.border}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">{rev.authorName || 'Cliente de BH'}</span>
                  <span className="text-[#F59E0B]">{'★'.repeat(rev.rating)}</span>
                </div>
                {rev.comment && <p className={theme.textSecondary}>{rev.comment}</p>}
              </div>
            ))}
          </div>
        ) : (
          <p className={`text-xs ${theme.textMuted}`}>
            Seja um dos primeiros moradores de BH a avaliar o Cestavoa.
          </p>
        )}
      </div>

      {/* Fale Conosco / Suporte */}
      <div id="contato" className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${theme.border} ${theme.cardBg}`}>
        <div>
          <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${tableHeadBg}`}>
            Atendimento
          </span>
          <h2 className="text-base font-extrabold mt-1">Dúvidas, sugestões ou reclamações</h2>
          <p className={`text-xs mt-0.5 ${theme.textMuted}`}>
            Fale direto pela caixa abaixo ou escreva para{' '}
            <a href="mailto:cestavoa@gmail.com" className="underline font-semibold">
              cestavoa@gmail.com
            </a>
            .
          </p>
        </div>

        <form onSubmit={handleSubmitSupport} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={supportCategory}
              onChange={(e) =>
                setSupportCategory(e.target.value as 'duvida' | 'sugestao' | 'reclamacao')
              }
              aria-label="Tipo de mensagem"
              className={`rounded-xl border px-3 py-2 text-xs ${theme.inputBg}`}
            >
              <option value="duvida">Dúvida</option>
              <option value="sugestao">Sugestão (ex.: novo mercado)</option>
              <option value="reclamacao">Reclamação / Erro</option>
            </select>
            <input
              type="text"
              value={supportName}
              onChange={(e) => setSupportName(e.target.value)}
              placeholder="Seu nome (opcional)"
              className={`rounded-xl border px-3 py-2 text-xs ${theme.inputBg}`}
            />
          </div>

          <input
            type="email"
            required
            value={supportEmail}
            onChange={(e) => setSupportEmail(e.target.value)}
            placeholder="seu@email.com para resposta"
            className={`w-full rounded-xl border px-3 py-2 text-xs ${theme.inputBg}`}
          />

          <textarea
            rows={3}
            required
            value={supportMessage}
            onChange={(e) => setSupportMessage(e.target.value)}
            placeholder="Escreva sua dúvida, sugestão de melhoria ou problema encontrado..."
            className={`w-full rounded-xl border p-2.5 text-xs ${theme.inputBg}`}
          />

          <button
            type="submit"
            disabled={supportLoading}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition disabled:opacity-60 ${theme.ctaPrimary}`}
          >
            {supportLoading ? 'Enviando...' : 'Enviar mensagem'}
          </button>

          {supportErr && <p className="text-xs text-[#DC2626]">{supportErr}</p>}
          {supportFeedback && (
            <div className="rounded-xl bg-[#DCFCE7] text-[#166534] px-3 py-2 text-xs font-semibold">
              {supportFeedback}
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
