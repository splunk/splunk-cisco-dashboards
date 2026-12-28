/**
 * TableTile — categorical row-shaped tile.
 *
 * Sibling of {@link MetricItem}. Used when the underlying searchbase
 * stanza declares `default_viz = splunk.table`, where the search returns
 * a multi-row distribution (e.g. `| stats count by name`) that has no
 * meaningful single-value/sparkline projection. The tile renders the
 * rows as a tight categorical table while preserving the same outer
 * chrome (label, info tooltip, Open-in-Search, gear) so dashboards mix
 * sparkline tiles and table tiles without visual fracture.
 *
 * The component is intentionally dumb: it accepts pre-resolved rows +
 * columns from {@link useTableData} and just paints them. All dispatch,
 * column derivation, and row-cap logic lives in the hook.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { keySearchResults } from '@/common/lib/searchResultKeys';
import { ArrowDown, ArrowUp, ArrowUpDown } from '@/common/icons/SuiIcon';
import {
    InfoTooltip,
    type InfoTooltipAnchor,
    type InfoTooltipDetailSection,
} from './InfoTooltip';
import { TileActionMenu, TileDrilldownButton } from './TileActionMenu';
import { isTableSparkline, TableSparkline } from './TableSparkline';
import { cn } from '@/common/lib/utils';
import type {
    DataSource,
    NoDataReason,
} from '@/common/hooks/useMetric';
import {
    detectColumnSortKind,
    sortTableRows,
    type TableSortDirection,
} from './tableSort';
import { tileSourceStatus } from './tileSourceStatus';

interface TableTileProps {
    label: string;
    subLabel?: string;
    description?: string;
    infoSections?: readonly InfoTooltipDetailSection[];
    descriptionFootnote?: string;
    /**
     * Forwarded to the info tooltip's THRESHOLDS section. Tables
     * generally have no numeric thresholds, but the parent may still
     * pass a `thresholdNote` (e.g. "Browse the rows; no fixed
     * threshold") so every Cisco-tagged tile answers "what counts as
     * good?" consistently.
     */
    thresholdNote?: string;
    infoAnchor?: InfoTooltipAnchor;
    /** Rows already capped to the visible row-limit by the hook. */
    rows: ReadonlyArray<Record<string, unknown>>;
    /** Visible columns in SPL emission order, internal `_*` fields excluded. */
    columns: ReadonlyArray<string>;
    /** Total row count BEFORE the row-cap was applied (for the truncation caption). */
    totalRowCount?: number;
    source?: DataSource;
    onOpenInSearch?: () => void;
    openInSearchHref?: string;
    searchbaseId?: string;
    onOpenDetailTable?: () => void;
    detailTableTitle?: string;
    onConfigure?: () => void;
    isCustomized?: boolean;
    noDataReason?: NoDataReason;
    rangeLabel?: string;
    /**
     * Vertical row cap before the body becomes scrollable. Defaults to
     * 5 — matches the metric-tile vertical footprint so a row of mixed
     * sparkline + table tiles aligns cleanly.
     */
    visibleRowCap?: number;
    className?: string;
}

interface TableTileSortState {
    column: string | null;
    direction: TableSortDirection | null;
}

const DEFAULT_VISIBLE_ROW_CAP = 5;
// 22px row × 5 rows + 22px sticky header ≈ 132px, which matches the
// 28px headline + 112px sparkline footprint of MetricItem to within a
// pixel. Don't change without re-aligning MetricItem.
const ROW_HEIGHT_PX = 22;
const HEADER_HEIGHT_PX = 22;

const formatCellValue = (raw: unknown): string => {
    if (raw === null || raw === undefined) {
        return '—';
    }
    if (typeof raw === 'number') {
        if (!Number.isFinite(raw)) {
            return '—';
        }
        // Tabular numbers + locale formatting matches the rest of the
        // dashboard's number conventions (1,234 instead of 1234).
        return raw.toLocaleString(undefined, { maximumFractionDigits: 2 });
    }
    if (typeof raw === 'string') {
        return raw;
    }
    if (typeof raw === 'boolean') {
        return raw ? 'true' : 'false';
    }
    try {
        return JSON.stringify(raw);
    } catch {
        return String(raw);
    }
};

const looksNumeric = (raw: unknown): boolean => {
    if (typeof raw === 'number') {
        return Number.isFinite(raw);
    }
    if (typeof raw === 'string') {
        const t = raw.trim();
        if (t === '') {
            return false;
        }
        return Number.isFinite(Number(t));
    }
    return false;
};

const isNumericColumn = (
    column: string,
    rows: ReadonlyArray<Record<string, unknown>>
): boolean => {
    // Treat a column as numeric only if every non-blank row value
    // parses as a finite number. Mixed columns ("ok"/"42") are left
    // text-aligned to keep the table readable.
    let saw = false;
    for (const r of rows) {
        const v = r[column];
        if (v === null || v === undefined || v === '') {
            continue;
        }
        if (!looksNumeric(v)) {
            return false;
        }
        saw = true;
    }
    return saw;
};

const NoDataState: React.FC<{
    noDataReason?: NoDataReason;
    rangeLabel?: string;
    source?: DataSource;
}> = ({ noDataReason, rangeLabel, source }) => {
    let subtext: string;
    if (source === 'loading') {
        subtext = 'loading…';
    } else if (noDataReason === 'capacity_limited') {
        subtext = 'search slots busy · refresh after searches finish';
    } else if (noDataReason === 'dispatch_failed' || noDataReason === 'job_failed' || noDataReason === 'error') {
        subtext = 'search failed';
    } else if (noDataReason === 'empty_rows') {
        subtext = rangeLabel
            ? `0 rows · ${rangeLabel.toLowerCase()}`
            : '0 rows returned';
    } else if (noDataReason === 'no_numeric_column') {
        subtext = 'no usable columns';
    } else if (noDataReason === 'column_missing') {
        subtext = 'value field not emitted by search';
    } else {
        subtext = rangeLabel
            ? `no data · ${rangeLabel.toLowerCase()}`
            : 'no data';
    }
    return (
        <div className="flex flex-col items-start mb-1">
            <span className="text-2xl font-black tracking-tighter leading-none  sui-color-muted">
                —
            </span>
            <span className="text-xs font-medium  sui-color-muted mt-0.5 leading-tight">
                {subtext}
            </span>
        </div>
    );
};

export const TableTile: React.FC<TableTileProps> = ({
    label,
    subLabel,
    description,
    infoSections,
    descriptionFootnote,
    thresholdNote,
    infoAnchor = 'auto',
    rows,
    columns,
    totalRowCount,
    source,
    onOpenInSearch,
    openInSearchHref,
    searchbaseId,
    onOpenDetailTable,
    detailTableTitle,
    onConfigure,
    isCustomized = false,
    noDataReason,
    rangeLabel,
    visibleRowCap = DEFAULT_VISIBLE_ROW_CAP,
    className,
}) => {
    const [sortState, setSortState] = useState<TableTileSortState>({
        column: null,
        direction: null,
    });
    const sparklineColumns = useMemo(() => new Set(columns.filter((column) => {
        const values = rows.map((row) => row[column]);
        return values.some(isTableSparkline) && values.every((value) =>
            value === null || value === undefined || value === '' || isTableSparkline(value)
        );
    })), [columns, rows]);

    useEffect(() => {
        if (
            sortState.column &&
            (!columns.includes(sortState.column) || sparklineColumns.has(sortState.column))
        ) {
            setSortState({ column: null, direction: null });
        }
    }, [columns, sortState.column, sparklineColumns]);

    const cycleSort = useCallback((column: string) => {
        setSortState((current) => {
            if (current.column !== column) {
                return { column, direction: 'asc' };
            }
            if (current.direction === 'asc') {
                return { column, direction: 'desc' };
            }
            return { column: null, direction: null };
        });
    }, []);

    const hasRows = rows.length > 0 && columns.length > 0;
    const numericColumnFlags = useMemo(
        () => columns.map((c) => isNumericColumn(c, rows)),
        [columns, rows]
    );

    const sortKind = useMemo(() => {
        if (!sortState.column || !sortState.direction || sparklineColumns.has(sortState.column)) {
            return null;
        }
        return detectColumnSortKind(sortState.column, rows);
    }, [rows, sortState.column, sortState.direction, sparklineColumns]);

    const displayRows = useMemo(() => {
        const { column, direction } = sortState;
        if (!column || !direction || !sortKind) {
            return rows;
        }
        if (!columns.includes(column)) {
            return rows;
        }
        return sortTableRows(rows, column, direction, sortKind);
    }, [columns, rows, sortKind, sortState]);

    const reportedTotal = totalRowCount ?? rows.length;
    const truncated = reportedTotal > rows.length;
    // Body height matches MetricItem (headline 28px + spark 112px ≈ 140px)
    // so a section of mixed tile types stays vertically aligned.
    const bodyHeightPx = visibleRowCap * ROW_HEIGHT_PX + HEADER_HEIGHT_PX;

    return (
        // min-w bumped to 180px (vs 108px on MetricItem): a single-column
        // table is only useful when the dimension column is wide enough
        // to read. Wider tile minimum still expands via flex-1/basis-0
        // when the section has horizontal slack.
        <div
            className={cn(
                'flex flex-col flex-1 basis-0 min-w-[180px] px-1.5 py-1 relative',
                className
            )}
        >
            {source && (
                <span
                    className={cn(
                        'absolute top-1 right-2 w-1.5 h-1.5 rounded-full',
                        tileSourceStatus[source].className
                    )}
                    title={
                        tileSourceStatus[source].title
                    }
                />
            )}

            <div
                // `data-tile-control` so the title/header row
                // suppresses the SortableMetricCard drag handle
                // while the cursor is over the tile name. See
                // the matching block in MetricItem.tsx for the
                // full rationale (label-clip from the grip chip
                // at top-0.5 left-0.5).
                data-tile-control="true"
                className="flex flex-col mb-1"
            >
                <span className="sui-color-default font-bold sui-color-active tracking-tight leading-tight flex items-center gap-1">
                    <span className="flex items-center gap-1 min-w-0 truncate">
                        {label}
                    </span>
                    <span className="ml-auto flex items-center gap-0.5 flex-shrink-0">
                        {description && (
                            <InfoTooltip
                                title={label}
                                description={description}
                                detailSections={infoSections}
                                thresholdNote={thresholdNote}
                                footnote={descriptionFootnote}
                                anchor={infoAnchor}
                                iconAriaLabel={`What does ${label} measure?`}
                            />
                        )}
                        <TileDrilldownButton table
                            label={label}
                            onOpenDetailTable={onOpenDetailTable}
                            detailTableTitle={detailTableTitle}
                        />
                            <TileActionMenu
                                label={label}
                                openInSearchHref={openInSearchHref}
                                onOpenInSearch={onOpenInSearch}
                            searchbaseId={searchbaseId}
                            onConfigure={onConfigure}
                            isCustomized={isCustomized}
                        />
                    </span>
                </span>
                {subLabel && (
                    <span className="sui-color-default  sui-color-muted font-medium tracking-tight leading-tight line-clamp-1 min-h-[12px]">
                        {subLabel}
                    </span>
                )}
            </div>

            {!hasRows ? (
                <NoDataState
                    noDataReason={noDataReason}
                    rangeLabel={rangeLabel}
                    source={source}
                />
            ) : (
                <div className="flex flex-col">
                    <div
                        // `data-tile-control` so the table body
                        // suppresses the SortableMetricCard drag
                        // handle while the user is reading rows
                        // (hovering rows is content-reading
                        // intent, not drag intent).
                        data-tile-control="true"
                        className="overflow-y-auto overflow-x-auto rounded border  sui-border-default"
                        style={{ maxHeight: `${bodyHeightPx}px` }}
                    >
                        <table
                            aria-label={`${label} results`}
                            className="w-full text-xs leading-tight border-collapse"
                        >
                        <thead className="sticky top-0 z-10 sui-bg-popup">
                                <tr>
                                    {columns.map((col, idx) => {
                                        const isSparkline = sparklineColumns.has(col);
                                        const direction = !isSparkline && sortState.column === col
                                            ? sortState.direction
                                            : null;
                                        let SortIcon;
                                        if (direction) {
                                            if (direction === 'asc') {
                                                SortIcon = ArrowUp;
                                            } else {
                                                SortIcon = ArrowDown;
                                            }
                                        } else {
                                            SortIcon = ArrowUpDown;
                                        }
                                        const alignRight = numericColumnFlags[idx];
                                        return (
                                            <th
                                                key={col}
                                                scope="col"
                                                aria-sort={
                                                    direction ? ({ asc: "ascending", desc: "descending" } as const)[direction] : undefined
                                                }
                                                className={cn(
                                                    'p-0 font-semibold text-xs uppercase tracking-wide  sui-color-default whitespace-nowrap border-b  sui-border-default',
                                                    alignRight
                                                        ? 'text-right'
                                                        : 'text-left'
                                                )}
                                            >
                                                {isSparkline ? (
                                                    <span className="inline-block px-2 py-1">{col}</span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        data-tile-control="true"
                                                        onClick={() => cycleSort(col)}
                                                        title={`Sort by ${col}`}
                                                        className={cn(
                                                            'group inline-flex w-full items-center gap-0.5 px-2 py-1 transition-colors rounded-sm',
                                                            'sui-hover-bg-floating',
                                                            'focus:outline-none focus:ring-2 sui-focus-ring focus:ring-offset-0',
                                                            alignRight ? 'justify-end' : 'justify-start',
                                                            direction && 'sui-color-info'
                                                        )}
                                                    >
                                                        <span>{col}</span>
                                                        <SortIcon
                                                            className={cn(
                                                                'h-2.5 w-2.5 flex-shrink-0 sui-stroke-default',
                                                                direction ? 'opacity-100' : 'opacity-0 group-hover:opacity-40'
                                                            )}
                                                            aria-hidden="true"
                                                        />
                                                    </button>
                                                )}
                                            </th>
                                        );
                                    })}
                                </tr>
                            </thead>
                            <tbody>
                                {keySearchResults(displayRows).map(({ key, row }) => (
                                    <tr
                                        key={key}
                                        className="border-t sui-border-weak"
                                    >
                                        {columns.map((col, colIdx) => {
                                            const raw = row[col];
                                            const numeric = numericColumnFlags[colIdx];
                                            const isSparkline = isTableSparkline(raw);
                                            const display = isSparkline ? undefined : formatCellValue(raw);
                                            return (
                                                <td
                                                    key={col}
                                                    className={cn(
                                                        'px-2 py-1  sui-color-default max-w-[160px] overflow-hidden text-ellipsis whitespace-nowrap',
                                                        numeric
                                                            ? 'text-right tabular-nums font-medium'
                                                            : 'text-left'
                                                    )}
                                                    title={display}
                                                >
                                                    {isSparkline ? <TableSparkline value={raw} /> : display}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex items-baseline justify-between text-xs  sui-color-muted mt-1 px-1 leading-tight">
                        <span className="tabular-nums">
                            {truncated
                                ? `${rows.length} of ${reportedTotal} rows`
                                : `${rows.length} ${
                                      rows.length === 1 ? 'row' : 'rows'
                                  }`}
                        </span>
                        {rangeLabel && (
                            <span className="truncate ml-2">{rangeLabel.toLowerCase()}</span>
                        )}
                    </div>
                </div>
            )}
            <div className="flex-1 min-h-0" aria-hidden="true" />
        </div>
    );
};
