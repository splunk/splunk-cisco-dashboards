import React, { useId, useRef, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import Tooltip from '@splunk/react-ui/Tooltip';
import Modal from '@splunk/react-ui/Modal';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import { Moon, Sun } from '@/common/icons/SuiIcon';
import { useAppThemeControls } from '@/common/theme/AppThemeProvider';
import {
    type AppThemeChoice,
    readAppThemeChoice,
    resolveSplunkTheme,
    saveAppThemeChoice,
} from '@/common/theme/userTheme';

interface ThemeToggleProps {
    pageMode?: boolean;
    assistantActive: boolean;
    reload: () => void;
    restoreFocus: boolean;
    onError: (message: string) => void;
}

export default function WorkspaceThemeToggle({ assistantActive, reload, restoreFocus, onError, pageMode }: ThemeToggleProps) {
    const { colorScheme } = useAppThemeControls();
    const next = colorScheme === 'dark' ? 'light' : 'dark';
    const [confirm, setConfirm] = useState<AppThemeChoice>();
    const [checking, setChecking] = useState(false);
    const trigger = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const instructions = useId();
    // Checking the Splunk preference may take a few seconds. A user can start a
    // conversation or change the time range while that request is pending.
    const latest = useRef({ assistantActive, reload });
    React.useLayoutEffect(() => {
        latest.current = { assistantActive, reload };
    }, [assistantActive, reload]);

    React.useEffect(() => {
        if (restoreFocus) {
            trigger.current?.focus({ preventScroll: true });
        }
    }, [restoreFocus]);

    const apply = (choice: AppThemeChoice) => {
        setConfirm(undefined);
        if (!saveAppThemeChoice(choice)) {
            onError('Couldn’t save the app theme. Check that you’re signed in and your browser allows site storage.');
            return;
        }
        latest.current.reload();
    };

    const toggle = async () => {
        if (checking) {
            return;
        }
        // Following Splunk already tells us the current preference. On the
        // return trip clear the override if the requested color matches it.
        let choice: AppThemeChoice = next;
        if (readAppThemeChoice() !== 'splunk') {
            setChecking(true);
            const preferred = await resolveSplunkTheme();
            if (!trigger.current?.isConnected) {
                return;
            }
            setChecking(false);
            if (preferred === next) {
                choice = 'splunk';
            }
        }
        if (latest.current.assistantActive) {
            setConfirm(choice);
        } else {
            apply(choice);
        }
    };

    const mode = colorScheme === 'dark' ? 'Dark' : 'Light';
    const action = `Switch to the ${next} theme`;
    return (
        <>
            <Tooltip content={action}>
                <Button
                    appearance="subtle"
                    elementRef={trigger}
                    icon={colorScheme === 'dark' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
                    label={mode}
                    aria-label={`${mode}. ${action}`}
                    aria-disabled={checking}
                    onClick={() => { void toggle(); }}
                />
            </Tooltip>
            <ScreenReaderContent role="status">
                {checking ? 'Checking your Splunk theme…' : ''}
            </ScreenReaderContent>
            <Modal
                open={confirm !== undefined}
                onRequestClose={() => setConfirm(undefined)}
                returnFocus={trigger}
                initialFocus="container"
                aria-modal="true"
                aria-describedby={instructions}
            >
                <Modal.Header title={pageMode ? "Reload the page to change theme?" : "Reload the workspace to change theme?"} />
                <Modal.Body>
                    {pageMode ? (
                        <p id={instructions}>Reloading clears unsaved changes and any Ask AI conversation. Save your work first.</p>
                    ) : (
                        <p id={instructions}>Reloading clears your Ask AI conversation and any unsaved drafts. Your time range and refresh rate stay the same.</p>
                    )}
                </Modal.Body>
                <Modal.Footer>
                    <Button appearance="secondary" label="Cancel" onClick={() => setConfirm(undefined)} />
                    <Button appearance="destructive" label={pageMode ? "Reload page" : "Reload workspace"} onClick={() => confirm && apply(confirm)} />
                </Modal.Footer>
            </Modal>
        </>
    );
}
