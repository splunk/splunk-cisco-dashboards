import React from 'react';

export default function PlotSurface({ title, expand, children }: {
    title: string;
    expand?: () => void;
    children: React.ReactNode;
}) {
    if (!expand) {return <div className="cc-plot">{children}</div>;}
    return (
        <div className="cc-plot" role="button" tabIndex={0} aria-haspopup="dialog"
            aria-label={`Expand chart for ${title}`} onClick={event => { event.currentTarget.focus({ preventScroll: true }); expand(); }}
            onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    if (!event.repeat) {expand();}
                }
            }}>
            {children}
        </div>
    );
}
