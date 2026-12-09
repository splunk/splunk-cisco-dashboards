import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Button from '@splunk/react-ui/Button';
import Modal from '@splunk/react-ui/Modal';
import {
    Activity,
    BarChart3,
    ChartArea,
    ChartColumn,
    ChartLine,
    Eye,
    Gauge,
    RotateCcw,
    Settings2,
    X,
} from '@/common/icons/SuiIcon';
import { cn } from '@/common/lib/utils';
import { createKPIInstance } from '@/data/kpi-templates';
import type {
    KPIChartType,
    KPIIconName,
    KPIInstance,
    KPIThresholdDirection,
    KPITemplate,
} from '@/data/kpi-templates';
import { getInteractiveControlProps, iconOptions, iconRegistry } from './MetricCard';

interface KPIConfigModalProps {
    kpi: KPIInstance | null;
    template?: KPITemplate;
    onClose: () => void;
    onApply: (next: KPIInstance) => void;
    onFactoryReset: (kpi: KPIInstance) => void;
}

const chartOptions: Array<{
    value: KPIChartType;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
}> = [
    { value: 'sparkline', label: 'Sparkline', Icon: Activity },
    { value: 'area', label: 'Area', Icon: ChartArea },
    { value: 'line', label: 'Line', Icon: ChartLine },
    { value: 'column', label: 'Column', Icon: ChartColumn },
    { value: 'bar', label: 'Bar', Icon: BarChart3 },
];

const directionOptions: Array<{
    value: KPIThresholdDirection;
    label: string;
}> = [
    { value: 'higher-is-better', label: 'Higher is better' },
    { value: 'lower-is-better', label: 'Lower is better' },
];

export const KPIConfigModal: React.FC<KPIConfigModalProps> = ({
    kpi,
    template,
    onClose,
    onApply,
    onFactoryReset,
}) => {
    const [draft, setDraft] = useState<KPIInstance | null>(kpi);
    const [confirmReset, setConfirmReset] = useState(false);
    const resetButtonRef = useRef<HTMLButtonElement | HTMLAnchorElement>(null);

    useEffect(() => {
        setDraft(kpi);
    }, [kpi]);

    useEffect(() => {
        if (!kpi) {
            return undefined;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !confirmReset) {onClose();}
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [confirmReset, kpi, onClose]);

    const IconPreview = useMemo(() => {
        if (!draft) {
            return Gauge;
        }
        return iconRegistry[draft.icon] ?? Gauge;
    }, [draft]);

    if (!kpi || !draft || typeof document === 'undefined') {
        return null;
    }

    const portalTarget = document.getElementById('scan-root') ?? document.body;

    const updateDraft = (patch: Partial<KPIInstance>) => {
        setDraft((current) => (current ? { ...current, ...patch } : current));
    };

    const updateThreshold = (
        key: 'healthy' | 'warning' | 'critical',
        value: string
    ) => {
        const parsed = Number(value);
        setDraft((current) =>
            current
                ? {
                      ...current,
                      thresholds: {
                          ...current.thresholds,
                          [key]: Number.isFinite(parsed) ? parsed : 0,
                      },
                  }
                : current
        );
    };

    const editor = (
        <div // eslint-disable-line jsx-a11y/no-noninteractive-element-interactions -- Backdrop dismissal supplements the keyboard-accessible Close control.
            className="fixed inset-0 z-[9997] flex items-center justify-center overflow-hidden sui-bg-page p-3 backdrop-blur-sm sm:p-5"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {onClose();}
            }}
            role="dialog"
            aria-modal="true"
            aria-hidden={confirmReset || undefined}
            style={confirmReset ? { visibility: 'hidden' } : undefined}
            aria-label={`Configure ${kpi.title}`}
        >
            <div className="flex max-h-[92vh] w-[min(500px,96vw)] flex-col overflow-hidden rounded-xl border    shadow-2xl sui-border-default sui-bg-page sui-color-active">
                <header className="flex flex-shrink-0 items-start justify-between gap-4 border-b  px-5 py-4 sui-border-weak">
                    <div>
                        <h2 className="text-lg font-black tracking-tight">Edit KPI</h2>
                        <p className="mt-1 max-w-[390px] text-xs leading-5  sui-color-default">
                            Configure the KPI tile settings, chart style, display options, and thresholds.
                        </p>
                    </div>
                    <button
                        type="button"
                        aria-label="Close KPI editor"
                        {...getInteractiveControlProps(() => onClose())}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg sui-color-muted transition   focus:outline-none focus-visible:ring-2 sui-focus-visible-ring sui-hover-bg-overlay sui-hover-color-active"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </header>

                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                    <section>
                        <div className="mb-3 flex items-center gap-2">
                            <Settings2 className="h-4 w-4 sui-color-info" />
                            <h3 className="text-xs font-black uppercase tracking-wide">
                                Basic Information
                            </h3>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="block">
                                <span className="text-xs font-semibold">Title</span>
                                <input
                                    value={draft.title}
                                    onChange={(event) => updateDraft({ title: event.target.value })}
                                    className="mt-1.5 h-9 w-full rounded-lg border   px-3 text-sm font-semibold outline-none sui-focus-border-info focus:ring-2 sui-focus-ring sui-border-default sui-bg-section"
                                />
                            </label>
                            <label className="block">
                                <span className="text-xs font-semibold">Icon</span>
                                <div className="mt-1.5 flex h-9 items-center gap-2 rounded-lg border   px-3 sui-border-default sui-bg-section">
                                    <IconPreview className="h-4 w-4 sui-color-muted" />
                                    <select
                                        value={draft.icon}
                                        onChange={(event) =>
                                            updateDraft({ icon: event.target.value as KPIIconName })
                                        }
                                        className="min-w-0 flex-1 sui-bg-transparent text-sm font-semibold outline-none"
                                    >
                                        {iconOptions.map((option) => (
                                            <option key={option.value} value={option.value}>
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </label>
                            <label className="block">
                                <span className="text-xs font-semibold">Value</span>
                                <input
                                    type="number"
                                    value={draft.value}
                                    onChange={(event) =>
                                        updateDraft({ value: Number(event.target.value) })
                                    }
                                    className="mt-1.5 h-9 w-full rounded-lg border   px-3 text-sm font-semibold outline-none sui-focus-border-info focus:ring-2 sui-focus-ring sui-border-default sui-bg-section"
                                />
                            </label>
                            <label className="block">
                                <span className="text-xs font-semibold">Subtitle (optional)</span>
                                <input
                                    value={draft.subtitle ?? ''}
                                    onChange={(event) => updateDraft({ subtitle: event.target.value })}
                                    className="mt-1.5 h-9 w-full rounded-lg border   px-3 text-sm font-semibold outline-none sui-focus-border-info focus:ring-2 sui-focus-ring sui-border-default sui-bg-section"
                                />
                            </label>
                            <label className="block sm:col-span-2">
                                <span className="text-xs font-semibold">Description (for tooltip)</span>
                                <input
                                    value={draft.description}
                                    onChange={(event) =>
                                        updateDraft({ description: event.target.value })
                                    }
                                    className="mt-1.5 h-9 w-full rounded-lg border   px-3 text-sm font-semibold outline-none sui-focus-border-info focus:ring-2 sui-focus-ring sui-border-default sui-bg-section"
                                />
                            </label>
                            <label className="block">
                                <span className="text-xs font-semibold">Progress %</span>
                                <input
                                    type="number"
                                    value={draft.progress}
                                    onChange={(event) =>
                                        updateDraft({ progress: Number(event.target.value) })
                                    }
                                    className="mt-1.5 h-9 w-full rounded-lg border   px-3 text-sm font-semibold outline-none sui-focus-border-info focus:ring-2 sui-focus-ring sui-border-default sui-bg-section"
                                />
                            </label>
                            <label className="block">
                                <span className="text-xs font-semibold">Trend %</span>
                                <input
                                    type="number"
                                    value={draft.trend}
                                    onChange={(event) =>
                                        updateDraft({ trend: Number(event.target.value) })
                                    }
                                    className="mt-1.5 h-9 w-full rounded-lg border   px-3 text-sm font-semibold outline-none sui-focus-border-info focus:ring-2 sui-focus-ring sui-border-default sui-bg-section"
                                />
                            </label>
                        </div>
                    </section>

                    <section className="mt-5 border-t  pt-4 sui-border-weak">
                        <div className="mb-3 flex items-center gap-2">
                            <ChartLine className="h-4 w-4 sui-color-info" />
                            <h3 className="text-xs font-black uppercase tracking-wide">
                                Chart Style
                            </h3>
                        </div>
                        <div className="grid grid-cols-5 gap-2">
                            {chartOptions.map(({ value, label, Icon }) => {
                                const active = draft.chartType === value;
                                return (
                                    <button
                                        key={value}
                                        type="button"
                                        onClick={() => updateDraft({ chartType: value })}
                                        className={cn(
                                            'flex h-12 flex-col items-center justify-center gap-0.5 rounded-lg border text-xs font-black uppercase transition focus:outline-none focus-visible:ring-2 sui-focus-visible-ring',
                                            active
                                                ? 'sui-border-notification-info sui-bg-notification-info sui-color-active'
                                                : 'sui-border-weak  sui-hover-border-info sui-border-default sui-color-default'
                                        )}
                                    >
                                        <Icon className="h-4 w-4" />
                                        {label}
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="mt-5 border-t  pt-4 sui-border-weak">
                        <div className="mb-3 flex items-center gap-2">
                            <Eye className="h-4 w-4 sui-color-info" />
                            <h3 className="text-xs font-black uppercase tracking-wide">Display</h3>
                        </div>
                        {[
                            {
                                key: 'hidePeakLabels',
                                label: 'Hide peak labels',
                                body: 'Peak labels are displayed on sparkline and trend charts when a data point significantly deviates from the average.',
                            },
                            {
                                key: 'hideDelta',
                                label: 'Hide delta vs previous',
                                body: 'Hides the trend percentage chip that shows how this KPI changed.',
                            },
                            {
                                key: 'hideAbsoluteLabel',
                                label: 'Hide absolute number label for chart and band',
                                body: 'Reduces displayed text by hiding the absolute value label in the card headline.',
                            },
                        ].map((option) => (
                            <label key={option.key} className="mb-3 flex items-start gap-3">
                                <input
                                    type="checkbox"
                                    checked={
                                        draft.display[
                                            option.key as keyof typeof draft.display
                                        ]
                                    }
                                    onChange={(event) =>
                                        setDraft((current) =>
                                            current
                                                ? {
                                                      ...current,
                                                      display: {
                                                          ...current.display,
                                                          [option.key]: event.target.checked,
                                                      },
                                                  }
                                                : current
                                        )
                                    }
                                    className="mt-0.5 h-3.5 w-3.5"
                                />
                                <span>
                                    <span className="block text-xs font-semibold">{option.label}</span>
                                    <span className="mt-0.5 block text-xs leading-4  sui-color-default">
                                        {option.body}
                                    </span>
                                </span>
                            </label>
                        ))}
                    </section>

                    <section className="mt-5 border-t  pt-4 sui-border-weak">
                        <div className="mb-3 flex items-center gap-2">
                            <Gauge className="h-4 w-4 sui-color-info" />
                            <h3 className="text-xs font-black uppercase tracking-wide">
                                Thresholds
                            </h3>
                        </div>
                        <p className="mb-3 text-xs leading-4  sui-color-default">
                            Set the healthy, warning, and critical bands used to colour the headline value and status icon.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                            {directionOptions.map((option) => (
                                <button
                                    type="button"
                                    key={option.value}
                                    onClick={() =>
                                        setDraft((current) =>
                                            current
                                                ? {
                                                      ...current,
                                                      thresholds: {
                                                          ...current.thresholds,
                                                          direction: option.value,
                                                      },
                                                  }
                                                : current
                                        )
                                    }
                                    className={cn(
                                        'h-9 rounded-lg border text-xs font-black uppercase transition focus:outline-none focus-visible:ring-2 sui-focus-visible-ring',
                                        draft.thresholds.direction === option.value
                                            ? 'sui-border-weak   sui-border-strong sui-bg-section sui-color-active'
                                            : 'sui-border-weak   sui-hover-border-info sui-border-default sui-bg-page sui-color-active'
                                    )}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                        <div className="mt-4 grid gap-4 sm:grid-cols-3">
                            {(['healthy', 'warning', 'critical'] as const).map((key) => (
                                <label key={key} className="block">
                                    <span className="text-xs font-black uppercase tracking-wider">
                                        {key}
                                    </span>
                                    <input
                                        type="number"
                                        value={draft.thresholds[key]}
                                        onChange={(event) =>
                                            updateThreshold(key, event.target.value)
                                        }
                                        className="mt-1.5 h-9 w-full rounded-lg border   px-3 text-sm font-semibold outline-none sui-focus-border-info focus:ring-2 sui-focus-ring sui-border-default sui-bg-section"
                                    />
                                </label>
                            ))}
                        </div>
                    </section>
                </div>

                <footer className="flex flex-shrink-0 flex-wrap items-center justify-end gap-2 border-t   px-5 py-3 sui-border-weak sui-bg-page">
                    <button
                        type="button"
                        onClick={() => {
                            if (template) {
                                setDraft(createKPIInstance(template, draft.sectionId, draft.instanceId));
                            }
                        }}
                        className="mr-auto inline-flex h-9 items-center gap-2 rounded-lg border  px-3 text-xs font-black uppercase  transition sui-hover-border-info sui-hover-color-info sui-border-default sui-color-active"
                    >
                        <RotateCcw className="h-4 w-4" />
                        Reset Tile
                    </button>
                    <Button
                        appearance="destructive"
                        label="Factory reset"
                        disabled={!template}
                        elementRef={resetButtonRef}
                        onClick={() => setConfirmReset(true)}
                    />
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-9 rounded-lg border  px-3 text-xs font-black uppercase transition sui-hover-border-info sui-border-default"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => onApply(draft)}
                        className="h-9 rounded-lg  px-3 text-xs font-black uppercase  transition  sui-bg-section sui-color-active sui-hover-bg-info"
                    >
                        Apply
                    </button>
                </footer>
            </div>
        </div>
    );

    return createPortal(
        <>
            {editor}
            <Modal
                open={confirmReset}
                onRequestClose={() => setConfirmReset(false)}
                returnFocus={resetButtonRef}
            >
                <Modal.Header title="Restore factory tile settings?" />
                <Modal.Body>
                    <p>This replaces the saved settings for {kpi.title} with the factory settings.</p>
                </Modal.Body>
                <Modal.Footer>
                    <Button appearance="secondary" label="Cancel" onClick={() => setConfirmReset(false)} />
                    <Button
                        appearance="destructive"
                        label="Reset tile"
                        onClick={() => {
                            setConfirmReset(false);
                            onFactoryReset(kpi);
                        }}
                    />
                </Modal.Footer>
            </Modal>
        </>,
        portalTarget
    );
};
