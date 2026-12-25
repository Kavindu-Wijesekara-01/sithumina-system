"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { subscribeReviews, type Review } from "@/lib/db-services";
import { formatReviewDate } from "@/lib/review-date";
import { Reveal } from "./Reveal";

const SHOWN = 10;
/** Pixels per second the row drifts at: slow enough to read. */
const SPEED = 40;
/** How long the row stays still after someone touches or scrolls it. */
const PAUSE_AFTER_TOUCH_MS = 2500;

const CARD_SHADOW = "shadow-[0_1px_2px_rgba(38,35,27,0.05),0_14px_32px_-18px_rgba(38,35,27,0.25)]";

function ReviewCard({ review, en, hidden }: { review: Review; en: boolean; hidden?: boolean }) {
  const locale = en ? "en" : "si";
  const comment = (en ? review.commentEn : review.commentSi || review.commentEn).trim();
  const meta = [review.role, formatReviewDate(review.date, locale)].filter(Boolean).join(" · ");
  return (
    <article
      data-review-card
      aria-hidden={hidden || undefined}
      className={`flex w-[min(320px,calc(100vw-64px))] flex-none flex-col justify-between gap-4 rounded-[28px] bg-white p-5 lg:w-[340px] ${CARD_SHADOW}`}
    >
      <div className="flex flex-col gap-2.5">
        <svg className="h-6 w-6 text-[#FFC20E]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M9.500 6C6 7 4 9.800 4 13.500V18h6v-6H7c0-2 1-3.500 3.200-4.200zM19.500 6c-3.500 1-5.500 3.800-5.500 7.500V18h6v-6h-3c0-2 1-3.500 3.200-4.200z" />
        </svg>
        <p className="m-0 line-clamp-5 text-[14px] leading-relaxed text-[#26231B]">{comment}</p>
      </div>
      <div className="flex items-center gap-3 border-t border-[#EDE8D6] pt-3.5">
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#FFF1BF] text-[14px] font-bold text-[#26231B]" aria-hidden="true">
          {(review.name || "C").trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="m-0 truncate text-[13.5px] font-bold text-[#26231B]">{review.name}</p>
          {meta && <p className="m-0 truncate text-[12px] text-[#6F6A5A]">{meta}</p>}
        </div>
      </div>
    </article>
  );
}

/**
 * A row of reviews that drifts sideways on its own. It stops while the mouse is
 * on it or after a finger or wheel moves it, and can always be swiped by hand.
 */
function ReviewRow({ reviews, en }: { reviews: Review[]; en: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [loop, setLoop] = useState(false);
  const hovering = useRef(false);

  // Only repeat the cards when they do not already fit on screen
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => {
      const first = el.querySelector<HTMLElement>("[data-review-card]");
      if (!first) return;
      const gap = 20;
      const total = reviews.length * (first.offsetWidth + gap) - gap;
      setLoop(total > el.clientWidth - 8);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [reviews.length]);

  useEffect(() => {
    const el = scroller.current;
    if (!el || !loop) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let last = performance.now();
    let position = el.scrollLeft;
    let resumeAt = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(now - last, 100);
      last = now;
      const cards = el.querySelectorAll<HTMLElement>("[data-review-card]");
      const count = cards.length / 2;
      // Distance from a card to its repeat: once we have moved that far, jump back unseen
      const period = count >= 1 ? cards[count].offsetLeft - cards[0].offsetLeft : 0;

      if (Math.abs(el.scrollLeft - position) > 1.5) {
        // Someone scrolled by hand
        position = el.scrollLeft;
        resumeAt = now + PAUSE_AFTER_TOUCH_MS;
      }
      if (period > 0 && !hovering.current && now >= resumeAt) {
        position += (SPEED * elapsed) / 1000;
        if (position >= period) position -= period;
        el.scrollLeft = position;
      } else {
        position = el.scrollLeft;
        if (period > 0 && position >= period) {
          position -= period;
          el.scrollLeft = position;
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [loop, reviews.length]);

  return (
    <div
      ref={scroller}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") hovering.current = true;
      }}
      onPointerLeave={() => {
        hovering.current = false;
      }}
      className="scrollbar-none flex gap-5 overflow-x-auto px-[18px] pb-3 pt-1 [mask-image:linear-gradient(to_right,transparent,#000_18px,#000_calc(100%-18px),transparent)] lg:px-6"
    >
      {reviews.map((review) => (
        <ReviewCard key={review.id} review={review} en={en} />
      ))}
      {loop && reviews.map((review) => <ReviewCard key={`again-${review.id}`} review={review} en={en} hidden />)}
    </div>
  );
}

/** What customers wrote, from the reviews collection. */
export function HomeReviews() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(
    () =>
      subscribeReviews((list) => {
        setReviews(list);
        setLoaded(true);
      }),
    []
  );

  // Nothing is drawn until the first answer, so the invitation does not flash before real reviews
  return loaded ? <HomeReviewsView reviews={reviews} /> : null;
}

export function HomeReviewsView({ reviews }: { reviews: Review[] }) {
  const { locale } = useLanguage();
  const en = locale === "en";

  const usable = useMemo(
    () => reviews.filter((r) => (r.commentEn || r.commentSi).trim().length > 0).slice(0, SHOWN),
    [reviews]
  );

  const heading = (
    <h2 className="ui-title lg:!text-[36px]">
      {en ? "Customer reviews" : "පාරිභෝගික අදහස්"}
    </h2>
  );

  if (usable.length === 0) {
    return (
      <section aria-label={en ? "Customer reviews" : "පාරිභෝගික සමාලෝචන"} className="flex w-full flex-col gap-3.5 lg:gap-5">
        <Reveal className="px-[18px] lg:px-1">{heading}</Reveal>
        <Reveal delay={100} className="px-[18px] lg:px-0">
          <div className={`flex flex-col items-center gap-3 rounded-[28px] bg-white px-6 py-8 text-center ${CARD_SHADOW}`}>
            <p className="m-0 max-w-sm text-[14px] leading-relaxed text-[#6F6A5A]">
              {en
                ? "No reviews yet. Have you moved goods with us? Tell others how it went."
                : "තවම සමාලෝචන නැත. අප සමඟ බඩු ප්‍රවාහනය කර ඇත්නම්, ඔබේ අත්දැකීම අන් අයට කියන්න."}
            </p>
            <Link
              href="/reviews"
              className="flex h-10 items-center rounded-full bg-[#FFC20E] px-6 text-[13.5px] font-bold text-[#26231B] no-underline transition-transform active:scale-[0.98]"
            >
              {en ? "Write a review" : "සමාලෝචනයක් ලියන්න"}
            </Link>
          </div>
        </Reveal>
      </section>
    );
  }

  return (
    <section aria-label={en ? "Customer reviews" : "පාරිභෝගික සමාලෝචන"} className="flex w-full flex-col gap-3.5 lg:gap-5">
      <Reveal className="flex items-end justify-between gap-3 px-[18px] lg:px-1">
        <div>
          {heading}
          <p className="m-0 mt-1 text-[13px] text-[#6F6A5A]">
            {en ? `${usable.length} ${usable.length === 1 ? "review" : "reviews"}` : `සමාලෝචන ${usable.length}`}
          </p>
        </div>
        <Link href="/reviews" className="flex h-9 flex-none items-center text-[14px] font-medium text-[#6F6A5A] no-underline hover:text-[#26231B]">
          {en ? "All reviews" : "සියල්ල බලන්න"}
        </Link>
      </Reveal>

      <Reveal delay={100}>
        <ReviewRow reviews={usable} en={en} />
      </Reveal>
    </section>
  );
}
