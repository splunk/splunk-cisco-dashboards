import React, { useId, useRef, useState } from 'react';
import Button from '@splunk/react-ui/Button';
import Dropdown from '@splunk/react-ui/Dropdown';
import Menu from '@splunk/react-ui/Menu';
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

const options = [
    { value: 'splunk', label: 'Follow Splunk' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
] as const;

interface ThemeMenuProps {
    assistantActive: boolean;
    reload: () => void;
    restoreFocus: boolean;
    onError: (message: string) => void;
}

export default function WorkspaceThemeMenu({ assistantActive, reload, restoreFocus, onError }: ThemeMenuProps) {
    const { colorScheme } = useAppThemeControls();
    const [choice, setChoice] = useState(readAppThemeChoice);
    const [confirm, setConfirm] = useState<AppThemeChoice>();
    const [checking, setChecking] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    const trigger = useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const instructions = useId();
    // Looking up Follow Splunk may take a few seconds. A user can start a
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

    const apply = (next: AppThemeChoice, needsReload: boolean) => {
        setConfirm(undefined);
        if (!saveAppThemeChoice(next)) {
            onError('Couldn’t save the app theme. Check that you’re signed in and your browser allows site storage.');
            return;
        }
        if (needsReload) {
            latest.current.reload();
        } else {
            setChoice(next);
            setAnnouncement(next === 'splunk' ? 'App theme now follows Splunk.' : `App theme set to ${next} in this browser.`);
        }
    };

    const select = async (next: AppThemeChoice) => {
        if (checking || (next === choice && next === readAppThemeChoice())) {
            return;
        }
        let target = next;
        if (next === 'splunk') {
            setAnnouncement('');
            setChecking(true);
            target = await resolveSplunkTheme();
            if (!trigger.current?.isConnected) {
                return;
            }
            setChecking(false);
        }
        if (target !== colorScheme && latest.current.assistantActive) {
            setConfirm(next);
        } else {
            apply(next, target !== colorScheme);
        }
    };

    const mode = colorScheme === 'dark' ? 'Dark' : 'Light';
    const source = choice === 'splunk' ? 'Following Splunk' : 'App override';
    const themeLabel = checking ? 'Checking theme…' : `${mode} · ${source}`;
    return (
        <>
            <Dropdown
                defaultPlacement="below"
                toggle={
                    <Button
                        appearance="subtle"
                        hideLabel
                        isMenu
                        elementRef={trigger}
                        icon={colorScheme === 'dark' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
                        label={themeLabel}
                        aria-label={`Change app theme. ${themeLabel}`}
                    />
                }
            >
                <Menu style={{ width: 'max-content', maxWidth: '90vw' }}>
                    <Menu.Heading title>App theme in this browser</Menu.Heading>
                    {options.map(({ value, label }) => (
                        <Menu.Item
                            key={value}
                            selectable
                            selected={choice === value}
                            disabled={checking}
                            description={value === 'splunk' ? 'Preferences → Global → Theme' : undefined}
                            onClick={() => { void select(value); }}
                        >
                            {label}
                        </Menu.Item>
                    ))}
                </Menu>
            </Dropdown>
            <ScreenReaderContent role="status">
                {checking ? 'Checking your Splunk theme…' : announcement}
            </ScreenReaderContent>
            <Modal
                open={confirm !== undefined}
                onRequestClose={() => setConfirm(undefined)}
                returnFocus={trigger}
                initialFocus="container"
                aria-modal="true"
                aria-describedby={instructions}
            >
                <Modal.Header title="Reload the workspace to change theme?" />
                <Modal.Body>
                    <p id={instructions}>Reloading clears your Ask AI conversation and any unsaved drafts. Your time range and refresh rate stay the same.</p>
                </Modal.Body>
                <Modal.Footer>
                    <Button appearance="secondary" label="Cancel" onClick={() => setConfirm(undefined)} />
                    <Button appearance="destructive" label="Reload workspace" onClick={() => confirm && apply(confirm, true)} />
                </Modal.Footer>
            </Modal>
        </>
    );
}
