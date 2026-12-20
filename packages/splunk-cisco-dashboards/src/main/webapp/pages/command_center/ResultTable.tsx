import React, { useMemo, useState } from 'react';
import Link from '@splunk/react-ui/Link';
import Clickable from '@splunk/react-ui/Clickable';
import Table from '@splunk/react-ui/Table';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Paginator from '@splunk/react-ui/Paginator';
import { isTableSparkline, TableSparkline } from '@/common/components/workspace/TableSparkline';
import { detectColumnSortKind, sortTableRows, type TableSortDirection } from '@/common/components/workspace/tableSort';
import { keySearchResults } from '@/common/lib/searchResultKeys';

import { displayCell, resultColumns, timeLabel } from './presentation';
import type { CenterPanel } from './catalog';
import type { CenterRow } from './search';

import { scopeError, thousandEyesUrl } from './scope';

type Action = NonNullable<CenterPanel['pivot']>[1];
export type Pivot = (action: Exclude<Action, 'thousandeyes'>, value: string, trigger: Element) => void;

interface TableProps {
    action?: CenterPanel['pivot'];
    pivot?: Pivot;
    title: string;
    rows: CenterRow[];
    compact?: CenterPanel;
}

function CellValue({ value, field }: { value: unknown; field: string }) {
    if (isTableSparkline(value)) {return <TableSparkline value={value} />;}
    return field === '_time' ? timeLabel(value) : displayCell(value);
}

function ActionCell({ field, value, action, pivot }: Pick<TableProps, 'action' | 'pivot'> & {
    field: string; value: unknown;
}) {
    if (action?.[0] === field && typeof value === 'string' && value.trim() && value !== '*') {
        const key = action[1];
        if (key === 'thousandeyes') {
            const url = thousandEyesUrl(value);
            if (url) {
                return <Link to={url} openInNewContext rel="noopener noreferrer">Open in ThousandEyes</Link>;
            }
        } else if (pivot && !scopeError({ [key]: value })) {
            return <Clickable className="cc-details-link"
                onClick={event => pivot(key, value, event.currentTarget)}>{value}</Clickable>;
        }
    }
    return <CellValue field={field} value={value} />;
}

export default function ResultTable({ title, rows, compact, action, pivot }: TableProps) {
    const [sort, setSort] = useState<{ field: string; direction: TableSortDirection }>();
    const [page, setPage] = useState(1);
    const columns = useMemo(() => resultColumns(rows, compact), [rows, compact]);
    const sorted = useMemo(() => sort
        ? sortTableRows(rows, sort.field, sort.direction, detectColumnSortKind(sort.field, rows))
        : rows, [rows, sort]);
    const size = compact ? 4 : 15;
    const pages = Math.ceil(rows.length / size);
    const current = Math.min(page, pages);
    const start = (current - 1) * size;
    if (!columns.length) {return <p>No visible fields were returned.</p>;}
    return (
        <div className="cc-table">
            <Table stripeRows headType="inline">
                <Table.Caption style={{ padding: 0 }}><ScreenReaderContent>{title}</ScreenReaderContent></Table.Caption>
                <Table.Head>
                    {columns.map(field => (
                        <Table.HeadCell
                            key={field}
                            sortKey={field}
                            sortDir={sort?.field === field ? sort.direction : 'none'}
                            onSort={(_event, { sortDir }) => {
                                setPage(1);
                                setSort({ field, direction: sortDir === 'asc' ? 'desc' : 'asc' });
                            }}
                        >
                            {field === '_time' ? 'Time' : field}
                        </Table.HeadCell>
                    ))}
                </Table.Head>
                <Table.Body>
                    {keySearchResults(sorted.slice(start, start + size)).map(({ key, row }) => (
                        <Table.Row key={key}>
                            {columns.map(field => (
                                <Table.Cell key={field}>
                                    <ActionCell field={field} value={row[field]} action={action} pivot={pivot} />
                                </Table.Cell>
                            ))}
                        </Table.Row>
                    ))}
                </Table.Body>
            </Table>
            {pages > 1 && (
                <div className="cc-pagination">
                    <span>{start + 1}–{Math.min(start + size, rows.length)} of {rows.length}</span>
                    <Paginator
                        aria-label={`${title} pages`}
                        current={current}
                        totalPages={pages}
                        numPageLinks={compact ? 3 : 5}
                        onChange={(_event, data) => setPage(data.page)}
                    />
                </div>
            )}
        </div>
    );
}
