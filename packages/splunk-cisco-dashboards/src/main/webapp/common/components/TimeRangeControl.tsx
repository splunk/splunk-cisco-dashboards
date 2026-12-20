import React, { useCallback, useEffect, useRef, useState } from "react";
import TimeRangeDropdown from "@splunk/react-time-range/Dropdown";
import type { TimeRange } from "@/common/hooks/useMetric";
import timeParser from "@/pages/dashboardbuilder/custominput/timeparser";

export const TIME_RANGE_OPTIONS: TimeRange[] = [
  {
    earliest: "-4h@h",
    latest: "now",
    label: "Last 4 hours",
    spanSeconds: 4 * 3600,
  },
  {
    earliest: "-24h@h",
    latest: "now",
    label: "Last 24 hours",
    spanSeconds: 24 * 3600,
  },
  {
    earliest: "-48h@h",
    latest: "now",
    label: "Last 48 hours",
    spanSeconds: 48 * 3600,
  },
  {
    earliest: "-7d@d",
    latest: "now",
    label: "Last 7 days",
    spanSeconds: 7 * 86400,
  },
  {
    earliest: "-30d@d",
    latest: "now",
    label: "Last 30 days",
    spanSeconds: 30 * 86400,
  },
];
export const DEFAULT_TIME_RANGE_LABEL = "Last 24 hours";
const TIME_RANGE_PRESETS = [
  { label: "Today", earliest: "@d", latest: "now" },
  { label: "Week to date", earliest: "@w0", latest: "now" },
  { label: "Business week to date", earliest: "@w1", latest: "now" },
  { label: "Month to date", earliest: "@mon", latest: "now" },
  { label: "Year to date", earliest: "@y", latest: "now" },
  { label: "Yesterday", earliest: "-1d@d", latest: "@d" },
  { label: "Previous week", earliest: "-7d@w0", latest: "@w0" },
  {
    label: "Previous business week",
    earliest: "-6d@w1",
    latest: "-1d@w6",
  },
  { label: "Previous month", earliest: "-1mon@mon", latest: "@mon" },
  { label: "Previous year", earliest: "-1y@y", latest: "@y" },
  { label: "Last 15 minutes", earliest: "-15m", latest: "now" },
  { label: "Last 60 minutes", earliest: "-60m@m", latest: "now" },
  { label: "Last 4 hours", earliest: "-4h@m", latest: "now" },
  { label: "Last 24 hours", earliest: "-24h@h", latest: "now" },
  { label: "Last 7 days", earliest: "-7d@h", latest: "now" },
  { label: "Last 30 days", earliest: "-30d@d", latest: "now" },
  { label: "All time", earliest: "0", latest: "" },
  // Keep the existing workspace shortcut available in the native preset panel.
  { label: "Last 48 hours", earliest: "-48h@h", latest: "now" },
] as const;

interface TimeRangeChange {
  earliest?: string | null;
  latest?: string | null;
}

interface TimeParseResult {
  error?: Record<string, unknown>;
  iso?: string;
  time?: string;
  displayValue?: string;
}

const normalizeTimeParseResult = (
  result: TimeParseResult,
  fallbackTime: string,
): TimeParseResult => ({
  error: result.error
    ? { message: String(result.error.message || result.error) }
    : undefined,
  iso: result.iso,
  time: result.time || fallbackTime,
  displayValue: result.displayValue,
});

const useTimeRangeParser = (): {
  parseEarliest: TimeParseResult | undefined;
  parseLatest: TimeParseResult | undefined;
  handleRequestParseEarliest: (time: string) => void;
  handleRequestParseLatest: (time: string) => void;
} => {
  const [parseEarliest, setParseEarliest] = useState<TimeParseResult>();
  const [parseLatest, setParseLatest] = useState<TimeParseResult>();
  const mountedRef = useRef(true);
  const earliestRequestRef = useRef(0);
  const latestRequestRef = useRef(0);

  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  const handleRequestParseEarliest = useCallback((time: string) => {
    const requestId = earliestRequestRef.current + 1;
    earliestRequestRef.current = requestId;
    void timeParser(time, "en_US")
      .then((result: TimeParseResult) => {
        if (mountedRef.current && requestId === earliestRequestRef.current) {
          setParseEarliest(normalizeTimeParseResult(result, time));
        }
      })
      .catch(() => {
        if (mountedRef.current && requestId === earliestRequestRef.current) {
          setParseEarliest({
            error: { message: "The time string could not be parsed" },
            time,
          });
        }
      });
  }, []);

  const handleRequestParseLatest = useCallback((time: string) => {
    const requestId = latestRequestRef.current + 1;
    latestRequestRef.current = requestId;
    void timeParser(time || "now", "en_US")
      .then((result: TimeParseResult) => {
        if (mountedRef.current && requestId === latestRequestRef.current) {
          setParseLatest(normalizeTimeParseResult(result, time));
        }
      })
      .catch(() => {
        if (mountedRef.current && requestId === latestRequestRef.current) {
          setParseLatest({
            error: { message: "The time string could not be parsed" },
            time,
          });
        }
      });
  }, []);

  return {
    parseEarliest,
    parseLatest,
    handleRequestParseEarliest,
    handleRequestParseLatest,
  };
};

const relativeRangeSpanSeconds = (
  earliest: string,
  fallback: number,
): number => {
  const match = earliest.trim().match(
  /^-(\d+(?:\.\d+)?)(s|m|h|d|w|mon|qtr|y)(?:@[A-Za-z0-9]+)?$/i,
  );
  if (!match) {
    return fallback;
  }
  const unitSeconds: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
    w: 604800,
    mon: 30 * 86400,
    qtr: 90 * 86400,
    y: 365 * 86400,
  };
  return Math.max(1, Math.round(Number(match[1]) * unitSeconds[match[2].toLowerCase()]));
};

const spanSecondsForTimeRange = (
  earliest: string,
  latest: string,
  fallback: number,
): number => {
  const start = new Date(earliest).getTime();
  const end = new Date(latest).getTime();
  if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
    return Math.max(1, Math.round((end - start) / 1000));
  }
  return relativeRangeSpanSeconds(earliest, fallback);
};

export const timeRangeFromChange = (
  current: TimeRange,
  data?: TimeRangeChange,
): TimeRange => {
  const earliest = data?.earliest ?? current.earliest;
  const latest = data?.latest ?? current.latest;
  const preset = TIME_RANGE_OPTIONS.find(
    (option) => option.earliest === earliest && option.latest === latest,
  );
  if (preset) {
    return preset;
  }
  const nativePreset = TIME_RANGE_PRESETS.find(
    (option) => option.earliest === earliest && option.latest === latest,
  );
  return {
    earliest,
    latest,
    label: nativePreset?.label ?? "Custom range",
    spanSeconds: spanSecondsForTimeRange(
      earliest,
      latest,
      current.spanSeconds,
    ),
  };
};

interface TimeRangeControlProps {
  range: TimeRange;
  onChange: (range: TimeRange) => void;
}

export const TimeRangeControl: React.FC<TimeRangeControlProps> = ({
  range,
  onChange,
}) => {
  const timeRangeParser = useTimeRangeParser();
  const handleChange = useCallback(
    (_event: React.SyntheticEvent, data?: TimeRangeChange): void => {
      onChange(timeRangeFromChange(range, data));
    },
    [onChange, range],
  );

  return (
    <TimeRangeDropdown
      aria-label="Dashboard time range"
      earliest={range.earliest}
      inline
      latest={range.latest}
      labelMaxChars={30}
      onChange={handleChange}
      onRequestParseEarliest={timeRangeParser.handleRequestParseEarliest}
      onRequestParseLatest={timeRangeParser.handleRequestParseLatest}
      parseEarliest={timeRangeParser.parseEarliest}
      parseLatest={timeRangeParser.parseLatest}
      presets={[...TIME_RANGE_PRESETS]}
      realTimeDisabled
    />
  );
};
