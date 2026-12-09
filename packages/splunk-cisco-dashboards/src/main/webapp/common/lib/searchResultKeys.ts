/** Splunk result sets can contain duplicate rows and need not expose an ID field. */
export function keySearchResults<Row>(
    rows: readonly Row[],
    identity: (row: Row) => unknown = row => row,
): { key: string; row: Row }[] {
    const occurrences = new Map<string, number>();
    return rows.map(row => {
        const value = JSON.stringify(identity(row)) ?? '';
        const occurrence = occurrences.get(value) ?? 0;
        occurrences.set(value, occurrence + 1);
        return { key: `${occurrence}:${value}`, row };
    });
}
