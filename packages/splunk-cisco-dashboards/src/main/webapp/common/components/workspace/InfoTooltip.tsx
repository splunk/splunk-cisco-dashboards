/**
 * InfoTooltip — small hover/focus-revealed help bubble.
 *
 * Renders an `Info` icon that exposes a concise summary on hover/focus and,
 * when clicked, expands the same parent-tile surface with complete guidance.
 *
 * Why this is portaled to `#scan-root` (NOT `document.body`):
 *
 * The popover is positioned `fixed` and rendered via `createPortal`
 * out of the icon span and into the React app's mount node
 * (`#scan-root`). The first revision of this rewrite portaled into
 * `document.body` directly, which was technically the cleanest answer
 * for ancestor-clipping but completely broke the popover's styling on
 * the production stack: the project's `tailwind.config.js` scopes
 * every utility class under `#scan-root` (`important: '#scan-root'`)
 * to keep Tailwind's reset / utilities from leaking into Splunk Web's
 * own chrome around the panel. So on `<body>` directly, none of
 * `sui-bg-section`, `p-4`, `rounded-lg`, `shadow-xl`, etc. were applied
 * - the popover rendered as raw unstyled text floating over the tile
 * content (caught immediately by Alan in the customer 2026-05-11 review).
 *
 * `#scan-root` is the right portal target because:
 *  - It's INSIDE the Tailwind scope, so utility classes apply
 *    normally (no need to switch to inline styles).
 *  - It's OUTSIDE every dashboard-layout container that has
 *    `overflow-hidden` (section cards, tile rows, scroll regions),
 *    so the popover is not clipped by any of them.
 *  - It's the same root we already mount React into
 *    (`render.jsx` -> `getElementById('scan-root')`), so we know
 *    the element always exists when our component renders.
 *
 * Positioning is computed in `useLayoutEffect` from the trigger's
 * `getBoundingClientRect()` and clamped to the viewport so the popover
 * stays fully on-screen at narrow widths. Visibility is state-driven
 * (mouseenter/mouseleave + focusin/focusout) rather than CSS-only -
 * we need the open boolean to drive the portal mount, which adds one
 * tiny render per hover but pays for itself by surviving every
 * ancestor-clipping pattern in the layout tree.
 *
 * The popover supports three anchor variants ("auto"=centered,
 * "left"=left-aligned to trigger, "right"=right-aligned to trigger)
 * so it can sit cleanly inside narrow flex rows.
 */

import React, { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from '@/common/icons/SuiIcon';
import { cn } from '@/common/lib/utils';
import type { ThresholdLine } from '@/common/hooks/useMetric';

export type InfoTooltipAnchor = 'auto' | 'left' | 'right';

export interface InfoTooltipDetailSection {
    title: string;
    content: string;
}

interface InfoTooltipProps {
    /** Heading shown bold at the top of the popover. */
    title?: string;
    /** Body text — supports a few short lines. */
    description: string;
    /**
     * Parent-tile guidance revealed when the user clicks the info button.
     * This is deliberately distinct from drill-down search metadata.
     */
    detailSections?: readonly InfoTooltipDetailSection[];
    /**
     * Threshold rows for the THRESHOLDS section, typically derived
     * from a tile's `MetricThresholds` via `deriveThresholdLines`.
     * Rendered as colour-coded "Healthy / Warning / Critical" rows
     * so the popover answers "what counts as good?" at a glance.
     * When omitted, no THRESHOLDS section is rendered.
     */
    thresholdLines?: ThresholdLine[];
    /**
     * Optional supplemental sentence shown beneath the threshold rows
     * (or as the entire section body when `thresholdLines` is omitted
     * — e.g. "No fixed threshold; watch trend"). Use this to clarify
     * unit mismatches, cite threshold sources, or explain qualitative
     * thresholds for trend-only metrics.
     */
    thresholdNote?: string;
    /** Optional micro-caption shown italic at the bottom (e.g. SPL stanza name). */
    footnote?: string;
    /** Where to anchor the popover relative to the icon. */
    anchor?: InfoTooltipAnchor;
    /**
     * Accessible label for the icon button when no surrounding label
     * makes the purpose obvious. Defaults to "What does this mean?".
     */
    iconAriaLabel?: string;
    /** Optional classes applied to the icon button itself. */
    iconClassName?: string;
    className?: string;
}

// Tone → text colour for the threshold labels in the popover. We use
// slightly brighter shades than the dashboard headline palette
// because the popover background is dark slate-900 and the headline
// palette is tuned for the white tile background — same colour roles
// (sky/amber/red), shifted up a step for legibility on dark.
const THRESHOLD_TONE_TEXT: Record<ThresholdLine['tone'], string> = {
    healthy: 'sui-color-positive',
    warning: 'sui-color-warning',
    critical: 'sui-color-negative',
    unknown: 'sui-color-default',
};

const THRESHOLD_TONE_DOT: Record<ThresholdLine['tone'], string> = {
    healthy: 'sui-bg-positive',
    warning: 'sui-bg-warning',
    critical: 'sui-bg-negative',
    unknown: 'sui-bg-floating',
};

// Compact and expanded widths in pixels. Inline sizing keeps positioning math
// and rendered width aligned while maxWidth protects narrow viewports.
const POPOVER_WIDTH = 360;
const DETAIL_POPOVER_WIDTH = 520;
// Vertical gap between the trigger icon and the popover top edge.
const POPOVER_GAP = 6;
// Minimum distance between the popover and the viewport edge so the
// shadow doesn't get cropped when the icon is near the screen edge.
const VIEWPORT_PADDING = 8;

interface TooltipCoords {
    left: number;
    top: number;
}

const computeCoords = (
    rect: DOMRect,
    anchor: InfoTooltipAnchor,
    popoverHeight: number,
    popoverWidth: number
): TooltipCoords => {
    let left: number;
    if (anchor === 'left') {
        left = rect.left;
    } else if (anchor === 'right') {
        left = rect.right - popoverWidth;
    } else {
        left = rect.left + rect.width / 2 - popoverWidth / 2;
    }
    left = Math.max(
        VIEWPORT_PADDING,
        Math.min(left, window.innerWidth - popoverWidth - VIEWPORT_PADDING)
    );

    // Default: popover hangs below the trigger. If that would push
    // it past the viewport bottom (e.g. tile near the bottom of the
    // page on a short window), flip it above the trigger so the
    // entire body stays visible.
    let top = rect.bottom + POPOVER_GAP;
    if (popoverHeight > 0 && top + popoverHeight > window.innerHeight - VIEWPORT_PADDING) {
        top = Math.max(VIEWPORT_PADDING, rect.top - POPOVER_GAP - popoverHeight);
    }
    return { left, top };
};

export const InfoTooltip: React.FC<InfoTooltipProps> = ({
    title,
    description,
    detailSections,
    thresholdLines,
    thresholdNote,
    footnote,
    anchor = 'auto',
    iconAriaLabel = 'What does this mean?',
    iconClassName,
    className,
}) => {
    // The THRESHOLDS section is rendered when *either* the structured
    // rows or the supplemental note is provided. For tiles with no
    // fixed numeric threshold (e.g. "Active devices" — a trend-only
    // metric), the caller passes only `thresholdNote`, and the section
    // becomes "Operational signal — watch the trend".
    const showThresholds =
        (Array.isArray(thresholdLines) && thresholdLines.length > 0) ||
        Boolean(thresholdNote);
    const tooltipId = useId();
    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const popoverRef = useRef<HTMLSpanElement | null>(null);
    const closeTimerRef = useRef<number | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [showDetails, setShowDetails] = useState(false);
    const [coords, setCoords] = useState<TooltipCoords | null>(null);
    const availableDetailSections = (detailSections ?? []).filter(
        (section) => section.title.trim() && section.content.trim()
    );
    const hasDetails = availableDetailSections.length > 0;

    const cancelScheduledClose = useCallback(() => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);
    const closeTooltip = useCallback(() => {
        cancelScheduledClose();
        setIsOpen(false);
        setShowDetails(false);
        setCoords(null);
    }, [cancelScheduledClose]);
    const scheduleClose = useCallback(() => {
        cancelScheduledClose();
        if (showDetails) {
            return;
        }
        closeTimerRef.current = window.setTimeout(closeTooltip, 120);
    }, [cancelScheduledClose, closeTooltip, showDetails]);

    // Position the popover after it mounts. We measure the popover's
    // actual rendered height on a first pass (with the popover
    // briefly placed off-screen via the initial `coords===null`
    // guard) so the second pass can flip it above the trigger when
    // the body would otherwise overflow the viewport bottom.
    useLayoutEffect(() => {
        if (!isOpen || !triggerRef.current) {
            return;
        }
        const triggerRect = triggerRef.current.getBoundingClientRect();
        const popoverHeight = popoverRef.current
            ? popoverRef.current.getBoundingClientRect().height
            : 0;
        const popoverWidth = popoverRef.current
            ? popoverRef.current.getBoundingClientRect().width
            : POPOVER_WIDTH;
        setCoords(computeCoords(triggerRect, anchor, popoverHeight, popoverWidth));
        // showThresholds is included so the popover repositions when
        // the THRESHOLDS section grows or shrinks the body height
        // (e.g. switching between tiles with 3 threshold rows and
        // tiles with only a note).
    }, [isOpen, anchor, description, title, footnote, showThresholds, showDetails]);

    // Reposition on scroll / resize so the popover follows its
    // trigger if the page scrolls underneath while the user keeps
    // hovering. We only attach listeners while open, so closed-tile
    // scrolling has zero overhead.
    useLayoutEffect(() => {
        if (!isOpen) {
            return undefined;
        }
        const reposition = () => {
            if (!triggerRef.current) {
                return;
            }
            const triggerRect = triggerRef.current.getBoundingClientRect();
            const popoverHeight = popoverRef.current
                ? popoverRef.current.getBoundingClientRect().height
                : 0;
            const popoverWidth = popoverRef.current
                ? popoverRef.current.getBoundingClientRect().width
                : POPOVER_WIDTH;
            setCoords(computeCoords(triggerRect, anchor, popoverHeight, popoverWidth));
        };
        window.addEventListener('scroll', reposition, true);
        window.addEventListener('resize', reposition);
        return () => {
            window.removeEventListener('scroll', reposition, true);
            window.removeEventListener('resize', reposition);
        };
    }, [isOpen, anchor]);

    // Hover/focus content must be dismissible without moving focus. It also
    // remains open while the pointer crosses the small portal gap so users can
    // hover and scroll a viewport-limited popover (WCAG 2.2 SC 1.4.13).
    useLayoutEffect(() => {
        if (!isOpen) {
            return undefined;
        }
        const dismissOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                closeTooltip();
            }
        };
        window.addEventListener('keydown', dismissOnEscape);
        return () => window.removeEventListener('keydown', dismissOnEscape);
    }, [isOpen, closeTooltip]);

    useLayoutEffect(
        () => () => {
            cancelScheduledClose();
        },
        [cancelScheduledClose]
    );

    // Portal target: `#scan-root` (the React mount node) rather than
    // `document.body`. Tailwind utilities are scoped under #scan-root
    // via `important: '#scan-root'` in tailwind.config.js, so anything
    // rendered outside that scope gets no styling at all - which
    // shipped briefly in the previous revision and made the popover
    // render as raw text. SSR-safe fallback to `body` in the
    // theoretical case the element is missing; in practice render.jsx
    // ensures it exists before mounting React.
    const portalTarget =
        typeof document === 'undefined'
            ? null
            : document.getElementById('scan-root') ?? document.body;

    const popover =
        isOpen && portalTarget
            ? createPortal(
                  <span
                      id={tooltipId}
                      ref={popoverRef}
                      role={showDetails ? 'dialog' : 'tooltip'}
                      aria-label={showDetails ? `${title ?? 'Tile'} information` : undefined}
                      onMouseEnter={cancelScheduledClose}
                      onMouseLeave={showDetails ? undefined : closeTooltip}
                      style={{
                          position: 'fixed',
                          left: coords?.left ?? -9999,
                          top: coords?.top ?? -9999,
                          width: showDetails ? DETAIL_POPOVER_WIDTH : POPOVER_WIDTH,
                          maxWidth: `calc(100vw - ${VIEWPORT_PADDING * 2}px)`,
                          maxHeight: `min(480px, calc(100vh - ${VIEWPORT_PADDING * 2}px))`,
                          overflowY: 'auto',
                          overflowWrap: 'anywhere',
                          // Hide on the very first paint while we're
                          // still measuring the actual rendered height.
                          // The follow-up useLayoutEffect commits the
                          // real coords before the browser commits the
                          // frame, so the user never sees the off-screen
                          // placement — this just prevents a one-frame
                          // jump when the height differs from the
                          // initial estimate.
                          visibility: coords ? 'visible' : 'hidden',
                      }}
                      className={cn(
                          'z-[9999] p-4 rounded-lg pointer-events-auto overscroll-contain',
                          'sui-bg-section sui-color-active shadow-xl ring-1 sui-focus-ring',
                          // 13.5px sub-pixel-rounds noticeably crisper
                          // than 13 on retina displays; leading-[1.6]
                          // is a hair tighter than `leading-relaxed`
                          // (1.625) but reads more densely in the
                          // popover frame.
                          'sui-color-default leading-[1.6] normal-case tracking-normal text-left'
                      )}
                  >
                      {title && (
                          <span className="block font-bold  sui-color-default mb-2 normal-case">
                              {title}
                          </span>
                      )}
                      {showDetails ? (
                          <span className="block min-w-0">
                              <span className="block sui-color-info text-xs font-bold tracking-wider mb-1 uppercase">
                                  Description
                              </span>
                              <span className="block whitespace-pre-wrap break-words sui-color-active font-normal normal-case">
                                  {description}
                              </span>
                          </span>
                      ) : (
                          <span className="block break-words sui-color-active font-normal normal-case">
                              {description}
                          </span>
                      )}
                      {showThresholds && (
                          <span className="block mt-3 pt-2.5 border-t sui-border-default">
                              {/* Section header. Mirrors the all-caps
                                  treatment of "DESCRIPTION/VALUE" in
                                  the reference design: a tight, sky-
                                  blue label that primes the eye for a
                                  short data block below. */}
                              <span className="block sui-color-info text-xs font-bold tracking-wider mb-1.5 uppercase">
                                  Thresholds
                              </span>
                              {Array.isArray(thresholdLines) && thresholdLines.length > 0 && (
                                  <span className="block space-y-1">
                                      {thresholdLines.map((line) => (
                                          <span
                                              key={`${line.tone}-${line.label}`}
                                              className="flex items-baseline gap-2"
                                          >
                                              <span
                                                  aria-hidden="true"
                                                  className={cn(
                                                      'inline-block w-1.5 h-1.5 rounded-full flex-shrink-0 translate-y-[1px]',
                                                      THRESHOLD_TONE_DOT[line.tone]
                                                  )}
                                              />
                                              <span
                                                  className={cn(
                                                      'font-semibold w-[68px] flex-shrink-0',
                                                      THRESHOLD_TONE_TEXT[line.tone]
                                                  )}
                                              >
                                                  {line.label}
                                              </span>
                                              <span className="sui-color-active font-mono sui-color-default">
                                                  {line.value}
                                              </span>
                                          </span>
                                      ))}
                                  </span>
                              )}
                              {thresholdNote && (
                                  <span
                                      className={cn(
                                          'block break-words sui-color-default leading-snug',
                                          Array.isArray(thresholdLines) && thresholdLines.length > 0
                                              ? 'mt-1.5'
                                              : ''
                                      )}
                                  >
                                      {thresholdNote}
                                  </span>
                              )}
                          </span>
                      )}
                      {footnote && (
                          <span className="block mt-2.5 pt-2 border-t sui-border-default  italic sui-color-default font-mono break-all leading-snug">
                              {footnote}
                          </span>
                      )}
                      {showDetails && hasDetails && (
                          <span className="block mt-3 pt-3 border-t sui-border-default space-y-3">
                              {availableDetailSections.map((section) => (
                                  <span key={section.title} className="block min-w-0">
                                      <span className="block sui-color-info text-xs font-bold tracking-wider mb-1 uppercase">
                                          {section.title}
                                      </span>
                                      <span className="block whitespace-pre-wrap break-words sui-color-active font-normal normal-case">
                                          {section.content}
                                      </span>
                                  </span>
                              ))}
                          </span>
                      )}
                      {hasDetails && !showDetails && (
                          <span className="block mt-2.5 pt-2 border-t sui-border-default text-xs sui-color-muted">
                              Click the info button for complete tile guidance.
                          </span>
                      )}
                  </span>,
                  portalTarget
              )
            : null;

    return (
        <span
            // Two data-attributes for the SortableMetricCard
            // suppression hand-shake:
            //
            //  - `data-tile-control="true"` (always) marks this
            //    span as an in-tile interactive control, so the
            //    parent's drag handle hides on hover regardless
            //    of whether the popover has opened yet (the
            //    open-state has a 0-frame delay between
            //    mouseenter and the React state commit; this
            //    attribute closes that micro-flicker window).
            //
            //  - `data-info-open="true"` (only while open) keeps
            //    the handle suppressed even after the cursor
            //    moves OFF the icon and INTO the popover body,
            //    where `:hover` no longer matches the icon.
            //
            // Both selectors live in `SortableMetricCard.tsx`.
            // Removing this hand-shake brings the stray-icon
            // bug back (Alan flagged it in the 2026-05-14 review).
            data-tile-control="true"
            data-info-open={isOpen ? 'true' : undefined}
            className={cn(
                'relative inline-flex focus-within:outline-none',
                className
            )}
            onMouseEnter={() => {
                cancelScheduledClose();
                setIsOpen(true);
            }}
            onMouseLeave={scheduleClose}
            onFocus={() => {
                cancelScheduledClose();
                setIsOpen(true);
            }}
            onBlur={closeTooltip}
        >
            <button
                ref={triggerRef}
                type="button"
                aria-label={iconAriaLabel}
                aria-describedby={isOpen && !showDetails ? tooltipId : undefined}
                aria-expanded={hasDetails ? showDetails : undefined}
                aria-controls={hasDetails && isOpen ? tooltipId : undefined}
                aria-haspopup={hasDetails ? 'dialog' : undefined}
                onClick={() => {
                    if (!hasDetails) {
                        return;
                    }
                    if (showDetails) {
                        closeTooltip();
                        return;
                    }
                    cancelScheduledClose();
                    setIsOpen(true);
                    setShowDetails(true);
                }}
                className={cn(
                    'p-0.5 -my-0.5  sui-color-default  sui-hover-color-info  sui-focus-color-info transition-colors rounded focus:outline-none focus:ring-1 sui-focus-ring',
                    iconClassName
                )}
            >
                <Info variant="outlined" className="h-5 w-5" aria-hidden="true" />
            </button>
            {popover}
        </span>
    );
};
