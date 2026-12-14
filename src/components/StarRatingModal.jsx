import { useState } from 'react';
import { CheckCircle2, Star, X } from 'lucide-react';

export function StarRatingModal({ order, onSubmit, onClose }) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!order) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await onSubmit(order._id, { rating, comment });
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Could not submit review');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/60 p-4 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="relative bg-gradient-to-br from-brand-500 to-amber-600 px-6 py-6 text-white">
          <button
            type="button"
            onClick={() => onClose(submitted)}
            aria-label="Close rating popup"
            className="absolute right-4 top-4 rounded-full bg-white/20 p-1.5 text-white hover:bg-white/30"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-100">
            Table {order.tableNumber} • Order {order.orderNumber}
          </p>
          <h3 className="mt-1 font-display text-2xl font-bold">
            How was your dining experience?
          </h3>
          <p className="mt-1 text-sm text-amber-50">
            Your order is completed! Share a quick rating for our kitchen &amp; service team.
          </p>
        </div>

        {submitted ? (
          <div className="px-6 py-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h4 className="mt-4 text-lg font-bold text-stone-900">
              Thank you for your feedback!
            </h4>
            <p className="mt-1 text-sm text-stone-500">
              We truly appreciate your {rating}-star review and hope to serve you again soon.
            </p>
            <button
              type="button"
              onClick={() => onClose(true)}
              className="mt-6 w-full rounded-2xl bg-stone-900 py-3 text-sm font-bold text-white hover:bg-stone-800"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 p-6">
            <div>
              <label className="block text-center text-xs font-semibold uppercase tracking-wider text-stone-500">
                Tap to rate (1–5 Stars)
              </label>
              <div className="mt-3 flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = (hoverRating || rating) >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(star)}
                      className="rounded-xl p-1.5 transition-transform active:scale-90"
                    >
                      <Star
                        className={`h-9 w-9 transition-colors ${
                          active
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 text-center text-xs font-semibold text-brand-700">
                {rating === 5 && 'Outstanding!'}
                {rating === 4 && 'Very Good'}
                {rating === 3 && 'Good'}
                {rating === 2 && 'Could Be Better'}
                {rating === 1 && 'Needs Improvement'}
              </p>
            </div>

            <div>
              <label
                htmlFor="review-comment"
                className="block text-xs font-semibold text-stone-700"
              >
                Short Review (Optional)
              </label>
              <textarea
                id="review-comment"
                rows={3}
                maxLength={500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell us what you loved about the food or service..."
                className="mt-1.5 w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm text-stone-800 outline-none focus:border-brand-500 focus:bg-white"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-2xl bg-brand-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700 disabled:opacity-60"
            >
              {submitting ? 'Submitting Review...' : 'Submit Rating & Review'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
