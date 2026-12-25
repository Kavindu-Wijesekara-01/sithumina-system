"use client";

import React, { useState, useEffect } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { PageBody, PageHeader } from "@/components/PageHeader";
import { Review, subscribeReviews } from "@/lib/db-services";
import { submitReviewAction } from "@/actions";
import { formatReviewDate } from "@/lib/review-date";
import { todayYmd } from "@/lib/ledger";

export default function ReviewsPage() {
  const { locale } = useLanguage();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [newReview, setNewReview] = useState({
    name: "",
    date: todayYmd(),
    company: "",
    comment: "",
  });

  useEffect(() => {
    let mounted = true;
    const unsubscribe = subscribeReviews((liveRevs) => {
      if (mounted) {
        setReviews(liveRevs);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReview.name.trim() || !newReview.comment.trim()) return;
    setSubmitting(true);
    try {
      const res = await submitReviewAction({
        name: newReview.name,
        role: newReview.company.trim(),
        route: "",
        date: newReview.date,
        commentEn: newReview.comment,
        commentSi: newReview.comment,
      });

      if (res.success) {
        const addedReview: Review = {
          id: res.data.id,
          name: res.data.name,
          role: newReview.company.trim(),
          stars: res.data.rating,
          route: "",
          commentEn: res.data.comment,
          commentSi: res.data.comment,
          date: newReview.date,
          createdAt: res.data.createdAt,
        };
        setReviews((prev) => {
          if (prev.some((r) => r.id === res.data.id)) return prev;
          return [addedReview, ...prev];
        });
        setShowAddModal(false);
        setNewReview({ name: "", date: todayYmd(), company: "", comment: "" });
      } else {
        alert(res.error || "Failed to submit review.");
      }
    } catch (err) {
      console.error("Failed to add review:", err);
      alert("Failed to submit review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="w-full">
      <PageHeader first={locale === "en" ? "What" : "අපේ පාරිභෝගිකයන්"} last={locale === "en" ? "people say." : "කියන දේ."} truck="dimo-batta" />
      <PageBody>
      <button type="button" onClick={() => setShowAddModal(true)} className="ui-btn-dark sm:self-start">
        {locale === "en" ? "Write a review" : "අදහසක් ලියන්න"}
      </button>

      {loading ? (
        <div className="p-12 text-center text-[var(--mut)] text-sm">
          ...
        </div>
      ) : reviews.length === 0 ? (
        <div className="ui-card p-10 text-center text-[15px] text-[#6F6A5A]">
          {locale === "en"
            ? "No reviews yet."
            : "තවම අදහස් නැත."}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="ui-card flex flex-col justify-between gap-4 p-5"
            >
              <div className="flex flex-col gap-2">
                {formatReviewDate(rev.date, locale) && (
                  <span className="text-[13px] text-[#6F6A5A] font-medium">
                    {formatReviewDate(rev.date, locale)}
                  </span>
                )}
                <p className="m-0 text-[15px] leading-relaxed text-[#26231B]">
                  &ldquo;{locale === "en" ? rev.commentEn : rev.commentSi || rev.commentEn}&rdquo;
                </p>
              </div>

              <div className="border-t border-[var(--line)] pt-3 flex flex-col">
                <strong className="text-[15px] text-[#26231B]">{rev.name}</strong>
                <span className="text-[13px] text-[#6F6A5A]">{rev.role}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      </PageBody>

      {/* Modal: Write a Review */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--card)] w-full max-w-lg rounded-3xl p-6 sm:p-7 border border-[var(--line)] shadow-2xl flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="ui-title">
                {locale === "en" ? "Your review" : "ඔබේ අදහස"}
              </h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--ink)] grid place-items-center text-sm font-bold border-0 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddReview} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col">
                  <label htmlFor="review-name" className="ui-label">
                    {locale === "en" ? "Your name" : "ඔබගේ නම"} *
                  </label>
                  <input
                    id="review-name"
                    required
                    type="text"
                    value={newReview.name}
                    onChange={(e) => setNewReview({ ...newReview, name: e.target.value })}
                    className="ui-field"
                  />
                </div>
                <div className="flex flex-col">
                  <label htmlFor="review-date" className="ui-label">
                    {locale === "en" ? "Date" : "දිනය"}
                  </label>
                  <input
                    id="review-date"
                    type="date"
                    max={todayYmd()}
                    value={newReview.date}
                    onChange={(e) => setNewReview({ ...newReview, date: e.target.value })}
                    className="ui-field"
                  />
                </div>
              </div>

              <div className="flex flex-col">
                <label htmlFor="review-company" className="ui-label">
                  {locale === "en" ? "Company" : "ව්‍යාපාරය"}
                </label>
                <input
                  id="review-company"
                  type="text"
                  value={newReview.company}
                  onChange={(e) => setNewReview({ ...newReview, company: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex flex-col">
                <label htmlFor="review-text" className="ui-label">
                  {locale === "en" ? "Your review" : "ඔබගේ අදහස"} *
                </label>
                <textarea
                  id="review-text"
                  required
                  rows={4}
                  value={newReview.comment}
                  onChange={(e) => setNewReview({ ...newReview, comment: e.target.value })}
                  className="ui-field"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="ui-btn-plain"
                >
                  {locale === "en" ? "Cancel" : "අවලංගු කරන්න"}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="ui-btn-dark"
                >
                  {submitting ? "Saving..." : locale === "en" ? "Submit review" : "ඇතුළත් කරන්න"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
