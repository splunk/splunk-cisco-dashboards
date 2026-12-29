import React, { createContext, useContext, useState } from 'react';
import styled from 'styled-components';
import AskAi from './AskAi';
import PageThemeToggle from './PageThemeToggle';
import { useAvailableDashboardHeight } from '../hooks/useAvailableDashboardHeight';

const Dock = createContext<HTMLDivElement | null>(null);

// Studio supplies its own page shell and does not load workspace styles.
const Shell = styled.div`
    display: flex;
    position: relative;
    min-width: 0;
    container: assistant-shell / inline-size;
`;
const Content = styled.div`
    flex: 1 1 auto;
    min-width: 0;
`;
const Slot = styled.div`
    flex: none;
    position: sticky;
    top: 0;
    &:empty { display: none; }
    @container assistant-shell (width < 1100px) {
        position: absolute;
        inset: 0 0 auto auto;
        z-index: 10;
    }
`;

export default function AssistantLayout({ children }: { children: React.ReactNode }) {
    const [dock, setDock] = useState<HTMLDivElement | null>(null);
    const shell = React.useRef<HTMLDivElement>(null);
    const height = useAvailableDashboardHeight(shell);
    return (
        <Shell ref={shell}>
            <Content><Dock.Provider value={dock}>{children}</Dock.Provider></Content>
            <Slot ref={setDock} style={{ height: height ?? '100vh' }} />
        </Shell>
    );
}

type ActionsProps = Pick<React.ComponentProps<typeof AskAi>, 'context' | 'contextId' | 'range'> & {
    dirty?: boolean;
};

export function AssistantActions({ dirty, ...props }: ActionsProps) {
    const dock = useContext(Dock);
    const [active, setActive] = useState(false);
    return (
        <>
            <AskAi {...props} showLabel dock={dock} onSessionChange={setActive} />
            <PageThemeToggle confirmReload={dirty || active} />
        </>
    );
}
