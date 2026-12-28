import React from 'react';
import { plainTextFromHtml, type SearchbaseRecord } from '@/common/services/searchbaseCatalogue';

// Match the Inspect action in Insights Suite without requiring it at runtime.
export function DiagnoseIcon() {
    return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16" />
        <path d="M6.5 12s2.1-3.4 5.5-3.4 5.5 3.4 5.5 3.4-2.1 3.4-5.5 3.4S6.5 12 6.5 12Z" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    </svg>;
}

export const buildOverviewInfoSections = (
  record: SearchbaseRecord,
): readonly { title: string; content: string }[] =>
  [
    { title: "Explanation", content: plainTextFromHtml(record.explanation) },
    { title: "Operator action", content: plainTextFromHtml(record.solution) },
    {
      title: "Related information",
      content: plainTextFromHtml(record.relatedInfo),
    },
    { title: "Execution plan", content: plainTextFromHtml(record.executionPlan) },
  ].filter(
    (section): section is { title: string; content: string } =>
      Boolean(section.content?.trim()),
  );
